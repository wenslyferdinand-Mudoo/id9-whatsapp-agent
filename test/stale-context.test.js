process.env.DB_PATH = ":memory:";
process.env.ANTHROPIC_API_KEY = "test";
const assert = (await import("node:assert/strict")).default;
const { DateTime } = await import("luxon");
const { config: C } = await import("../src/config.js");
const { handleMessage, _setClient, guardSlotClaims } = await import("../src/agent.js");
const { loadHistory, saveHistory } = await import("../src/db.js");
const db = (await import("../src/db.js")).default;
const { availableSlots, book, listUpcoming, expirePastAppointments } = await import("../src/booking.js");

const P = (n) => `7100000000${n}`;
const tu = (id, name, input) => ({ stop_reason: "tool_use", content: [{ type: "tool_use", id, name, input }] });
const txt = (t) => ({ stop_reason: "end_turn", content: [{ type: "text", text: t }] });
const fake = (script) => {
  const calls = [];
  return { calls, messages: { create: async (req) => (calls.push(JSON.parse(JSON.stringify(req))), script.shift()) } };
};

// Jour ouvré à >= 3 jours (délai minimal respecté) pour des créneaux fiables.
let d = DateTime.now().setZone(C.timezone).plus({ days: 3 });
while (!C.hours[d.weekday]) d = d.plus({ days: 1 });
const date = d.toISODate();
const yesterday = DateTime.now().setZone(C.timezone).minus({ days: 1 }).toISODate();

// ---------- 1. Expiration de l'historique (contexte IA) ----------
{
  const phone = P("01");
  saveHistory(phone, [{ role: "user", content: "ancien" }, { role: "assistant", content: "réponse" }]);
  assert.equal(loadHistory(phone).length, 2, "historique < 24 h conservé");

  db.prepare("update history set updated_at=datetime('now','-25 hours') where phone=?").run(phone);
  assert.deepEqual(loadHistory(phone), [], "historique > 24 h non injecté au LLM");

  // La donnée n'est PAS supprimée : seule l'injection contexte est coupée.
  const row = db.prepare("select json from history where phone=?").get(phone);
  assert.ok(row && JSON.parse(row.json).length === 2, "ligne history conservée en base");
}

// ---------- 2. Données commerciales préservées ----------
{
  const phone = P("02");
  const slots = availableSlots(date).slots;
  const r = book({ phone, name: "Test", serviceId: "consultation", date, time: slots[0] });
  assert.ok(r.ok, "réservation de test créée");
  saveHistory(phone, [{ role: "user", content: "rdv" }]);
  db.prepare("update history set updated_at=datetime('now','-48 hours') where phone=?").run(phone);
  assert.deepEqual(loadHistory(phone), []);
  assert.equal(listUpcoming(phone).length, 1, "rendez-vous intact après expiration du contexte");
  assert.equal(db.prepare("select status from appointments where phone=?").get(phone).status, "confirmed");
}

// ---------- 3. Garde-fou : créneau cité sans appel outil -> retiré ----------
{
  const phone = P("03");
  saveHistory(phone, [
    { role: "user", content: "rdv" },
    { role: "assistant", content: "Créneaux : mercredi 9 décembre à 15:00, 16:30 et jeudi 10:00." },
  ]);
  _setClient(fake([txt("Voici les créneaux disponibles : 10:00, 14:30 et 16:00.")]));
  const r = await handleMessage({ phone, text: "je veux un rendez-vous" });
  assert.ok(!/\d{1,2}\s*(?:h|:)\s*\d{2}/.test(r.reply), `horaire non vérifié ne doit pas partir : ${r.reply}`);
}

// ---------- 4. Erreur de get_available_slots -> proposition interdite ----------
{
  const phone = P("04");
  _setClient(fake([
    tu("s", "get_available_slots", { date: yesterday }),
    txt("Désolé, voici quand même des créneaux : 15:00 et 16:00."),
  ]));
  const r = await handleMessage({ phone, text: "rdv hier ?" });
  assert.ok(!/\d{1,2}\s*(?:h|:)\s*\d{2}/.test(r.reply), "créneau proposé malgré erreur outil");
}

// ---------- 5. get_available_slots OK -> proposition autorisée ----------
{
  const phone = P("05");
  _setClient(fake([
    tu("s", "get_available_slots", { date }),
    txt(`Créneaux pour le ${date} : ${availableSlots(date).slots.slice(0, 2).join(" et ")}.`),
  ]));
  const r = await handleMessage({ phone, text: "rdv ?" });
  assert.match(r.reply, /\d{1,2}\s*(?:h|:)\s*\d{2}/, "créneaux frais autorisés dans la réponse");
}

// ---------- 6. book() valide -> confirmation avec horaire conservée ----------
{
  const phone = P("06");
  const slot = availableSlots(date).slots[0];
  _setClient(fake([
    tu("b", "book_appointment", { name: "Awa", service_id: "consultation", date, time: slot }),
    txt(`C'est réservé pour le ${date} à ${slot}.`),
  ]));
  const r = await handleMessage({ phone, text: "oui confirme" });
  assert.match(r.reply, new RegExp(slot.replace(":", "\\s*[:h]\\s*")), "confirmation avec horaire réel conservée");
  assert.equal(listUpcoming(phone).length, 1, "RDV persisté avant la réponse");
}

// ---------- 7. book() rejette un créneau invalide (date passée) ----------
{
  const r = book({ phone: P("07"), name: "X", serviceId: "consultation", date: yesterday, time: "10:00" });
  assert.ok(r.error, "date passée refusée côté serveur");
  const r2 = book({ phone: P("07"), name: "X", serviceId: "consultation", date, time: "03:00" });
  assert.ok(r2.error, "horaire hors créneaux refusé");
}

// ---------- 8. Fuseau horaire : start_utc stocké en UTC, affichage local ----------
{
  const phone = P("08");
  const slot = availableSlots(date).slots[0];
  const r = book({ phone, name: "Kay", serviceId: "shooting", date, time: slot });
  assert.ok(r.ok);
  const row = db.prepare("select start_utc from appointments where id=?").get(r.rendez_vous.id ?? db.prepare("select max(id) i from appointments").get().i);
  assert.match(row.start_utc, /Z$/, "start_utc en UTC");
  const local = DateTime.fromISO(row.start_utc, { zone: "utc" }).setZone(C.timezone);
  assert.equal(local.toFormat("HH:mm"), slot, "heure locale cohérente avec le créneau");
}

// ---------- 9. expirePastAppointments : uniquement confirmed + passés ----------
{
  const past = "2000-01-01T10:00:00.000Z";
  const future = DateTime.now().setZone(C.timezone).plus({ days: 5 }).startOf("day").plus({ hours: 10 }).toUTC().toISO();
  db.prepare("insert into appointments(phone,name,service,start_utc,end_utc,status) values(?,?,?,?,?,'confirmed')")
    .run(P("09"), "Old", "consultation", past, "2000-01-01T10:30:00.000Z");
  db.prepare("insert into appointments(phone,name,service,start_utc,end_utc,status) values(?,?,?,?,?,'confirmed')")
    .run(P("09"), "New", "consultation", future, DateTime.fromISO(future).plus({ minutes: 30 }).toUTC().toISO());
  const n = expirePastAppointments();
  assert.ok(n >= 1, "au moins un RDV expiré");
  assert.equal(db.prepare("select status from appointments where name='Old'").get().status, "expired");
  assert.equal(db.prepare("select status from appointments where name='New'").get().status, "confirmed", "RDV futur intact");
  assert.ok(db.prepare("select * from appointments where name='Old'").get(), "ligne conservée (pas de suppression)");
}

// ---------- 10. guardSlotClaims unitaire ----------
{
  assert.equal(guardSlotClaims("Bonjour, aucun souci.", null), "Bonjour, aucun souci.");
  assert.equal(guardSlotClaims("RDV confirmé à 15:00.", { verifiedTemporal: true }), "RDV confirmé à 15:00.");
  const stripped = guardSlotClaims("Créneaux : 10:00 et 14:30.", {});
  assert.ok(!/\d{1,2}\s*(?:h|:)\s*\d{2}/.test(stripped), "unitaire : horaire retiré sans vérification");
  const mixed = guardSlotClaims("Voici nos services.\nCréneaux : 10:00.", {});
  assert.match(mixed, /services/, "unitaire : lignes non concernées conservées");
}

console.log("OK : expiration historique, garde-fou créneaux, statuts RDV, fuseau horaire");

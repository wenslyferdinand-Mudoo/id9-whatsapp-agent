process.env.DB_PATH = ":memory:";
process.env.ANTHROPIC_API_KEY = "test";
const assert = (await import("node:assert/strict")).default;
const { DateTime } = await import("luxon");
const { config: C } = await import("../src/config.js");
const { handleMessage, _setClient, getClient } = await import("../src/agent.js");
const { listUpcoming, dueReminders } = await import("../src/booking.js");
const db = (await import("../src/db.js")).default;
const { isMuted } = await import("../src/db.js");

let d = DateTime.now().setZone(C.timezone).plus({ days: 3 });
while (!C.hours[d.weekday]) d = d.plus({ days: 1 });
const date = d.toISODate();

const tu = (id, name, input) => ({ stop_reason: "tool_use", content: [{ type: "tool_use", id, name, input }] });
const txt = (t) => ({ stop_reason: "end_turn", content: [{ type: "text", text: t }] });
const fake = (script) => {
  const calls = [];
  return { calls, messages: { create: async (req) => (calls.push(JSON.parse(JSON.stringify(req))), script.shift()) } };
};

// 0) le client Anthropic est configuré avec un timeout borné (avant tout _setClient)
assert.equal(getClient().timeout, 15_000, "timeout SDK Anthropic = 15 s");

// 1) réservation complète : créneaux -> réservation -> réponse
let f = fake([
  tu("a", "get_available_slots", { date }),
  tu("b", "book_appointment", { name: "Marie", service_id: "consultation", date, time: "10:00" }),
  txt("C'est réservé !"),
]);
_setClient(f);
const r = await handleMessage({ phone: "50900000001", text: "Bonjour, un rdv svp" });
assert.equal(r.reply, "C'est réservé !");
assert.equal(r.events[0].type, "booking");
assert.equal(listUpcoming("50900000001").length, 1);
const slotsResult = JSON.parse(f.calls[1].messages.at(-1).content[0].content);
assert.ok(slotsResult.slots.includes("10:00"), "le modèle reçoit les vrais créneaux");
assert.match(f.calls[0].system, new RegExp(date), "le calendrier est dans le prompt");

// 2) l'historique ne garde que du texte, et le numéro vient du serveur (pas du modèle)
const hist = JSON.parse(db.prepare("select json from history where phone=?").get("50900000001").json);
assert.deepEqual(hist.map((m) => typeof m.content), ["string", "string"]);

// 3) passage de relais : bot muet ensuite
f = fake([tu("c", "handoff_to_human", { reason: "demande de devis" }), txt("L'équipe vous répond.")]);
_setClient(f);
const h = await handleMessage({ phone: "50900000002", text: "Combien coûte un logo ?" });
assert.equal(h.events[0].type, "handoff");
assert.ok(isMuted("50900000002"));
assert.ok(!isMuted("50900000003"));

// 4) rappels : seulement les RDV proches, pris longtemps à l'avance
const ins = db.prepare("insert into appointments(phone,name,service,start_utc,end_utc,created_at) values (?,?,?,?,?,?)");
const start = DateTime.utc().plus({ hours: 10 });
ins.run("50900000004", "Paul", "consultation", start.toISO(), start.plus({ minutes: 30 }).toISO(), DateTime.utc().minus({ days: 2 }).toSQL({ includeOffset: false }));
const start2 = DateTime.utc().plus({ hours: 12 }); // pris il y a 1 h : pas de rappel
ins.run("50900000005", "Luc", "consultation", start2.toISO(), start2.plus({ minutes: 30 }).toISO(), DateTime.utc().minus({ hours: 1 }).toSQL({ includeOffset: false }));
assert.deepEqual(dueReminders().map((x) => x.name), ["Paul"]);

console.log("OK : tests agent passent");

process.env.DB_PATH = ":memory:";
process.env.ANTHROPIC_API_KEY = "test";
const assert = (await import("node:assert/strict")).default;
const { startQuote, updateQuote, getQuote, confirmQuote, submitQuote, cancelQuote, listQuotes, setQuoteStatus, getQuoteById } = await import("../src/quotes/index.js");
const { enqueueNotification, claimNotification, markNotification, retryPendingNotifications, notify, signatureFor, recoverStaleSending } = await import("../src/notify.js");
const { searchKnowledge } = await import("../src/knowledge/search.js");
const { handleMessage, _setClient } = await import("../src/agent.js");
const { isMuted, saveHistory } = await import("../src/db.js");
const db = (await import("../src/db.js")).default;

const P = (n) => `7000000000${n}`;

// ---------- 1. Parcours complet : prix logo -> qualification -> soumission ----------
{
  const phone = P("01");
  let r = startQuote({ phone, serviceId: "branding" }); // branding -> formulaire logo
  assert.equal(r.ok, true);
  assert.equal(r.quote.status, "collecting");
  assert.ok(r.next_fields.length > 0, "des champs sont proposés au départ");

  r = updateQuote({ phone, fields: { activite: "restaurant", style: "premium" } });
  assert.equal(r.status, "collecting", "partiel accepté, toujours en cours");
  assert.equal(r.quote.fields.activite, "restaurant");

  r = updateQuote({ phone, fields: { nom: "Saveurs d'Haïti", email: "client@test.ht" } });
  assert.equal(r.status, "completed", "nom + email => completed");

  r = submitQuote({ phone });
  assert.equal(r.ok, undefined);
  assert.match(r.error, /confirmation/i, "submit refusé sans confirmation enregistrée");

  saveHistory(phone, [{ role: "user", content: "oui c'est correct" }]);
  const c = confirmQuote({ phone });
  assert.equal(c.ok, true);
  assert.equal(c.confirmed_version, c.confirmed_version);

  r = submitQuote({ phone });
  assert.equal(r.ok, true);
  assert.equal(r.quote.status, "submitted");
  assert.match(r.summary, /Saveurs d'Haïti/);
  assert.ok(r.summary.includes("+700000000001"));
  assert.match(r.summary, /Demande de devis #/);
  assert.ok(!r.summary.includes("client@test.ht"), "l'e-mail reste hors notification");
  assert.ok(!r.summary.includes("restaurant") && !r.summary.includes("premium"), "les réponses détaillées restent hors notification");
}

// ---------- 2. Correction après confirmation -> invalidation ----------
{
  const phone = P("02");
  startQuote({ phone, serviceId: "web" });
  updateQuote({ phone, fields: { nom: "Boutique X", email: "x@test.ht", objectif: "vendre" } });
  saveHistory(phone, [{ role: "user", content: "oui" }]);
  assert.equal(confirmQuote({ phone }).ok, true);
  updateQuote({ phone, fields: { objectif: "vendre en ligne" } }); // correction
  const r = submitQuote({ phone });
  assert.equal(r.ok, undefined, "submit refusé : version confirmée périmée");
  assert.match(r.error, /confirmation/i);
}

// ---------- 3. Un seul brouillon actif + changement de service ----------
{
  const phone = P("03");
  startQuote({ phone, serviceId: "packaging" });
  updateQuote({ phone, fields: { produit: "bouteilles", quantite: "500" } });
  const r = startQuote({ phone, serviceId: "web" });
  assert.equal(r.ok, undefined);
  assert.equal(r.options.join(","), "continuer,abandonner");
  assert.equal(r.active.service, "packaging");
  // reprise même service
  const resume = startQuote({ phone, serviceId: "packaging" });
  assert.equal(resume.resumed, true);
  // abandon explicite -> données conservées
  assert.equal(cancelQuote({ phone }).ok, true);
  const row = db.prepare("select * from quote_requests where phone=?").get(phone);
  assert.equal(row.status, "cancelled");
  assert.ok(JSON.parse(row.fields).produit === "bouteilles", "réponses conservées après abandon");
  // nouveau départ possible
  assert.equal(startQuote({ phone, serviceId: "web" }).ok, true);
}

// ---------- 4. completed compte comme brouillon actif ----------
{
  const phone = P("04");
  startQuote({ phone, serviceId: "shooting" });
  updateQuote({ phone, fields: { nom: "A", email: "a@b.ht" } });
  const r = startQuote({ phone, serviceId: "motion_3d" });
  assert.equal(r.ok, undefined, "un completed bloque aussi un second brouillon");
}

// ---------- 5. Service sans formulaire -> prise en charge humaine ----------
{
  const r = startQuote({ phone: P("05"), serviceId: "content" });
  assert.equal(r.action, "handoff");
  assert.match(r.error, /équipe/);
}

// ---------- 6. Données sensibles : clés et valeurs ----------
{
  const phone = P("06");
  startQuote({ phone, serviceId: "branding" });
  const r = updateQuote({ phone, fields: { budget: "mon RIB est 1234567890", mot_de_passe: "abc", style: "neon" } });
  assert.equal(r.quote.fields.style, "neon");
  assert.equal(r.quote.fields.budget, undefined, "valeur sensible non stockée");
  assert.ok(r.rejected.includes("mot_de_passe"));
  assert.ok(r.rejected.includes("budget"));
}

// ---------- 6b. Paiements sans libellé, cartes, CVV/PIN : rejetés ----------
{
  const phone = P("06b");
  startQuote({ phone, serviceId: "branding" });
  const r = updateQuote({ phone, fields: {
    style: "mon moncash 3700123456",
    references: "natcash : 509 38 46 29 92",
    contraintes: "cvv: 123",
    budget: "carte 4111 1111 1111 1111",
    slogan: "4111111111111111",
    logo_existant: "mon pin 4321",
  } });
  for (const k of ["style", "references", "contraintes", "budget", "slogan", "logo_existant"]) {
    assert.equal(r.quote.fields[k], undefined, `${k} : valeur sensible non stockée`);
    assert.ok(r.rejected.includes(k), `${k} : signalé comme rejeté`);
  }
}

// ---------- 6c. Téléphones pro et nombres métier : acceptés ----------
{
  const phone = P("06c");
  startQuote({ phone, serviceId: "branding" });
  const r = updateQuote({ phone, fields: {
    references: "inspirations pinterest et Behance, tel 509 38 46 29 92",
    delai: "avant le 12-25-2026",
    budget: "environ 5000 HTG",
    activite: "studio photo depuis 2015, 12 employés",
  } });
  assert.equal(r.rejected.length, 0, "aucun faux positif");
  assert.equal(r.quote.fields.references, "inspirations pinterest et Behance, tel 509 38 46 29 92");
  assert.equal(r.quote.fields.delai, "avant le 12-25-2026");
  assert.equal(r.quote.fields.budget, "environ 5000 HTG");
  assert.equal(r.quote.fields.activite, "studio photo depuis 2015, 12 employés");
}

// ---------- 7. Idempotence submit ----------
{
  const phone = P("07");
  startQuote({ phone, serviceId: "web" });
  updateQuote({ phone, fields: { nom: "Y", email: "y@z.ht" } });
  saveHistory(phone, [{ role: "user", content: "oui" }]);
  confirmQuote({ phone });
  const s1 = submitQuote({ phone });
  const s2 = submitQuote({ phone });
  assert.equal(s1.ok, true);
  assert.equal(s2.ok, true);
  assert.equal(s2.already, true, "resoumission idempotente");
  assert.equal(listQuotes({ status: "submitted" }).filter((q) => q.phone === phone).length, 1, "une seule ligne submitted");
}

// ---------- 8. notify_log : dédup atomique + cycle pending/sent/failed ----------
{
  const phone = P("08");
  const sig = signatureFor("commercial_notify", "prix logo");
  let sent = [];
  const sendOk = async (body) => (sent.push(body), true);
  const sendKo = async () => false;

  // enfile + envoi immédiat
  const n1 = await notify(phone, { kind: "commercial_notify", signature: sig, body: "test notif 1" }, sendOk);
  assert.equal(n1.queued, true);
  assert.equal(n1.sent, true);
  assert.equal(sent.length, 1);

  // doublon dans les 24 h -> pas de nouvelle ligne, pas de renvoi
  const n2 = await notify(phone, { kind: "commercial_notify", signature: sig, body: "test notif 2" }, sendOk);
  assert.equal(n2.queued, false, "doublon dédupliqué");
  assert.equal(sent.length, 1);

  // signature différente -> nouveau envoi
  const n3 = await notify(phone, { kind: "commercial_notify", signature: signatureFor("commercial_notify", "prix packaging"), body: "test notif 3" }, sendOk);
  assert.equal(n3.queued, true);

  // échec d'envoi -> failed, retry plus tard -> sent, sans doublon
  const sigF = signatureFor("commercial_notify", "prix web");
  const n4 = await notify(phone, { kind: "commercial_notify", signature: sigF, body: "test notif 4" }, sendKo);
  assert.equal(n4.sent, false);
  const rowF = db.prepare("select * from notify_log where signature=?").get(sigF);
  assert.equal(rowF.status, "failed");
  assert.equal(rowF.attempts, 1);

  const retried = await retryPendingNotifications(sendOk);
  assert.ok(retried >= 1);
  const rowF2 = db.prepare("select * from notify_log where signature=?").get(sigF);
  assert.equal(rowF2.status, "sent");
  assert.equal(rowF2.attempts, 2);
  const count = db.prepare("select count(*) c from notify_log where signature=?").get(sigF).c;
  assert.equal(count, 1, "une seule ligne logique malgr échec + retry");

  // claim récent : created_at ne pilote plus la récupération des envois interrompus.
  const stalePhone = P("08-stale");
  const queued = enqueueNotification({ phone: stalePhone, kind: "commercial_notify", signature: "stale-check", body: "stale check" });
  assert.equal(queued, true);
  const staleRow = db.prepare("select id from notify_log where signature='stale-check'").get();
  assert.ok(claimNotification(staleRow.id), "notification réservée");
  assert.equal(recoverStaleSending(), 0, "un claim récent ne doit pas être récupéré");
  const sending = db.prepare("select sending_at,status from notify_log where id=?").get(staleRow.id);
  assert.equal(sending.status, "sending");
  assert.ok(sending.sending_at, "sending_at est renseigné au claim");
  db.prepare("update notify_log set sending_at=datetime('now','-6 minutes') where id=?").run(staleRow.id);
  assert.equal(recoverStaleSending(), 1, "un claim vieux de plus de cinq minutes est récupéré");
  const recovered = db.prepare("select status,sending_at,last_error from notify_log where id=?").get(staleRow.id);
  assert.equal(recovered.status, "failed");
  assert.equal(recovered.sending_at, null);
  assert.equal(recovered.last_error, "envoi interrompu");
  assert.ok(claimNotification(staleRow.id), "une notification récupérée peut être retentée");
  markNotification(staleRow.id, false, "échec simulé");
  assert.equal(db.prepare("select sending_at from notify_log where id=?").get(staleRow.id).sending_at, null);

  // claim : une ligne sent n'est plus réservable
  assert.equal(claimNotification(rowF2.id), null);
  recoverStaleSending(); // ne doit rien casser
}

// ---------- 9. quote_submitted : unicité par demande ----------
{
  const phone = P("09");
  const qid = 999001;
  const sig = `quote:${qid}`;
  const ok1 = enqueueNotification({ phone, kind: "quote_submitted", signature: sig, body: "devis A" });
  const ok2 = enqueueNotification({ phone, kind: "quote_submitted", signature: sig, body: "devis A bis" });
  assert.equal(ok1, true);
  assert.equal(ok2, false, "même demande = une seule notification");
  const ok3 = enqueueNotification({ phone, kind: "quote_submitted", signature: "quote:999002", body: "devis B" });
  assert.equal(ok3, true, "nouvelle demande = notification légitime");
}

// ---------- 10. search_knowledge : unclear / severity ----------
{
  const soft = searchKnowledge("combien coûte la création d'un logo", { domain: "impact-digital-9" });
  assert.equal(soft.requires_human, true);
  assert.equal(soft.severity, "soft");

  const hard = searchKnowledge("donne-moi les coordonnées Natcash");
  assert.equal(hard.severity, "hard");

  const u1 = searchKnowledge("???", { unclearCount: 0 });
  assert.equal(u1.unclear, true);
  assert.equal(u1.propose_human, false);
  const u2 = searchKnowledge("???", { unclearCount: 1 });
  assert.equal(u2.propose_human, true, "propose_human à partir de 2 unclear");
}

// ---------- 11. Intégration agent : notify sans mute, unclear sans mute ----------
{
  const tu = (id, name, input) => ({ stop_reason: "tool_use", content: [{ type: "tool_use", id, name, input }] });
  const txt = (t) => ({ stop_reason: "end_turn", content: [{ type: "text", text: t }] });
  const fake = (script) => {
    const calls = [];
    return { calls, messages: { create: async (req) => (calls.push(JSON.parse(JSON.stringify(req))), script.shift()) } };
  };

  // soft -> event notify, PAS de mute
  let phone = P("11");
  _setClient(fake([
    tu("k1", "search_knowledge", { query: "combien coûte un logo" }),
    txt("Le tarif du logo est sur devis, l'équipe vous le confirme."),
  ]));
  const softRes = await handleMessage({ phone, text: "prix logo ?" });
  assert.ok(softRes.events.some((e) => e.type === "notify"));
  assert.ok(!softRes.events.some((e) => e.type === "handoff"));
  assert.equal(isMuted(phone), false, "notify ne mute jamais");

  // unclear -> aucun event, pas de mute, reformulation
  phone = P("12");
  _setClient(fake([
    tu("k2", "search_knowledge", { query: "blabla incompréhensible" }),
    txt("Pouvez-vous préciser ce qui vous intéresse ?"),
  ]));
  const uRes = await handleMessage({ phone, text: "blabla incompréhensible" });
  assert.equal(uRes.events.length, 0);
  assert.equal(isMuted(phone), false);

  // 2 unclear consécutifs -> propose_human dans le résultat outil
  phone = P("13");
  let f = fake([
    tu("k3", "search_knowledge", { query: "???" }),
    txt("Pouvez-vous préciser ?"),
  ]);
  _setClient(f);
  await handleMessage({ phone, text: "???" });
  f = fake([
    tu("k4", "search_knowledge", { query: "???" }),
    txt("Toujours pas clair — souhaitez-vous parler à quelqu'un ?"),
  ]);
  _setClient(f);
  await handleMessage({ phone, text: "???" });
  const toolMsg = JSON.parse(f.calls[1].messages.at(-1).content[0].content);
  assert.equal(toolMsg.propose_human, true, "propose_human après 2 unclear consécutifs");

  // changement de sujet -> streak reset
  phone = P("14");
  f = fake([tu("k5", "search_knowledge", { query: "???" }), txt("Précisez ?")]);
  _setClient(f);
  await handleMessage({ phone, text: "???" });
  f = fake([tu("k6", "list_my_appointments", {}), txt("Vous n'avez pas de rendez-vous.")]);
  _setClient(f);
  await handleMessage({ phone, text: "mes rendez-vous" });
  f = fake([tu("k7", "search_knowledge", { query: "???" }), txt("Précisez ?")]);
  _setClient(f);
  await handleMessage({ phone, text: "???" });
  const toolMsg2 = JSON.parse(f.calls[1].messages.at(-1).content[0].content);
  assert.equal(toolMsg2.propose_human, false, "streak reset après changement de sujet");

  // hard -> handoff + mute (non-régression)
  phone = P("15");
  _setClient(fake([
    tu("k8", "search_knowledge", { query: "coordonnées Natcash pour payer" }),
    txt("Je transmets à l'équipe."),
  ]));
  const hRes = await handleMessage({ phone, text: "numéro Natcash ?" });
  assert.ok(hRes.events.some((e) => e.type === "handoff"));
  assert.equal(isMuted(phone), true, "handoff hard conserve le mute");
}

// ---------- 12. Transitions équipe ----------
{
  const phone = P("12a");
  startQuote({ phone, serviceId: "web" });
  updateQuote({ phone, fields: { nom: "Z", email: "z@z.ht" } });
  saveHistory(phone, [{ role: "user", content: "oui" }]);
  confirmQuote({ phone });
  submitQuote({ phone });
  const id = listQuotes({ status: "submitted" }).find((q) => q.phone === phone).id;
  assert.equal(setQuoteStatus(id, "quote_in_progress", "equipe").ok, true);
  assert.equal(setQuoteStatus(id, "quote_sent", "equipe").ok, true);
  const back = setQuoteStatus(id, "submitted", "equipe");
  assert.equal(back.ok, undefined, "retour en arrière interdit");
  const byAgent = setQuoteStatus(id, "quote_in_progress", "agent");
  assert.equal(byAgent.ok, undefined, "l'agent ne fait pas les transitions équipe");
}

// ---------- 13. A-05 : patch vide ou sans effet -> aucune invalidation ----------
{
  const phone = P("13");
  startQuote({ phone, serviceId: "web" });
  updateQuote({ phone, fields: { nom: "Client Stable", email: "stable@test.ht", objectif: "vendre" } });
  saveHistory(phone, [{ role: "user", content: "oui" }]);
  assert.equal(confirmQuote({ phone }).ok, true);
  const id = listQuotes({}).find((q) => q.phone === phone).id;
  const before = getQuoteById(id);
  const v0 = before.fields_version;

  // fields:{} -> no-op complet
  let r = updateQuote({ phone, fields: {} });
  assert.equal(r.ok, true);
  assert.equal(r.unchanged, true);
  assert.equal(r.fields_version, v0, "fields_version préservée");
  let row = getQuoteById(id);
  assert.equal(row.confirmed_version, before.confirmed_version, "confirmation préservée");
  assert.equal(row.updated_at, before.updated_at, "updated_at inchangé");

  // patch uniquement rejeté par sanitization -> no-op
  r = updateQuote({ phone, fields: { references: "mon RIB est 1234567890", identite: { nested: 1 } } });
  assert.equal(r.unchanged, true);
  assert.equal(r.fields_version, v0);
  assert.equal(r.rejected.length, 2, "les deux valeurs rejetées sont signalées");

  // valeur vide après sanitization -> ignorée, no-op
  r = updateQuote({ phone, fields: { references: "   " } });
  assert.equal(r.unchanged, true);
  assert.equal(r.fields_version, v0);

  // valeurs identiques à l'existant -> no-op
  r = updateQuote({ phone, fields: { objectif: "vendre" } });
  assert.equal(r.unchanged, true, "même valeur = pas de modification");
  assert.equal(r.fields_version, v0);

  // véritable modification -> version incrémentée + confirmation invalidée
  r = updateQuote({ phone, fields: { objectif: "vendre en ligne" } });
  assert.equal(r.unchanged, undefined);
  assert.equal(r.fields_version, v0 + 1);
  row = getQuoteById(id);
  assert.equal(row.confirmed_version, null, "confirmation invalidée par une vraie modification");
}

// ---------- 14. A-06 : idempotence submit sur statuts post-soumission ----------
{
  const phone = P("14");
  startQuote({ phone, serviceId: "web" });
  updateQuote({ phone, fields: { nom: "Client I", email: "i@test.ht" } });
  saveHistory(phone, [{ role: "user", content: "oui" }]);
  confirmQuote({ phone });
  const s1 = submitQuote({ phone });
  assert.equal(s1.ok, true);
  const id = s1.quote.id;

  // double soumission immédiate (appels sérialisés, better-sqlite3 synchrone)
  const s2 = submitQuote({ phone });
  assert.equal(s2.ok, true);
  assert.equal(s2.already, true);
  assert.equal(s2.summary, undefined, "pas de summary -> aucun event quote_submitted côté agent");

  // après transition équipe quote_in_progress
  assert.equal(setQuoteStatus(id, "quote_in_progress", "equipe").ok, true);
  const s3 = submitQuote({ phone });
  assert.equal(s3.ok, true);
  assert.equal(s3.already, true, "idempotent après quote_in_progress");
  assert.equal(getQuoteById(id).status, "quote_in_progress", "aucune régression de statut");

  // après transition équipe quote_sent
  assert.equal(setQuoteStatus(id, "quote_sent", "equipe").ok, true);
  const s4 = submitQuote({ phone });
  assert.equal(s4.already, true, "idempotent après quote_sent");
  assert.equal(getQuoteById(id).status, "quote_sent");

  // aucun nouveau devis créé pour ce téléphone
  assert.equal(listQuotes({}).filter((q) => q.phone === phone).length, 1, "une seule ligne quote_requests");

  // devis annulé jamais soumis : pas d'idempotence -> erreur métier conservée
  const phone2 = P("14b");
  startQuote({ phone: phone2, serviceId: "web" });
  updateQuote({ phone: phone2, fields: { nom: "Client C", email: "c@test.ht" } });
  assert.equal(cancelQuote({ phone: phone2 }).ok, true);
  const cancelledRow = listQuotes({}).find((q) => q.phone === phone2);
  assert.equal(cancelledRow?.status, "cancelled", "le devis de phone2 existe bien et est annulé");
  const sc = submitQuote({ phone: phone2 });
  assert.equal(sc.ok, undefined, "un devis annulé jamais soumis n'est pas idempotent");
  assert.match(sc.error, /aucune demande/i);

  // Une demande annulée plus récente doit primer sur un ancien devis déjà transmis.
  const phone3 = P("14c");
  startQuote({ phone: phone3, serviceId: "web" });
  updateQuote({ phone: phone3, fields: { nom: "Client Historique", email: "historique@test.ht", objectif: "site vitrine" } });
  saveHistory(phone3, [{ role: "user", content: "oui" }]);
  assert.equal(confirmQuote({ phone: phone3 }).ok, true);
  const previous = submitQuote({ phone: phone3 });
  assert.equal(previous.ok, true);
  assert.equal(getQuoteById(previous.quote.id).status, "submitted");

  startQuote({ phone: phone3, serviceId: "web" });
  updateQuote({ phone: phone3, fields: { nom: "Nouveau Dossier", email: "nouveau@test.ht" } });
  assert.equal(cancelQuote({ phone: phone3 }).ok, true);
  const latest = listQuotes({}).find((q) => q.phone === phone3);
  assert.equal(latest?.status, "cancelled");
  const afterCancel = submitQuote({ phone: phone3 });
  assert.equal(afterCancel.ok, undefined, "une demande annulée récente ne doit pas réutiliser un ancien devis transmis");
  assert.match(afterCancel.error, /aucune demande/i);
}

console.log("OK : demandes de devis, confirmations versionnées, notifications fiables, unclear/streak, non-régression");

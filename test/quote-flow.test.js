process.env.DB_PATH = ":memory:";
process.env.ANTHROPIC_API_KEY = "test";
const assert = (await import("node:assert/strict")).default;
const { handleMessage, _setClient } = await import("../src/agent.js");
const { startQuote, updateQuote, getQuote, confirmQuote, submitQuote, listQuotes } = await import("../src/quotes/index.js");
const db = (await import("../src/db.js")).default;

// Faux client Claude : chaque handleMessage consomme le script fourni.
const tu = (id, name, input) => ({ type: "tool_use", id, name, input });
const toolTurn = (calls) => ({ stop_reason: "tool_use", content: calls.map((c) => tu(c.id, c.name, c.input)) });
const txt = (t) => ({ stop_reason: "end_turn", content: [{ type: "text", text: t }] });
const fake = (script) => {
  const calls = [];
  return { calls, messages: { create: async (req) => (calls.push(JSON.parse(JSON.stringify(req))), script.shift() ?? txt("…")) } };
};
const use = (script) => _setClient(fake(script));

const P = (n) => `7100000000${n}`;
const quoteOf = (phone) => db.prepare("select * from quote_requests where phone=? order by id desc limit 1").get(phone);

// ---------- 1. Parcours complet via handleMessage : devis -> OUI -> submitted + notification ----------
{
  const phone = P("01");

  use([toolTurn([{ id: "t1", name: "start_quote_request", input: { service_id: "branding" } }]), txt("Je vous pose quelques questions.")]);
  let res = await handleMessage({ phone, text: "Je veux un devis pour un logo" });
  assert.equal(res.reply, "Je vous pose quelques questions.");
  assert.equal(quoteOf(phone).status, "collecting");
  assert.equal(quoteOf(phone).service, "logo");

  use([toolTurn([{ id: "t2", name: "update_quote_request", input: { fields: { nom: "Saveurs d'Haïti", email: "client@test.ht", activite: "restaurant", style: "premium" } } }]), txt("Parfait, je résume.")]);
  res = await handleMessage({ phone, text: "Je m'appelle Saveurs d'Haïti, mon email est client@test.ht, c'est pour un restaurant" });
  assert.equal(quoteOf(phone).status, "completed", "nom + email => completed");

  // email ne doit PAS figurer parmi les champs manquants une fois fourni
  const g = getQuote({ phone });
  assert.ok(!g.missing.includes("email"), "email fourni -> absent des manquants");
  assert.ok(!g.missing.includes("nom"), "nom fourni -> absent des manquants");

  // Le client dit OUI : confirm_quote_request lit le TEXTE COURANT (pas l'historique
  // pas encore sauvegardé), puis submit_quote_request -> submitted + événement.
  use([toolTurn([
    { id: "t3", name: "confirm_quote_request", input: {} },
    { id: "t4", name: "submit_quote_request", input: {} },
  ]), txt("Votre demande a été transmise à l'équipe.")]);
  res = await handleMessage({ phone, text: "OUI" });
  const q = quoteOf(phone);
  assert.equal(q.status, "submitted", "devis soumis après confirmation réelle");
  assert.ok(q.submitted_at, "submitted_at renseigné");
  assert.ok(res.events.some((e) => e.type === "quote_submitted"), "notification propriétaire émise");
  assert.equal(res.reply, "Votre demande a été transmise à l'équipe.");

  // Seconde confirmation : idempotent, aucune notification en double.
  use([toolTurn([{ id: "t5", name: "submit_quote_request", input: {} }]), txt("C'est déjà transmis.")]);
  res = await handleMessage({ phone, text: "OUI encore" });
  assert.ok(!res.events.some((e) => e.type === "quote_submitted"), "pas de doublon de notification");
  assert.equal(listQuotes({ status: "submitted" }).filter((x) => x.phone === phone).length, 1);
  console.log("OK : parcours devis complet via handleMessage (confirm courant, submit, idempotence)");
}

// ---------- 2. « Oui mais… » et formulations réservées : confirmation refusée ----------
{
  const phone = P("02");
  startQuote({ phone, serviceId: "web" });
  updateQuote({ phone, fields: { nom: "Boutique X", email: "x@test.ht", objectif: "vendre" } });
  assert.equal(quoteOf(phone).status, "completed");

  for (const text of ["Oui mais je veux changer le prix", "ok sauf le délai", "oui à condition de remise"]) {
    const r = confirmQuote({ phone, userText: text });
    assert.equal(r.ok, undefined, `refusé : « ${text} »`);
  }
  assert.equal(quoteOf(phone).confirmed_version, null, "aucune confirmation enregistrée");

  // via handleMessage : le texte courant est transmis au outil
  use([toolTurn([{ id: "t1", name: "confirm_quote_request", input: {} }]), txt("Je vous refais le récapitulatif.")]);
  await handleMessage({ phone, text: "Oui mais je préfère en reparler" });
  assert.equal(quoteOf(phone).confirmed_version, null, "réserve détectée dans le parcours réel");

  // confirmations acceptées
  for (const text of ["OUI", "oui, je confirme", "ok", "d'accord"]) {
    const r = confirmQuote({ phone, userText: text });
    assert.equal(r.ok, true, `accepté : « ${text} »`);
  }
  // réponse négative / ambiguë
  for (const text of ["non", "peut-être", "je ne sais pas", ""]) {
    const r = confirmQuote({ phone, userText: text });
    assert.equal(r.ok, undefined, `refusé : « ${text} »`);
  }
  console.log("OK : confirmation — oui clair accepté, réserves et ambiguïtés refusées");
}

// ---------- 3. Email : absent, invalide, manquant dans les champs ----------
{
  const phone = P("03");
  startQuote({ phone, serviceId: "packaging" });
  const g0 = getQuote({ phone });
  assert.ok(g0.missing.includes("email"), "email listé parmi les manquants au départ");
  assert.ok(g0.missing.includes("nom"), "nom listé parmi les manquants");

  updateQuote({ phone, fields: { nom: "Cafétéria Z", email: "pas-un-email" } });
  assert.equal(quoteOf(phone).status, "collecting", "email invalide -> toujours collecting");
  let g = getQuote({ phone });
  assert.equal(g.quote.email, null, "email invalide non persisté");

  const r = updateQuote({ phone, fields: { email: "z@cafeteria.ht" } });
  assert.ok(!r.rejected.includes("email"), "email valide accepté après correction");
  assert.equal(quoteOf(phone).status, "completed");

  // email fourni après les autres informations, sans répétition de questions
  const phone2 = P("04");
  startQuote({ phone: phone2, serviceId: "shooting" });
  updateQuote({ phone: phone2, fields: { nom: "Studio Lumen", type_shooting: "produit", lieu: "Port-au-Prince" } });
  assert.equal(quoteOf(phone2).status, "collecting", "sans email -> collecting");
  updateQuote({ phone: phone2, fields: { email: "studio@test.ht" } });
  assert.equal(quoteOf(phone2).status, "completed", "email tardif complète le dossier");
  console.log("OK : email — absent listé, invalide rejeté, tardif accepté");
}

// ---------- 4. sanitizeValue : types non textuels ----------
{
  const phone = P("05");
  startQuote({ phone, serviceId: "branding" });
  const r = updateQuote({ phone, fields: {
    style: "premium",
    budget: { nested: "objet" },          // objet -> rejeté
    quantite: ["a", "b"],                  // tableau -> rejeté
    delai: null,                           // null -> rejeté
    references: "instagram @marque",
  } });
  assert.ok(r.rejected.includes("budget"), "objet rejeté");
  assert.ok(r.rejected.includes("quantite"), "tableau rejeté");
  assert.ok(r.rejected.includes("delai"), "null rejeté");
  const q = getQuote({ phone });
  assert.equal(q.quote.fields.budget, undefined, "aucun objet persisté");
  assert.equal(q.quote.fields.quantite, undefined, "aucun tableau persisté");

  // scalaires légitimes convertis explicitement
  updateQuote({ phone, fields: { budget: 5000, style: true } });
  const q2 = getQuote({ phone });
  assert.equal(q2.quote.fields.budget, "5000", "nombre -> chaîne");
  assert.equal(q2.quote.fields.style, "true", "booléen -> chaîne");

  // valeur contenant une donnée sensible -> rejetée
  const r2 = updateQuote({ phone, fields: { style: "moncash 509 37 00 00 00" } });
  assert.ok(r2.rejected.includes("style"), "donnée sensible rejetée");
  assert.equal(getQuote({ phone }).quote.fields.style, "true", "valeur sensible non écrasante");

  // payload malformé
  assert.equal(updateQuote({ phone, fields: "pas-objet" }).ok, undefined, "fields non-objet refusé");
  assert.equal(updateQuote({ phone, fields: [1, 2] }).ok, undefined, "fields tableau refusé");
  console.log("OK : sanitizeValue — scalaires admis, structures rejetées, sensibles filtrées");
}

// ---------- 5. confirmQuote : dépendance état — submit sans confirmation ----------
{
  const phone = P("06");
  startQuote({ phone, serviceId: "motion_3d" });
  updateQuote({ phone, fields: { nom: "Studio V", email: "v@test.ht", duree: "30s" } });
  assert.equal(quoteOf(phone).status, "completed");
  const r = submitQuote({ phone });
  assert.equal(r.ok, undefined, "submit refusé sans confirmation enregistrée");
  assert.equal(quoteOf(phone).status, "completed", "statut inchangé");
  console.log("OK : submit sans confirmation -> refus, état préservé");
}

console.log("OK : tous les tests quote-flow sont définis et exécutés.");

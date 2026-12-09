// Base de connaissances institutionnelles : le prompt système doit contenir l'identité
// d'ID9 Agency et les règles de réponse directe / handoff justifié.
// Tests déterministes : le client Claude est simulé, aucune API réelle.
process.env.DB_PATH = ":memory:";
process.env.ANTHROPIC_API_KEY = "test";
const assert = (await import("node:assert/strict")).default;
const { handleMessage, _setClient } = await import("../src/agent.js");
const { isMuted } = await import("../src/db.js");

const tu = (id, name, input) => ({ stop_reason: "tool_use", content: [{ type: "tool_use", id, name, input }] });
const txt = (t) => ({ stop_reason: "end_turn", content: [{ type: "text", text: t }] });
const fake = (script) => {
  const calls = [];
  return { calls, messages: { create: async (req) => (calls.push(JSON.parse(JSON.stringify(req))), script.shift()) } };
};
const say = async (phone, text) => handleMessage({ phone, text });

// 1) Le prompt système contient l'identité institutionnelle complète
let f = fake([txt("ok")]);
_setClient(f);
await say("k1", "Bonjour");
const system = f.calls[0].system;
for (const expected of ["Wensly Ferdinand", "2018", "Be impactful", "Impact Digital 9", "agence de création et de services digitaux"]) {
  assert.ok(system.includes(expected), `le prompt contient « ${expected} »`);
}
assert.match(system, /fondée en 2018 par Wensly Ferdinand/, "fondateur + année dans le prompt");
assert.match(system, /suivi.*clients ayant déjà un projet/, "suivi réservé aux clients existants");
assert.match(system, /question générale.*réservation|pendant une réservation/, "reprise du parcours après question générale");
assert.match(system, /sans inventer/, "interdiction d'inventer");

// 2) Questions institutionnelles FR / créole / EN : réponse directe, aucun handoff
const answers = {
  fr: "ID9 Agency a été fondée en 2018 par Wensly Ferdinand. Sa devise est « Be impactful ».",
  ht: "ID9 Agency se yon ajans dijital Wensly Ferdinand te fonde an 2018.",
  en: "ID9 Agency was founded in 2018 by Wensly Ferdinand.",
};
for (const [lang, question] of [
  ["fr", "Qui a créé ID9 Agency ?"],
  ["ht", "Kiyès ki kreye ID9 Agency?"],
  ["en", "Who founded ID9 Agency?"],
]) {
  f = fake([txt(answers[lang])]);
  _setClient(f);
  const r = await say(`k-${lang}`, question);
  assert.equal(r.reply, answers[lang], `réponse directe ${lang}`);
  assert.equal(r.events.length, 0, `aucun événement (handoff/booking) pour ${lang}`);
  assert.ok(!isMuted(`k-${lang}`), `aucun mute pour ${lang}`);
}

// 3) Question réellement inconnue : le handoff reste possible (non-régression)
f = fake([tu("h1", "handoff_to_human", { reason: "question hors périmètre" }), txt("L'équipe vous répondra.")]);
_setClient(f);
const h = await say("k-unknown", "Quel est le salaire duPDG?");
assert.equal(h.events[0]?.type, "handoff", "handoff sur information inconnue");
assert.ok(isMuted("k-unknown"), "mute posé après handoff");

// 4) Parcours de réservation préservé : slots -> book -> confirmation
const { DateTime } = await import("luxon");
const { config: C } = await import("../src/config.js");
const { listUpcoming } = await import("../src/booking.js");
let d = DateTime.now().setZone(C.timezone).plus({ days: 3 });
while (!C.hours[d.weekday]) d = d.plus({ days: 1 });
const date = d.toISODate();
f = fake([
  tu("s1", "get_available_slots", { date }),
  tu("s2", "book_appointment", { name: "Test Knowledge", service_id: "consultation", date, time: "10:00" }),
  txt("C'est réservé !"),
]);
_setClient(f);
const b = await say("k-book", "Je veux un rendez-vous");
assert.equal(b.reply, "C'est réservé !");
assert.equal(b.events[0]?.type, "booking");
assert.equal(listUpcoming("k-book").length, 1, "réservation créée normalement");

// 5) Le prompt contient toujours les règles de réservation (non-régression)
assert.match(system, /attends un "oui" explicite avant book_appointment/, "confirmation explicite toujours requise");
assert.match(system, /N'invente jamais une disponibilité/, "créneaux réels toujours exigés");

console.log("OK : base de connaissances institutionnelles");

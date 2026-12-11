// Moteur multi-fournisseurs : ordre de secours, classification d'erreurs, tool_calls.
// Toutes les réponses API sont simulées : aucune clé réelle, aucun appel réseau.
process.env.DB_PATH = ":memory:";
process.env.GEMINI_API_KEY = "test-gemini-key";
process.env.GROQ_API_KEY = "test-groq-key";
process.env.OPENROUTER_API_KEY = "test-openrouter-key";
process.env.OPENAI_API_KEY = "test-openai-key";
process.env.ANTHROPIC_API_KEY = "test-claude-key";
const assert = (await import("node:assert/strict")).default;
const { handleMessage, _setGemini, _setClient, _setChatFetch } = await import("../src/agent.js");
const { isMuted } = await import("../src/db.js");
const { listUpcoming } = await import("../src/booking.js");
const { DateTime } = await import("luxon");
const { config: C } = await import("../src/config.js");

// Ordre attendu avec toutes les clés : gemini (principal) -> groq -> openrouter -> openai -> claude
const okText = (text) => ({ ok: true, json: async () => ({ choices: [{ message: { role: "assistant", content: text } }] }) });
const okToolCalls = (calls) => ({
  ok: true,
  json: async () => ({ choices: [{ message: { role: "assistant", content: null, tool_calls: calls } }] }),
});
const httpError = (status) => ({ ok: false, status, text: async () => `erreur ${status}` });
const geminiOk = (text) => ({ candidates: [{ content: { parts: [{ text }] } }] });
const geminiParts = (parts) => ({ candidates: [{ content: { parts } }] });
const claudeOk = (text) => ({
  stop_reason: "end_turn",
  content: [{ type: "text", text }],
});

const chatCalls = [];
let chatScript = {}; // provider -> file de réponses/fonctions (reçoit l'appel courant)
const chatProvider = (url) =>
  url.includes("groq.com") ? "groq" : url.includes("openrouter") ? "openrouter" : url.includes("api.openai.com") ? "openai" : "?";
_setChatFetch(async (url, opts) => {
  const call = { url, body: JSON.parse(opts.body) };
  chatCalls.push(call);
  const queue = chatScript[chatProvider(url)] ?? [];
  const next = queue.length ? queue.shift() : okText(`${chatProvider(url)} reply`);
  return typeof next === "function" ? next(call) : next;
});
const claudeCalls = [];
_setClient({
  messages: {
    create: async (req) => {
      claudeCalls.push(req);
      return claudeOk("claude reply");
    },
  },
});

const say = async (phone, text = "Bonjour") => handleMessage({ phone, text });
const reset = (gemini, script = {}) => {
  chatCalls.length = 0;
  claudeCalls.length = 0;
  chatScript = script;
  _setGemini(gemini);
};
const geminiFail = (status) => async () => {
  const e = new Error(`Gemini ${status}`);
  e.status = status;
  throw e;
};
const callsTo = (provider) => chatCalls.filter((c) => chatProvider(c.url) === provider);

// 1) Gemini répond -> aucun secours sollicité
reset(async () => geminiOk("Reponse Gemini"));
let r = await say("p1");
assert.equal(r.reply, "Reponse Gemini");
assert.equal(chatCalls.length + claudeCalls.length, 0, "Gemini OK : pas d'appel de secours");

// 2) Gemini 429 -> Groq répond (ordre de secours respecté)
reset(geminiFail(429), { groq: [okText("Reponse Groq")] });
r = await say("p2");
assert.equal(r.reply, "Reponse Groq");
assert.equal(callsTo("groq").length, 1);
assert.equal(callsTo("openrouter").length + callsTo("openai").length + claudeCalls.length, 0, "secours suivants non appelés");
assert.equal(callsTo("groq")[0].body.model, "openai/gpt-oss-120b", "modèle Groq par défaut");
assert.ok(Array.isArray(callsTo("groq")[0].body.tools), "outils au format OpenAI envoyés");

// 3) Groq 401 -> sauté sans retry, OpenRouter répond
reset(geminiFail(500), { groq: [httpError(401)], openrouter: [okText("Reponse OpenRouter")] });
r = await say("p3");
assert.equal(r.reply, "Reponse OpenRouter");
assert.equal(callsTo("groq").length, 1, "401 : une seule tentative, pas de retry");
assert.equal(callsTo("openrouter").length, 1);
assert.equal(callsTo("openai").length + claudeCalls.length, 0);

// 4) Groq 403 -> sauté, OpenRouter 403 -> sauté, OpenAI répond
reset(geminiFail(429), {
  groq: [httpError(403)],
  openrouter: [httpError(403)],
  openai: [okText("Reponse OpenAI")],
});
r = await say("p4");
assert.equal(r.reply, "Reponse OpenAI");
assert.equal(callsTo("groq").length, 1);
assert.equal(callsTo("openrouter").length, 1);
assert.equal(callsTo("openai").length, 1);

// 5) 400 -> provider sauté sans retry ; timeout -> provider suivant ; réponse vide -> suivant
reset(geminiFail(429), {
  groq: [httpError(400)],
  openrouter: [async () => { throw new Error("The operation was aborted due to timeout"); }],
  openai: [okText("")], // contenu vide -> réponse vide
});
r = await say("p5");
assert.equal(r.reply, "claude reply", "400 + timeout + vide -> Claude prend le relais");
assert.equal(callsTo("groq").length, 1, "400 : une seule tentative");
assert.equal(callsTo("openrouter").length, 1, "timeout : une seule tentative");
assert.equal(callsTo("openai").length, 1, "réponse vide : pas de retry");
assert.equal(claudeCalls.length, 1);

// 6) 500 -> retry x2 puis provider suivant (3 appels)
reset(geminiFail(429), { groq: [httpError(500), httpError(500), httpError(500)], openrouter: [okText("Reponse OpenRouter")] });
r = await say("p6");
assert.equal(r.reply, "Reponse OpenRouter");
assert.equal(callsTo("groq").length, 3, "500 : 3 tentatives (1 + 2 retries)");
assert.equal(claudeCalls.length, 0);

// 7) Tous les fournisseurs échouent -> erreur propagée (handleMessage throw)
reset(geminiFail(429), {
  groq: [httpError(401)],
  openrouter: [httpError(403)],
  openai: [httpError(400)],
});
_setClient({ messages: { create: async () => { throw Object.assign(new Error("Claude 401"), { status: 401 }); } } });
await assert.rejects(() => say("p7"), /Claude 401|401/, "tous les fournisseurs en échec -> throw");
_setClient({ messages: { create: async () => claudeOk("claude reply") } });

// 8) Plusieurs tool_calls dans une seule réponse : tous exécutés, un seul appel de suivi
reset(geminiFail(429), {
  groq: [
    okToolCalls([
      { id: "t1", type: "function", function: { name: "list_my_appointments", arguments: "{}" } },
      { id: "t2", type: "function", function: { name: "list_my_appointments", arguments: "{}" } },
    ]),
    okText("Voici vos rendez-vous"),
  ],
});
r = await say("p8");
assert.equal(r.reply, "Voici vos rendez-vous");
assert.equal(callsTo("groq").length, 2, "1 appel outils + 1 appel de suivi");
const followUp = callsTo("groq")[1].body.messages;
const toolMsgs = followUp.filter((m) => m.role === "tool");
assert.equal(toolMsgs.length, 2, "les deux tool_results sont renvoyés");
assert.equal(toolMsgs[0].tool_call_id, "t1");
assert.equal(toolMsgs[1].tool_call_id, "t2");
assert.equal(followUp.at(-3).role, "assistant");
assert.ok(followUp.at(-3).tool_calls, "tool_calls conservés dans le message assistant");

// 9) ctx.mutated : mutation métier -> aucun fallback, même si la réponse est vide
const handoffCall = {
  id: "h1",
  type: "function",
  function: { name: "handoff_to_human", arguments: JSON.stringify({ reason: "plainte" }) },
};
reset(geminiFail(429), { groq: [okText("ne doit pas être appelé")] });
// gemini : 1er appel = tool_call handoff (mutated), 2e appel = réponse vide
let geminiTurn = 0;
_setGemini(async () => (++geminiTurn === 1
  ? geminiParts([{ functionCall: { name: "handoff_to_human", args: { reason: "plainte" } } }])
  : geminiParts([{ text: "" }])));
r = await say("p9");
assert.ok(callsTo("groq").length === 0 && claudeCalls.length === 0, "mutated : aucun fournisseur de secours appelé");
assert.ok(r.events.some((e) => e.type === "handoff"), "événement handoff conservé");
assert.ok(isMuted("p9"), "mute posé malgré l'absence de réponse du modèle");

// 10) Arguments JSON malformés : runTool jamais appelé, tool_result d'erreur, aucun mute/mutation
reset(geminiFail(429), {
  groq: [
    okToolCalls([
      { id: "bad1", type: "function", function: { name: "handoff_to_human", arguments: "{json cassé" } },
      { id: "bad2", type: "function", function: { name: "book_appointment", arguments: "pas-du-json" } },
    ]),
    okText("Pouvez-vous reformuler ?"),
  ],
});
r = await say("p10");
assert.equal(r.reply, "Pouvez-vous reformuler ?");
assert.ok(!isMuted("p10"), "arguments malformés : aucun mute posé");
assert.ok(!r.events.some((e) => e.type === "handoff" || e.type === "booking"), "aucune mutation métier");
const badFollowUp = callsTo("groq")[1].body.messages.filter((m) => m.role === "tool");
assert.equal(badFollowUp.length, 2);
for (const m of badFollowUp) {
  assert.match(m.content, /malformés/, "le modèle reçoit une erreur explicite");
}

// 11) Arguments absents, vides, blancs ou JSON non-objet : runTool jamais appelé,
//     tool_result d'erreur explicite, aucun mute/mutation. Un appel valide dans le même
//     lot continue de fonctionner.
reset(geminiFail(429), {
  groq: [
    okToolCalls([
      { id: "h-absent", type: "function", function: { name: "handoff_to_human" } },
      { id: "h-vide", type: "function", function: { name: "handoff_to_human", arguments: "" } },
      { id: "h-blanc", type: "function", function: { name: "handoff_to_human", arguments: "   " } },
      { id: "b-absent", type: "function", function: { name: "book_appointment" } },
      { id: "b-vide", type: "function", function: { name: "book_appointment", arguments: "" } },
      { id: "b-nonobjet", type: "function", function: { name: "book_appointment", arguments: "[1,2]" } },
      { id: "ok1", type: "function", function: { name: "list_my_appointments", arguments: "{}" } },
    ]),
    okText("Pouvez-vous préciser votre demande ?"),
  ],
});
r = await say("p11");
assert.equal(r.reply, "Pouvez-vous préciser votre demande ?");
assert.ok(!isMuted("p11"), "arguments absents/vides : aucun mute posé");
assert.ok(!r.events.some((e) => e.type === "handoff" || e.type === "booking"), "aucune mutation métier");
const mixedFollowUp = callsTo("groq")[1].body.messages.filter((m) => m.role === "tool");
assert.equal(mixedFollowUp.length, 7, "un tool_result par appel, y compris l'appel valide");
for (const id of ["h-absent", "h-vide", "h-blanc", "b-absent", "b-vide", "b-nonobjet"]) {
  const msg = mixedFollowUp.find((m) => m.tool_call_id === id);
  assert.ok(msg, `tool_result présent pour ${id}`);
  assert.match(msg.content, /malformés|absents/, `erreur explicite pour ${id}`);
}
const validResult = mixedFollowUp.find((m) => m.tool_call_id === "ok1");
assert.ok(!/malformés|absents/.test(validResult.content), "l'appel valide reçoit un vrai résultat métier");
assert.match(validResult.content, /rendez_vous/, "list_my_appointments exécuté normalement");

// 12) Objets vides et champs obligatoires manquants : runTool refuse, aucune mutation,
//     aucun mute. Un book_appointment complet dans le même lot fonctionne.
let bookDay = DateTime.now().setZone(C.timezone).plus({ days: 3 });
while (!C.hours[bookDay.weekday]) bookDay = bookDay.plus({ days: 1 });
const bookDate = bookDay.toISODate();
reset(geminiFail(429), {
  groq: [
    okToolCalls([
      { id: "hf1", type: "function", function: { name: "handoff_to_human", arguments: "{}" } },
      { id: "hf2", type: "function", function: { name: "handoff_to_human", arguments: JSON.stringify({ reason: "   " }) } },
      { id: "bk1", type: "function", function: { name: "book_appointment", arguments: "{}" } },
      { id: "bk2", type: "function", function: { name: "book_appointment", arguments: JSON.stringify({ service_id: "consultation", date: bookDate, time: "10:00" }) } },
      { id: "sl1", type: "function", function: { name: "get_available_slots", arguments: "{}" } },
      { id: "ca1", type: "function", function: { name: "cancel_appointment", arguments: "{}" } },
      { id: "bk3", type: "function", function: { name: "book_appointment", arguments: JSON.stringify({ name: "Client Test", service_id: "consultation", date: bookDate, time: "10:00" }) } },
    ]),
    okText("Traitement terminé"),
  ],
});
r = await say("p12");
assert.equal(r.reply, "Traitement terminé");
assert.ok(!isMuted("p12"), "handoff invalide : aucun mute posé");
assert.ok(!r.events.some((e) => e.type === "handoff"), "aucun événement handoff");
assert.equal(r.events.filter((e) => e.type === "booking").length, 1, "seule la réservation valide est créée");
const reqFollowUp = callsTo("groq")[1].body.messages.filter((m) => m.role === "tool");
assert.equal(reqFollowUp.length, 7);
for (const id of ["hf1", "hf2", "bk1", "bk2", "sl1", "ca1"]) {
  const msg = reqFollowUp.find((m) => m.tool_call_id === id);
  assert.ok(msg, `tool_result présent pour ${id}`);
  assert.match(msg.content, /manquants/, `erreur explicite pour ${id}`);
}
const validBook = reqFollowUp.find((m) => m.tool_call_id === "bk3");
assert.match(validBook.content, /"ok":true/, "book_appointment valide exécuté");
assert.match(validBook.content, /rendez_vous/, "réservation retournée au modèle");


// 13) Validation serveur stricte : champs supplémentaires et valeurs hors limites ne mutent jamais l'état.
let strictDay = DateTime.now().setZone(C.timezone).plus({ days: 4 });
while (!C.hours[strictDay.weekday]) strictDay = strictDay.plus({ days: 1 });
const strictDate = strictDay.toISODate();
reset(geminiFail(429), {
  groq: [
    okToolCalls([
      { id: "extra-book", type: "function", function: { name: "book_appointment", arguments: JSON.stringify({ name: "Client test", service_id: "consultation", date: strictDate, time: "10:00", phone: "50900000099" }) } },
      { id: "long-name", type: "function", function: { name: "book_appointment", arguments: JSON.stringify({ name: "N".repeat(101), service_id: "consultation", date: strictDate, time: "11:00" }) } },
      { id: "bad-id", type: "function", function: { name: "cancel_appointment", arguments: JSON.stringify({ appointment_id: -1 }) } },
      { id: "extra-handoff", type: "function", function: { name: "handoff_to_human", arguments: JSON.stringify({ reason: "devis", phone: "50900000099" }) } },
      { id: "bad-date", type: "function", function: { name: "get_available_slots", arguments: JSON.stringify({ date: "2026-1-2" }) } },
    ]),
    okText("Arguments refusés"),
  ],
});
r = await say("strict-validation");
assert.equal(r.reply, "Arguments refusés");
assert.equal(r.events.filter((event) => event.type === "booking").length, 0, "aucune réservation avec un champ inattendu ou nom hors limite");
assert.equal(r.events.filter((event) => event.type === "handoff").length, 0, "aucun relais avec un champ inattendu");
assert.ok(!isMuted("strict-validation"), "aucun mute déclenché par un relais invalide");
const strictResults = callsTo("groq")[1].body.messages.filter((message) => message.role === "tool");
assert.equal(strictResults.length, 5);
for (const message of strictResults) assert.match(message.content, /error/, "chaque argument invalide est refusé côté serveur");


 // 14) Une seule mutation métier est exécutée par tour, même si le fournisseur en demande plusieurs.
let multiDay = DateTime.now().setZone(C.timezone).plus({ days: 5 });
while (!C.hours[multiDay.weekday]) multiDay = multiDay.plus({ days: 1 });
const multiDate = multiDay.toISODate();
reset(geminiFail(429), {
  groq: [
    okToolCalls([
      { id: "book-one", type: "function", function: { name: "book_appointment", arguments: JSON.stringify({ name: "Client test", service_id: "consultation", date: multiDate, time: "10:00" }) } },
      { id: "book-two", type: "function", function: { name: "book_appointment", arguments: JSON.stringify({ name: "Client test", service_id: "consultation", date: multiDate, time: "11:00" }) } },
    ]),
    okText("Une seule réservation traitée"),
  ],
});
r = await say("50900000003");
assert.equal(r.events.filter((event) => event.type === "booking").length, 1, "un seul événement de réservation est émis");
assert.equal(listUpcoming("50900000003").length, 1, "une seule réservation est créée dans SQLite");
const schemaTools = callsTo("groq")[1].body.tools;
const bookingSchema = schemaTools.find((tool) => tool.function.name === "book_appointment").function.parameters;
assert.ok(new RegExp(bookingSchema.properties.time.pattern).test("10:00"), "le schéma fournisseur accepte une heure HH:mm");
assert.ok(!new RegExp(bookingSchema.properties.time.pattern).test("10-00"), "le schéma fournisseur rejette une heure mal formée");
const multiResults = callsTo("groq")[1].body.messages.filter((message) => message.role === "tool");
assert.equal(multiResults.length, 2);
assert.match(multiResults.find((message) => message.tool_call_id === "book-two").content, /Une seule mutation métier/);

console.log("OK : moteur multi-fournisseurs, validation stricte et mutation unique");

process.env.DB_PATH = ":memory:";
process.env.GEMINI_API_KEY = "g";
process.env.ANTHROPIC_API_KEY = "a";
const assert = (await import("node:assert/strict")).default;
const { handleMessage, _setGemini, _setClient } = await import("../src/agent.js");
const { DateTime } = await import("luxon");
const { config: C } = await import("../src/config.js");
const { listUpcoming } = await import("../src/booking.js");

const claudeOk = (t) => ({ calls: [], messages: { create: async function (req) { this.calls?.push(req); return { stop_reason: "end_turn", content: [{ type: "text", text: t }] }; } } });
const quota = Object.assign(new Error("Gemini 429"), { status: 429 });

// 1) Gemini en panne -> Claude répond
_setGemini(async () => { throw quota; });
let seen = [];
_setClient({ messages: { create: async (req) => (seen.push(req.model), { stop_reason: "end_turn", content: [{ type: "text", text: "Réponse de secours" }] }) } });
let r = await handleMessage({ phone: "50900000001", text: "Bonjour" });
assert.equal(r.reply, "Réponse de secours");
assert.equal(seen[0], "claude-sonnet-5-5");

// 2) Gemini OK -> Claude n'est pas appelé
let claudeCalled = false;
_setGemini(async () => ({ candidates: [{ content: { role: "model", parts: [{ text: "Réponse Gemini" }] } }] }));
_setClient({ messages: { create: async () => ((claudeCalled = true), { stop_reason: "end_turn", content: [] }) } });
r = await handleMessage({ phone: "50900000002", text: "Bonjour" });
assert.equal(r.reply, "Réponse Gemini");
assert.equal(claudeCalled, false);

// 3) Gemini renvoie du vide (blocage) -> secours aussi
_setGemini(async () => ({ candidates: [] }));
_setClient({ messages: { create: async () => ({ stop_reason: "end_turn", content: [{ type: "text", text: "Claude à la rescousse" }] }) } });
r = await handleMessage({ phone: "50900000003", text: "Bonjour" });
assert.equal(r.reply, "Claude à la rescousse");

// 4) les deux échouent -> l'erreur remonte (le serveur enverra l'excuse au client)
_setGemini(async () => { throw quota; });
_setClient({ messages: { create: async () => { throw Object.assign(new Error("Claude 401"), { status: 401 }); } } });
await assert.rejects(handleMessage({ phone: "50900000004", text: "Bonjour" }), /Claude 401/);

// Jour ouvré à ≥ 3 jours pour des réservations fiables
let d = DateTime.now().setZone(C.timezone).plus({ days: 3 });
while (!C.hours[d.weekday]) d = d.plus({ days: 1 });
const bdate = d.toISODate();
const bookCall = (name, service, time) => ({
  candidates: [{ content: { role: "model", parts: [{ functionCall: { name: "book_appointment", args: { name, service_id: service, date: bdate, time } } }] } }],
});
const claudeInterdit = () => {
  claudeCalled = true;
  return { stop_reason: "end_turn", content: [{ type: "text", text: "NE DOIT PAS ARRIVER" }] };
};
claudeCalled = false; // reset du drapeau du test 2

// 5) Gemini réserve puis répond vide -> PAS de fallback, une seule réservation, événement conservé
let geminiCalls = 0;
_setGemini(async () => (++geminiCalls === 1
  ? bookCall("Marie", "consultation", "10:00")
  : { candidates: [] }));
_setClient({ messages: { create: async () => claudeInterdit() } });
r = await handleMessage({ phone: "50900000005", text: "oui" });
assert.equal(claudeCalled, false, "pas de fallback après une mutation");
assert.equal(listUpcoming("50900000005").length, 1, "une seule réservation");
assert.equal(r.events.length, 1);
assert.equal(r.events[0].type, "booking", "l'événement métier est conservé");
assert.match(r.reply, /souci technique/);

// 6) Gemini réserve puis plante -> même protection, événement conservé
geminiCalls = 0;
_setGemini(async () => {
  if (++geminiCalls === 1) return bookCall("Luc", "shooting", "11:00");
  throw quota;
});
r = await handleMessage({ phone: "50900000006", text: "oui" });
assert.equal(claudeCalled, false, "pas de fallback après une mutation même en cas d'erreur");
assert.equal(listUpcoming("50900000006").length, 1);
assert.equal(r.events[0].type, "booking");

// 7) Sans mutation, le fallback reste automatique (régression du comportement nominal)
_setGemini(async () => { throw quota; });
_setClient({ messages: { create: async () => ({ stop_reason: "end_turn", content: [{ type: "text", text: "Secours OK" }] }) } });
r = await handleMessage({ phone: "50900000007", text: "Bonjour" });
assert.equal(r.reply, "Secours OK");
assert.deepEqual(r.events, []);

console.log("OK : tests secours passent");

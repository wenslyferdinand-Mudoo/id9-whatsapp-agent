process.env.DB_PATH = ":memory:";
process.env.GEMINI_API_KEY = "g";
process.env.ANTHROPIC_API_KEY = "a";
const assert = (await import("node:assert/strict")).default;
const { handleMessage, _setGemini, _setClient } = await import("../src/agent.js");

const claudeOk = (t) => ({ calls: [], messages: { create: async function (req) { this.calls?.push(req); return { stop_reason: "end_turn", content: [{ type: "text", text: t }] }; } } });
const quota = Object.assign(new Error("Gemini 429"), { status: 429 });

// 1) Gemini en panne -> Claude répond
_setGemini(async () => { throw quota; });
let seen = [];
_setClient({ messages: { create: async (req) => (seen.push(req.model), { stop_reason: "end_turn", content: [{ type: "text", text: "Réponse de secours" }] }) } });
let r = await handleMessage({ phone: "50911111111", text: "Bonjour" });
assert.equal(r.reply, "Réponse de secours");
assert.equal(seen[0], "claude-sonnet-5-5");

// 2) Gemini OK -> Claude n'est pas appelé
let claudeCalled = false;
_setGemini(async () => ({ candidates: [{ content: { role: "model", parts: [{ text: "Réponse Gemini" }] } }] }));
_setClient({ messages: { create: async () => ((claudeCalled = true), { stop_reason: "end_turn", content: [] }) } });
r = await handleMessage({ phone: "50922222222", text: "Bonjour" });
assert.equal(r.reply, "Réponse Gemini");
assert.equal(claudeCalled, false);

// 3) Gemini renvoie du vide (blocage) -> secours aussi
_setGemini(async () => ({ candidates: [] }));
_setClient({ messages: { create: async () => ({ stop_reason: "end_turn", content: [{ type: "text", text: "Claude à la rescousse" }] }) } });
r = await handleMessage({ phone: "50933333333", text: "Bonjour" });
assert.equal(r.reply, "Claude à la rescousse");

// 4) les deux échouent -> l'erreur remonte (le serveur enverra l'excuse au client)
_setGemini(async () => { throw quota; });
_setClient({ messages: { create: async () => { throw Object.assign(new Error("Claude 401"), { status: 401 }); } } });
await assert.rejects(handleMessage({ phone: "50944444444", text: "Bonjour" }), /Claude 401/);

console.log("OK : tests secours passent");

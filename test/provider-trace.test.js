import assert from "node:assert/strict";
process.env.DB_PATH = ":memory:";
process.env.GEMINI_API_KEY = "synthetic-gemini-key";
process.env.ANTHROPIC_API_KEY = "synthetic-claude-key";
const { handleMessage, _setGemini, _setClient } = await import("../src/agent.js");

const logs = [];
const originalLog = console.log;
const originalError = console.error;
console.log = (...args) => logs.push(args.join(" "));
console.error = () => {};
try {
  _setGemini(async () => ({ candidates: [{ content: { parts: [{ text: "Réponse Gemini" }] } }] }));
  let result = await handleMessage({ phone: "50900000001", text: "Message synthétique" });
  assert.equal(result.provider, "gemini");
  assert.ok(logs.some((line) => line.includes("IA : réponse de gemini")));

  _setGemini(async () => { throw Object.assign(new Error("quota simulé"), { status: 429 }); });
  _setClient({ messages: { create: async () => ({ stop_reason: "end_turn", content: [{ type: "text", text: "Réponse Claude" }] }) } });
  result = await handleMessage({ phone: "50900000002", text: "Autre message synthétique" });
  assert.equal(result.provider, "claude", "le fournisseur de secours réellement gagnant est retourné");
  assert.ok(logs.some((line) => line.includes("IA : réponse de claude")));
  assert.ok(logs.every((line) => !line.includes("50900000001") && !line.includes("Message synthétique")), "aucune donnée client dans les logs");
} finally {
  console.log = originalLog;
  console.error = originalError;
}
console.log("OK : traçabilité du fournisseur IA");

// LLM_ORDER invalide : le moteur doit dégrader proprement vers le fournisseur principal.
// Processus isolé car LLM_ORDER est lu au chargement du module.
process.env.DB_PATH = ":memory:";
process.env.GEMINI_API_KEY = "test-gemini-key";
process.env.ANTHROPIC_API_KEY = "test-claude-key";
process.env.LLM_ORDER = "fournisseur-inconnu,sans-cle-configuree";
const assert = (await import("node:assert/strict")).default;
const { handleMessage, _setGemini, _setClient } = await import("../src/agent.js");

let geminiCalls = 0;
let claudeCalls = 0;
_setGemini(async () => {
  geminiCalls++;
  return { candidates: [{ content: { parts: [{ text: "Reponse Gemini" }] } }] };
});
_setClient({
  messages: {
    create: async () => {
      claudeCalls++;
      return { stop_reason: "end_turn", content: [{ type: "text", text: "claude" }] };
    },
  },
});

const r = await handleMessage({ phone: "order-test", text: "Bonjour" });
assert.equal(r.reply, "Reponse Gemini", "retour au fournisseur principal");
assert.equal(geminiCalls, 1);
assert.equal(claudeCalls, 0, "les ids invalides de LLM_ORDER sont ignorés");
console.log("OK : LLM_ORDER invalide -> fournisseur principal");

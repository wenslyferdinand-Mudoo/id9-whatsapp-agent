process.env.DB_PATH = ":memory:";
process.env.LLM_PROVIDER = "gemini";
process.env.GEMINI_API_KEY = "test";
const assert = (await import("node:assert/strict")).default;
const { DateTime } = await import("luxon");
const { config: C } = await import("../src/config.js");
const { handleMessage, _setGemini, geminiHttp } = await import("../src/agent.js");
const { listUpcoming } = await import("../src/booking.js");
const { isMuted } = await import("../src/db.js");

let d = DateTime.now().setZone(C.timezone).plus({ days: 3 });
while (!C.hours[d.weekday]) d = d.plus({ days: 1 });
const date = d.toISODate();

const fc = (name, args, extra = {}) => ({ candidates: [{ content: { role: "model", parts: [{ functionCall: { name, args }, ...extra }] } }] });
const txt = (t) => ({ candidates: [{ content: { role: "model", parts: [{ text: "(rÃ©flexion)", thought: true }, { text: t }] } }] });
const fake = (script) => {
  const calls = [];
  _setGemini(async (req) => (calls.push(JSON.parse(JSON.stringify(req))), script.shift()));
  return calls;
};

// 1) rÃ©servation complÃ¨te avec une Â« thought signature Â» qui doit Ãªtre renvoyÃ©e telle quelle
let calls = fake([
  fc("get_available_slots", { date }, { thoughtSignature: "SIG123" }),
  fc("book_appointment", { name: "Marie", service_id: "consultation", date, time: "10:00" }),
  txt("C'est rÃ©servÃ© !"),
]);
const r = await handleMessage({ phone: "50911111111", text: "Bonjour, un rdv svp" });
assert.equal(r.reply, "C'est rÃ©servÃ© !", "les parties Â« thought Â» sont exclues de la rÃ©ponse");
assert.equal(r.events[0].type, "booking");
assert.equal(listUpcoming("50911111111").length, 1);
assert.equal(calls[1].contents.at(-2).parts[0].thoughtSignature, "SIG123", "signature renvoyÃ©e Ã  Gemini");
const fr = calls[1].contents.at(-1).parts[0].functionResponse;
assert.equal(fr.name, "get_available_slots");
assert.ok(fr.response.slots.includes("10:00"), "Gemini reÃ§oit les vrais crÃ©neaux");

// 2) dÃ©clarations d'outils compatibles Gemini
const decl = calls[0].tools[0].functionDeclarations;
assert.equal(decl.length, 12);
assert.equal(decl.find((x) => x.name === "list_my_appointments").parameters, undefined, "pas de schÃ©ma vide");
assert.ok(!JSON.stringify(decl).includes('"enum"'), "pas d'enum");
assert.match(calls[0].systemInstruction.parts[0].text, new RegExp(date));

// 3) passage de relais
calls = fake([fc("handoff_to_human", { reason: "devis" }), txt("L'Ã©quipe vous rÃ©pond.")]);
const h = await handleMessage({ phone: "50922222222", text: "Combien coÃ»te un logo ?" });
assert.equal(h.events[0].type, "handoff");
assert.ok(isMuted("50922222222"));

// 4) rÃ©ponse vide / bloquÃ©e : repli propre
calls = fake([{ candidates: [], promptFeedback: { blockReason: "SAFETY" } }]);
const b = await handleMessage({ phone: "50933333333", text: "..." });
assert.match(b.reply, /souci technique/);

// 5) timeout HTTP : une requête Gemini bloquée échoue sans retry multiplicateur
const realFetch = globalThis.fetch;
let fetchCalls = 0;
globalThis.fetch = (url, opts) => {
  fetchCalls++;
  // le setTimeout garde la boucle d'événements vivante le temps de l'abort
  return new Promise((_, reject) => {
    const guard = setTimeout(() => reject(new Error("abort jamais reçu")), 1000);
    opts.signal.addEventListener("abort", () => { clearTimeout(guard); reject(opts.signal.reason); });
  });
};
try {
  await assert.rejects(geminiHttp({ contents: [] }, "gemini-3.5-flash", 50), "Le timeout doit faire échouer la requête");
} finally {
  globalThis.fetch = realFetch;
}
assert.equal(fetchCalls, 1, "Un timeout n'est pas retenté (pas de multiplication des attentes)");

console.log("OK : tests Gemini passent");

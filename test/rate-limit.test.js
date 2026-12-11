import assert from "node:assert/strict";
import { createRateLimiter } from "../src/rate-limit.js";

let current = 1_000_000;
const rate = createRateLimiter({ max: 2, windowMinutes: 1, maxTracked: 2, sweepEvery: 1, now: () => current });
assert.equal(rate("50900000001"), "ok");
assert.equal(rate("50900000001"), "ok");
assert.equal(rate("50900000001"), "warn");
assert.equal(rate("50900000001"), "drop", "le quota par numéro reste appliqué");
assert.equal(rate("50900000002"), "ok");
assert.equal(rate("50900000003"), "drop", "la capacité mémoire est bornée et échoue en mode fermé");
current += 60_001;
assert.equal(rate("50900000003"), "ok", "les clés expirées sont purgées avant de refuser un nouveau numéro");
assert.equal(rate("50900000003"), "ok");
assert.equal(rate("50900000003"), "warn");
console.log("OK : limiteur anti-abus borné et fenêtre glissante");

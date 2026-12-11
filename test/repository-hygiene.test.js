import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const files = [
  "test/agent.test.js",
  "test/gemini.test.js",
  "docs/test-reports/2026-12-09-whatsapp-live-validation.md",
  ".env.example",
];
for (const file of files) {
  const bytes = readFileSync(file);
  assert.notEqual(bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf, true, `${file}: BOM UTF-8 interdit`);
  const content = bytes.toString("utf8");
  assert.doesNotMatch(content, /(?:Ã[\u0080-\u00ff]|Â[\u0080-\u00ff]|â€)/, `${file}: texte mojibaké`);
}
const report = readFileSync(files[2], "utf8");
assert.doesNotMatch(report, /\brendez-vous\s+#1\b/i, "le rapport ne doit plus exposer un rendez-vous tiers identifiable");
const env = readFileSync(".env.example", "utf8");
assert.match(env, /webhook Kapso/i);
assert.doesNotMatch(env, /webhook meta/i);
const readme = readFileSync("README.md", "utf8");
assert.match(readme, /GROQ_API_KEY/);
assert.match(readme, /LLM_PROVIDER=groq/);
const workflow = readFileSync(".github/workflows/test.yml", "utf8");
assert.match(workflow, /actions\\/checkout@[a-f0-9]{40}/);
assert.match(workflow, /actions\\/setup-node@[a-f0-9]{40}/);
console.log("OK : hygiène documentaire, encodage et anonymisation");

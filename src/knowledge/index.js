import impactDigital9 from "./domains/impact-digital-9.js";
import focusPhotographie from "./domains/focus-photographie.js";
import focusTopup from "./domains/focus-topup.js";

export const DOMAINS = Object.freeze({
  "impact-digital-9": impactDigital9,
  "focus-photographie": focusPhotographie,
  "focus-topup": focusTopup,
});

const VALID_KINDS = new Set(["package", "service", "tarif", "condition", "faq"]);
const VALID_STATUSES = new Set(["draft", "validated", "needs_review"]);
const ids = new Set();

for (const [domain, entries] of Object.entries(DOMAINS)) {
  if (!Array.isArray(entries)) throw new Error(`Catalogue invalide : ${domain}`);
  for (const entry of entries) {
    if (!entry || typeof entry.id !== "string" || ids.has(entry.id)) throw new Error(`ID de connaissance absent ou dupliqué : ${entry?.id}`);
    ids.add(entry.id);
    if (entry.domain !== domain) throw new Error(`Domaine incohérent pour ${entry.id}`);
    if (!VALID_KINDS.has(entry.kind) || !VALID_STATUSES.has(entry.status)) throw new Error(`Type ou statut invalide pour ${entry.id}`);
    if (typeof entry.title !== "string" || typeof entry.content !== "string" || !Array.isArray(entry.keywords) || !Array.isArray(entry.intents)) {
      throw new Error(`Schéma incomplet pour ${entry.id}`);
    }
    if (typeof entry.requires_human !== "boolean") throw new Error(`requires_human invalide pour ${entry.id}`);
  }
}

export function listKnowledge({ includeUnvalidated = false } = {}) {
  return Object.values(DOMAINS).flat().filter((entry) => includeUnvalidated || entry.status === "validated");
}

export function getKnowledgeById(id) {
  return listKnowledge({ includeUnvalidated: true }).find((entry) => entry.id === id) ?? null;
}

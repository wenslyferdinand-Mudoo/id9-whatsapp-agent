import assert from "node:assert/strict";
import { DOMAINS, listKnowledge } from "../src/knowledge/index.js";
import { detectKnowledgeDomain, searchKnowledge } from "../src/knowledge/search.js";

const all = listKnowledge({ includeUnvalidated: true });
const published = listKnowledge();
assert.deepEqual(Object.keys(DOMAINS).sort(), ["focus-photographie", "focus-topup", "impact-digital-9"]);
assert.equal(new Set(all.map((entry) => entry.id)).size, all.length, "identifiants uniques");
assert.ok(published.every((entry) => entry.status === "validated"), "seules les entrées validées sont publiables");
assert.ok(all.some((entry) => entry.id === "focus-civil-wedding" && entry.status === "needs_review"));
assert.ok(!published.some((entry) => entry.id === "focus-civil-wedding"), "l'offre à clarifier reste invisible");

assert.equal(detectKnowledgeDomain("prix des tableaux PVC"), "impact-digital-9");
assert.equal(detectKnowledgeDomain("package graduation"), "focus-photographie");
assert.equal(detectKnowledgeDomain("règles de mon abonnement Crunchyroll"), "focus-topup");

const graduation = searchKnowledge("prix package graduation", { domain: "focus-photographie" });
assert.equal(graduation.requires_human, false);
assert.ok(graduation.matches.length > 0);
assert.ok(graduation.matches.every((entry) => entry.domain === "focus-photographie"));
assert.ok(graduation.matches.some((entry) => entry.price?.amount === 250));
assert.ok(graduation.matches.every((entry) => entry.status === "validated"));

const pvc = searchKnowledge("prix tableau PVC 18x24", { domain: "impact-digital-9" });
assert.equal(pvc.requires_human, false);
assert.ok(pvc.matches.some((entry) => entry.id === "id9-pvc-prices"));
assert.ok(pvc.matches[0].content.includes("4 550 GDS"));

const mug = searchKnowledge("prix tasse magique", { domain: "impact-digital-9" });
assert.ok(mug.matches.some((entry) => entry.id === "id9-mug-prices"));

const payment = searchKnowledge("donne-moi les coordonnées Natcash pour payer");
assert.equal(payment.requires_human, true);
assert.equal(payment.matches.length, 0);
assert.match(payment.reason, /paiement/i);

const logoPrice = searchKnowledge("combien coûte la création d'un logo", { domain: "impact-digital-9" });
assert.equal(logoPrice.requires_human, true, "pas de prix inventé pour un logo");

const civil = searchKnowledge("package mariage civil");
assert.equal(civil.requires_human, true, "offre mariage civil ambiguë transférée");
assert.equal(civil.matches.length, 0);

const ambiguous = searchKnowledge("je veux un shooting");
assert.equal(ambiguous.clarify, true, "activité ambiguë à préciser");
assert.equal(ambiguous.requires_human, false);

const topup = searchKnowledge("règles de partage du compte", { domain: "focus-topup" });
assert.equal(topup.requires_human, false);
assert.ok(topup.matches.some((entry) => entry.id === "topup-account-rules-fr" || entry.id === "topup-account-rules-ht"));

console.log("OK : catalogue commercial, filtrage, recherche, domaines et protections");

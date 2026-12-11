process.env.DB_PATH = ":memory:";
process.env.ANTHROPIC_API_KEY = "test";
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
const allMugPrices = searchKnowledge("prix des tasses", { domain: "impact-digital-9" });
assert.ok(allMugPrices.matches.some((entry) => entry.id === "id9-mug-prices"));
assert.equal((allMugPrices.matches.find((entry) => entry.id === "id9-mug-prices").content.match(/GDS/g) ?? []).length, 5, "les cinq modèles de tasses doivent être présents");

const payment = searchKnowledge("donne-moi les coordonnées Natcash pour payer");
assert.equal(payment.requires_human, true);
assert.equal(payment.matches.length, 0);
assert.match(payment.reason, /paiement/i);
const paymentHt = searchKnowledge("mwen bezwen peye, voye prèv peman ak kont labank la");
assert.equal(paymentHt.requires_human, true, "les demandes de paiement en créole sont transférées");
assert.equal(paymentHt.matches.length, 0);
for (const request of ["mwen bezwen fè depo a", "je veux payer un acompte", "prépare-moi une proforma", "je veux un devis"]) {
  const result = searchKnowledge(request);
  assert.equal(result.requires_human, true, `la demande « ${request} » doit être transférée`);
  assert.equal(result.matches.length, 0);
}

const logoPrice = searchKnowledge("combien coûte la création d'un logo", { domain: "impact-digital-9" });
assert.equal(logoPrice.requires_human, true, "pas de prix inventé pour un logo");

const civil = searchKnowledge("package mariage civil");
assert.equal(civil.requires_human, true, "offre mariage civil ambiguë transférée");
assert.equal(civil.matches.length, 0);

const ambiguous = searchKnowledge("je veux un shooting");
assert.equal(ambiguous.clarify, true, "activité ambiguë à préciser");
assert.equal(ambiguous.requires_human, false);

const silverAmbiguous = searchKnowledge("prix du package Silver");
assert.equal(silverAmbiguous.clarify, true, "Silver doit être distingué entre Graduation et Mariage");

const topup = searchKnowledge("règles de partage du compte", { domain: "focus-topup" });
assert.equal(topup.requires_human, false);
assert.ok(topup.matches.some((entry) => entry.id === "topup-account-rules-fr" || entry.id === "topup-account-rules-ht"));

// Intégration réelle de l'outil dans la boucle Claude, avec fournisseur simulé.
const { handleMessage, _setClient } = await import("../src/agent.js");
const { isMuted } = await import("../src/db.js");
const tu = (id, name, input) => ({ stop_reason: "tool_use", content: [{ type: "tool_use", id, name, input }] });
const txt = (text) => ({ stop_reason: "end_turn", content: [{ type: "text", text }] });
const fake = (script) => {
  const calls = [];
  return { calls, messages: { create: async (request) => (calls.push(JSON.parse(JSON.stringify(request))), script.shift()) } };
};

let f = fake([
  tu("knowledge-1", "search_knowledge", { query: "prix tableau PVC 18x24", domain: "impact-digital-9" }),
  txt("Le tableau PVC 18x24 coûte 4 550 GDS.")
]);
_setClient(f);
const commercial = await handleMessage({ phone: "50911110001", text: "Combien coûte le tableau PVC 18x24 ?" });
assert.equal(commercial.reply, "Le tableau PVC 18x24 coûte 4 550 GDS.");
assert.equal(commercial.events.length, 0);
assert.ok(f.calls[0].tools.some((tool) => tool.name === "search_knowledge"));
const toolResult = JSON.parse(f.calls[1].messages.at(-1).content[0].content);
assert.ok(toolResult.matches.some((entry) => entry.id === "id9-pvc-prices"));

f = fake([
  tu("knowledge-2", "search_knowledge", { query: "coordonnées Natcash pour payer" }),
  txt("Je transmets votre demande à l'équipe pour les instructions de paiement.")
]);
_setClient(f);
const paymentHandoff = await handleMessage({ phone: "50911110002", text: "Envoie-moi le numéro Natcash." });
assert.equal(paymentHandoff.events[0]?.type, "handoff");
assert.ok(isMuted("50911110002"), "une demande de paiement active le relais humain");

console.log("OK : catalogue commercial, filtrage, recherche, domaines, intégration agent et protections");

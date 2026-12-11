import { listKnowledge } from "./index.js";

const DOMAIN_TERMS = {
  "impact-digital-9": ["id9", "impact digital", "design", "logo", "flyer", "badge", "tableau", "tasse", "packaging", "web", "site internet", "impression", "commande", "photo", "shooting"],
  "focus-photographie": ["focus photographie", "photographie", "photo", "photoshoot", "shooting", "graduation", "gradué", "mariage", "mariage civil", "tan"],
  "focus-topup": ["focus topup", "topup", "streaming", "crunchyroll", "netflix", "disney", "prime video", "abonnement"],
};
const PAYMENT_TERMS = ["paiement", "payer", "payé", "paie", "pay", "paypal", "moncash", "natcash", "western union", "capital bank", "compte bancaire", "rib", "preuve de paiement", "coordonnées bancaires", "transaction", "peye", "peman", "prèv peman", "kont labank", "kont bank", "acompte", "depot", "depo", "proforma", "devis", "deposit"];
const INTENT_TERMS = {
  tarif: ["prix", "tarif", "combien", "coût", "cout", "usd", "gds", "htg"],
  package: ["package", "pack", "forfait", "offre"],
  services: ["service", "services", "proposez", "faites"],
  commande: ["commander", "commande", "besoin", "proforma", "devis"],
  logo: ["logo", "identité visuelle", "branding"],
  graduation: ["graduation", "gradué", "graduée"],
  mariage: ["mariage", "wedding", "civil"],
  reglement: ["règle", "règlement", "condition", "conditions", "partager", "compte"],
  streaming: ["streaming", "abonnement", "crunchyroll", "netflix"],
};

const normalize = (value) => String(value ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
const STOP_WORDS = new Set(["a", "au", "aux", "avec", "ce", "ces", "dans", "de", "des", "du", "elle", "en", "et", "eux", "il", "je", "la", "le", "les", "leur", "lui", "ma", "mais", "me", "mes", "mon", "ne", "nos", "notre", "on", "ou", "par", "pas", "pour", "qu", "que", "qui", "sa", "se", "ses", "son", "sur", "ta", "te", "tes", "toi", "ton", "tu", "un", "une", "vos", "votre", "vous", "y"]);
const words = (value) => (normalize(value).match(/[a-z0-9]+/g) ?? []).filter((word) => !STOP_WORDS.has(word));
const containsPhrase = (text, phrases) => phrases.some((phrase) => normalize(text).includes(normalize(phrase)));
const containsPaymentIntent = (text) => PAYMENT_TERMS.some((term) => term.includes(" ") ? normalize(text).includes(normalize(term)) : words(text).includes(normalize(term)));

// Index de mots précalculé par entrée de catalogue : le scoring ne retokenise
// plus titre/mots-clés/contenu à chaque requête. WeakMap indexée sur l'objet
// entrée : une entrée ajoutée dynamiquement obtient son index à la volée et un
// catalogue rechargé (nouveaux objets) est naturellement re-indexé.
const entryWordCache = new WeakMap();
const wordsOf = (entry) => {
  let cached = entryWordCache.get(entry);
  if (!cached) {
    cached = {
      title: new Set(words(entry.title)),
      keywords: new Set(entry.keywords.flatMap(words)),
      content: new Set(words(entry.content)),
    };
    entryWordCache.set(entry, cached);
  }
  return cached;
};

export function detectKnowledgeDomain(query) {
  const text = normalize(query);
  const scores = Object.entries(DOMAIN_TERMS).map(([domain, terms]) => ({
    domain,
    score: terms.reduce((sum, term) => sum + (text.includes(normalize(term)) ? (term.includes(" ") ? 3 : 1) : 0), 0),
  })).sort((a, b) => b.score - a.score);
  if (!scores[0]?.score) return null;
  if (scores[1]?.score === scores[0].score) return null;
  return scores[0].domain;
}

export function searchKnowledge(query, { domain = null, limit = 5, unclearCount = 0 } = {}) {
  const raw = String(query ?? "").trim();
  const unclear = (reason) => ({
    matches: [], domain: domain ?? null, unclear: true,
    unclearCount: unclearCount + 1, propose_human: unclearCount + 1 >= 2,
    requires_human: false, reason,
  });
  if (!raw) return unclear("La demande doit être précisée : demander au client de reformuler.");

  // Les données de paiement ne sont jamais exposées par le catalogue, même si le modèle les réclame.
  if (containsPhrase(raw, ["mariage civil"])) {
    return { matches: [], domain: "focus-photographie", requires_human: true, severity: "hard", reason: "Le package Mariage civil contient une formulation de livraison à clarifier par l'équipe." };
  }
  if (containsPaymentIntent(raw)) {
    return { matches: [], domain: domain ?? detectKnowledgeDomain(raw), requires_human: true, severity: "hard", reason: "Demande de paiement : un membre de l'équipe doit communiquer les instructions et vérifier la transaction." };
  }

  const detectedDomain = domain ?? detectKnowledgeDomain(raw);
  if ((!detectedDomain || detectedDomain === "focus-photographie") && containsPhrase(raw, ["silver", "gold"]) && !containsPhrase(raw, ["graduation", "gradué", "mariage", "wedding"])) {
    return { matches: [], domain: detectedDomain, clarify: true, requires_human: false, reason: "Le package Silver ou Gold existe en Graduation et en Mariage. Demander quel événement concerne la demande." };
  }
  const queryWords = new Set(words(raw));
  const inferredIntents = Object.entries(INTENT_TERMS)
    .filter(([, terms]) => containsPhrase(raw, terms))
    .map(([intent]) => intent);

  const scored = listKnowledge().filter((entry) => !detectedDomain || entry.domain === detectedDomain).map((entry) => {
    const { title: titleWords, keywords: keywordWords, content: contentWords } = wordsOf(entry);
    let score = 0;
    for (const word of queryWords) {
      if (keywordWords.has(word)) score += 4;
      if (titleWords.has(word)) score += 3;
      if (contentWords.has(word)) score += 1;
    }
    if (entry.intents.some((intent) => intent !== "tarif" && inferredIntents.includes(intent))) score += 5;
    if (detectedDomain && entry.domain === detectedDomain) score += 2;
    return { entry, score };
  }).filter((item) => item.score >= 4).sort((a, b) => b.score - a.score);

  if (!detectedDomain && new Set(scored.slice(0, 3).map(({ entry }) => entry.domain)).size > 1) {
    return { matches: [], domain: null, clarify: true, domains: [...new Set(scored.slice(0, 3).map(({ entry }) => entry.domain))], requires_human: false, reason: "Plusieurs activités sont possibles. Demander au client s'il parle d'Impact Digital 9, de Focus Photographie ou de Focus Topup." };
  }

  const matches = scored.slice(0, Math.max(1, Math.min(Number(limit) || 4, 5))).map(({ entry, score }) => ({
    id: entry.id,
    domain: entry.domain,
    kind: entry.kind,
    title: entry.title,
    content: entry.content,
    price: entry.price,
    conditions: entry.conditions,
    requires_human: entry.requires_human,
    status: entry.status,
    score,
  }));

  if (inferredIntents.includes("tarif") && matches.length && !matches.some((match) => (match.price && match.price.amount != null) || /[0-9][0-9 .]*\s*(?:USD|GDS|HTG|\$)/i.test(match.content))) {
    // Tarif absent : information non critique -> notification douce, JAMAIS de mute.
    return { matches: [], domain: detectedDomain, requires_human: true, severity: "soft", reason: "Aucun tarif validé n'est enregistré pour cette prestation : le tarif doit être confirmé par l'équipe. Proposer une demande de devis personnalisé, sans promettre de délai de réponse." };
  }
  if (matches.some((match) => match.requires_human)) {
    return { matches: [], domain: detectedDomain, requires_human: true, severity: "hard", reason: "Cette demande nécessite une validation de l'équipe." };
  }
  if (!matches.length) {
    return unclear("Aucune information commerciale validée ne correspond à la demande : demander au client de préciser ou de reformuler.");
  }
  return { matches, domain: detectedDomain, requires_human: false, reason: null };
}

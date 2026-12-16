import db, { loadHistory } from "../db.js";
import { FORMS, SERVICE_FORMS, SENSITIVE_KEY, SENSITIVE_VALUE, formForService, knownFieldKeys } from "./forms.js";

// Statuts : collecting → completed → submitted → quote_in_progress → quote_sent
//          collecting|completed → cancelled (abandon explicite client)
const TRANSITIONS = {
  agent: {
    collecting: ["completed", "cancelled"],
    completed: ["submitted", "cancelled"],
    submitted: [],
  },
  equipe: {
    submitted: ["quote_in_progress"],
    quote_in_progress: ["quote_sent"],
    quote_sent: [],
  },
};

const now = () => new Date().toISOString();

const get = (phone) =>
  db.prepare("select * from quote_requests where phone=? and status in ('collecting','completed') order by id desc limit 1").get(phone);

const row = (r) => r && { ...r, fields: JSON.parse(r.fields || "{}") };

const isComplete = (r) => {
  const fields = typeof r.fields === "string" ? JSON.parse(r.fields || "{}") : r.fields;
  return !!(fields.nom && r.email);
};

const setStatus = (id, status, at = now()) =>
  db.prepare("update quote_requests set status=?, updated_at=? where id=?").run(status, at, id);

// Vérifie que le dernier message entrant du client est une confirmation explicite.
// History est écrite par le serveur (jamais par le modèle) : non falsifiable par le LLM.
const AFFIRMATIVE = /^(oui|ok|d'accord|daccord|correct|exact|exactement|yes|yep|confirmé|confirme|konfime|dako|sipo|wi|absolutely|that's right)\b/i;
// Une confirmation assortie d'une réserve ou d'une condition n'est pas une approbation.
// « à » étant non-ASCII, \b ne peut pas le précéder : la locution est testée sans borne initiale.
const RESERVE = /\b(?:mais|cependant|toutefois|sauf|however|although|sauf erreur|pas sûr|pas sur|peut[- ]?être)\b|à condition\b|\ba condition\b/i;
// Repli historique : le texte courant est normalement fourni par le contexte agent
// (userText), qui n'est pas encore persisté dans history au moment de l'appel outil.
const lastUserMessage = (phone) =>
  loadHistory(phone).filter((m) => m.role === "user").at(-1)?.content ?? "";

/** Ouvre ou reprend le parcours de devis. Ne crée jamais de second brouillon actif. */
export function startQuote({ phone, serviceId }) {
  const form = formForService(serviceId);
  if (!form) {
    return {
      error: `Pas de parcours de devis en ligne pour « ${serviceId} » : cette demande sera prise en charge par un membre de l'équipe.`,
      action: "handoff",
    };
  }
  const existing = get(phone);
  if (existing) {
    if (existing.service === form.service) {
      return { ok: true, resumed: true, quote: publicQuote(row(existing)), next_fields: missingFields(row(existing), form) };
    }
    return {
      error: "Une demande est déjà en cours pour ce client.",
      active: { id: existing.id, service: existing.service, status: existing.status },
      options: ["continuer", "abandonner"],
    };
  }
  const r = db
    .prepare("insert into quote_requests(phone,service,status,fields) values(?,?,?,?)")
    .run(phone, form.service, "collecting", "{}");
  return { ok: true, quote: publicQuote(row(get(phone))), next_fields: missingFields({ fields: {} }, form) };
}

// Champs de devis = réponses textuelles : seuls les scalaires simples sont admis.
// Objets, tableaux, null et NaN/Infinity sont rejetés ; les scalaires non textuels
// sont convertis explicitement en chaîne avant les contrôles sensibles.
const sanitizeValue = (v) => {
  let t;
  if (typeof v === "string") t = v.trim();
  else if (typeof v === "boolean") t = String(v);
  else if (typeof v === "number" && Number.isFinite(v)) t = String(v);
  else return { rejected: true };
  if (SENSITIVE_VALUE.test(t)) return { rejected: true };
  return t.slice(0, 500);
};

/** Fusion partielle de réponses. Accepte nom + email en plus des champs du formulaire. */
export function updateQuote({ phone, fields }) {
  const q = get(phone);
  if (!q) return { error: "Aucune demande en cours pour ce client." };
  if (!["collecting", "completed"].includes(q.status)) return { error: "Cette demande est déjà transmise." };
  if (!fields || typeof fields !== "object" || Array.isArray(fields)) return { error: "fields doit être un objet." };

  const form = FORMS[q.service];
  const allowed = new Set([...knownFieldKeys(q.service), "nom", "email"]);
  const current = JSON.parse(q.fields || "{}");
  const fieldsBefore = JSON.stringify(current); // current est muté en place pour « nom »
  const patch = {};
  let email = q.email;
  const rejected = [];

  for (const [k, v] of Object.entries(fields)) {
    if (!allowed.has(k)) { rejected.push(k); continue; }
    if (SENSITIVE_KEY.test(k)) { rejected.push(k); continue; }
    const clean = sanitizeValue(v);
    if (clean && typeof clean === "object" && clean.rejected) { rejected.push(k); continue; }
    if (k === "email") {
      const e = String(clean ?? "").trim();
      if (e && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e)) { rejected.push(k); continue; }
      email = e || null;
    } else if (k === "nom") {
      if (clean) current.nom = clean;
    } else if (clean !== "") {
      // Une valeur vide après sanitization ne porte aucune information : ignorée,
      // elle ne doit ni créer de champ ni invalider une confirmation.
      patch[k] = clean;
    }
  }
  const merged = { ...current, ...patch };

  // Patch sans effet réel (rien d'accepté ou valeurs identiques) : aucune écriture,
  // fields_version et confirmed_version sont préservés.
  if (email === q.email && JSON.stringify(merged) === fieldsBefore) {
    return { ok: true, unchanged: true, status: q.status, fields_version: q.fields_version, rejected, quote: publicQuote(get(phone)) };
  }

  const version = q.fields_version + 1;
  const complete = isComplete({ fields: merged, email });
  const status = complete ? "completed" : "collecting";
  // Toute correction invalide la confirmation précédente.
  db.prepare(
    "update quote_requests set fields=?, email=?, fields_version=?, confirmed_version=null, confirmed_at=null, status=?, updated_at=? where id=?"
  ).run(JSON.stringify(merged), email, version, status, now(), q.id);
  return { ok: true, status, fields_version: version, rejected, quote: publicQuote(get(phone)) };
}

/** Enregistre la confirmation explicite du récapitulatif, liée à la version courante. */
export function confirmQuote({ phone, userText }) {
  const q = get(phone);
  if (!q) return { error: "Aucune demande en cours pour ce client." };
  if (q.status !== "completed") return { error: "Le formulaire est incomplet : nom et e-mail requis." };
  const msg = typeof userText === "string" && userText.trim() ? userText.trim() : lastUserMessage(phone);
  if (!AFFIRMATIVE.test(msg) || RESERVE.test(msg)) {
    return { error: "Le client n'a pas explicitement confirmé. Résume le dossier et attends un oui clair." };
  }
  db.prepare("update quote_requests set confirmed_version=fields_version, confirmed_at=?, updated_at=? where id=?")
    .run(now(), now(), q.id);
  return { ok: true, confirmed_version: q.fields_version };
}

/** Soumission définitive : exige completed + confirmed_version === fields_version. Idempotent. */
export function submitQuote({ phone }) {
  const q = get(phone);
  if (!q) {
    // Aucun brouillon actif : un submit rejoué sur une demande déjà transmise est idempotent,
    // y compris après les transitions équipe (quote_in_progress, quote_sent).
    // 'cancelled' et les brouillons jamais soumis restent exclus volontairement.
    // On ne consulte que la dernière demande du client : une demande plus ancienne
    // déjà transmise ne doit pas masquer une demande plus récente annulée.
    const last = db
      .prepare("select * from quote_requests where phone=? order by id desc limit 1")
      .get(phone);
    if (last && ["submitted", "quote_in_progress", "quote_sent"].includes(last.status)) {
      return { ok: true, already: true, quote: publicQuote({ ...last, fields: JSON.parse(last.fields || "{}") }) };
    }
    return { error: "Aucune demande en cours pour ce client." };
  }
  if (q.status !== "completed") return { error: "Formulaire incomplet : il manque des informations requises." };
  if (q.confirmed_version == null || q.confirmed_version !== q.fields_version) {
    return { error: "Confirmation à refaire : des réponses ont changé depuis le récapitulatif. Revalide avec le client." };
  }
  const at = now();
  db.prepare("update quote_requests set status='submitted', submitted_at=?, updated_at=? where id=?").run(at, at, q.id);
  const done = db.prepare("select * from quote_requests where id=?").get(q.id);
  return { ok: true, quote: publicQuote(done), summary: quoteSummary(done) };
}

export function cancelQuote({ phone }) {
  const q = get(phone);
  if (!q) return { error: "Aucune demande en cours pour ce client." };
  setStatus(q.id, "cancelled");
  return { ok: true, cancelled: q.id };
}

export function getQuote({ phone }) {
  const q = get(phone);
  return q ? { ok: true, quote: publicQuote(row(q)), missing: missingFields(row(q), FORMS[q.service]) } : { ok: true, quote: null };
}

const missingFields = (q, form) => {
  if (!form) return [];
  const filled = typeof q.fields === "string" ? JSON.parse(q.fields || "{}") : q.fields ?? {};
  const missing = form.fields.filter((x) => x.required && !filled[x.key]).map((x) => x.key);
  if (!filled.nom) missing.unshift("nom");
  if (!q.email) missing.push("email");
  return missing;
};

const publicQuote = (q) => q && {
  id: q.id, service: q.service, status: q.status,
  fields: typeof q.fields === "string" ? JSON.parse(q.fields || "{}") : (q.fields ?? {}),
  email: q.email ?? null,
  fields_version: q.fields_version, confirmed_version: q.confirmed_version,
  created_at: q.created_at, submitted_at: q.submitted_at ?? null,
};

export const quoteSummary = (q) => {
  const fields = typeof q.fields === "string" ? JSON.parse(q.fields || "{}") : (q.fields ?? {});
  const form = FORMS[q.service];
  return [
    `Demande de devis #${q.id} — ${form?.label ?? q.service}`,
    `Client : ${fields.nom ?? "?"} — +${q.phone}`,
    `Détails : consulter la demande #${q.id} avec node scripts/quotes.js show ${q.id}.`,
  ].join("\n");
};

// ---- côté équipe (CLI scripts/quotes.js) ----
export function listQuotes({ status = null } = {}) {
  const sql = status ? "select * from quote_requests where status=? order by id desc" : "select * from quote_requests order by id desc";
  return (status ? db.prepare(sql).all(status) : db.prepare(sql).all()).map((r) => ({ ...r, fields: JSON.parse(r.fields || "{}") }));
}
export function getQuoteById(id) {
  const r = db.prepare("select * from quote_requests where id=?").get(id);
  return r ? { ...r, fields: JSON.parse(r.fields || "{}") } : null;
}
export function setQuoteStatus(id, status, actor = "equipe") {
  const q = getQuoteById(id);
  if (!q) return { error: "Demande introuvable." };
  const allowed = TRANSITIONS[actor]?.[q.status] ?? [];
  if (!allowed.includes(status)) return { error: `Transition interdite : ${q.status} → ${status} (${actor}).` };
  setStatus(id, status);
  return { ok: true, id, status };
}

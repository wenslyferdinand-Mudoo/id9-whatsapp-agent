#!/usr/bin/env node
// Consultation et suivi des demandes de devis — côté équipe.
// Usage : node scripts/quotes.js <commande> [args]
//   list [--status <s>]   liste les demandes (filtre optionnel)
//   show <id>             détail complet d'une demande
//   set-status <id> <s>   transition autorisée : submitted→quote_in_progress→quote_sent
import { listQuotes, getQuoteById, setQuoteStatus } from "../src/quotes/index.js";

const [, , cmd, ...args] = process.argv;
const flag = (name) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : null;
};

const fmt = (q) => {
  const fields = typeof q.fields === "string" ? JSON.parse(q.fields || "{}") : q.fields;
  return {
    id: q.id, service: q.service, status: q.status,
    client: `${fields.nom ?? "?"} <${q.email ?? "?"}> (+${q.phone})`,
    submitted_at: q.submitted_at ?? "-",
    answers: Object.keys(fields).length,
  };
};

if (cmd === "list") {
  const rows = listQuotes({ status: flag("--status") }).map(fmt);
  if (!rows.length) console.log("Aucune demande.");
  for (const r of rows) console.log(`#${r.id} [${r.status}] ${r.service} — ${r.client} — ${r.submitted_at} (${r.answers} réponses)`);
} else if (cmd === "show") {
  const q = getQuoteById(Number(args[0]));
  if (!q) {
    console.error("Demande introuvable.");
    process.exitCode = 1;
  } else {
    const fields = typeof q.fields === "string" ? JSON.parse(q.fields || "{}") : q.fields;
    console.log(`#${q.id} — ${q.service} — ${q.status}`);
    console.log(`Client : ${fields.nom ?? "?"} — ${q.phone} — ${q.email ?? "(email manquant)"}`);
    console.log(`Créée : ${q.created_at} — Soumise : ${q.submitted_at ?? "-"}`);
    for (const [k, v] of Object.entries(fields)) console.log(`  ${k} : ${v}`);
  }
} else if (cmd === "set-status") {
  const r = setQuoteStatus(Number(args[0]), args[1], "equipe");
  if (r.error) {
    console.error(r.error);
    process.exitCode = 1;
  } else {
    console.log(`Demande #${r.id} → ${r.status}`);
  }
} else {
  console.log("Usage : node scripts/quotes.js list [--status s] | show <id> | set-status <id> <status>");
  if (cmd) process.exitCode = 1;
}

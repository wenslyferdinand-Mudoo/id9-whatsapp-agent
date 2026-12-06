import express from "express";
import crypto from "node:crypto";
import { handleMessage } from "./agent.js";
import { seen, isMuted, unmute, getSetting, setSetting } from "./db.js";
import { startReminders } from "./reminders.js";
import { config as C } from "./config.js";
import { pathToFileURL } from "node:url";

const { KAPSO_API_KEY, PHONE_NUMBER_ID, WEBHOOK_SECRET, OWNER_PHONE, PORT = 3000 } = process.env;
for (const [k, v] of Object.entries({ KAPSO_API_KEY, WEBHOOK_SECRET })) {
  if (!v) {
    console.error(`Variable manquante : ${k} (voir .env.example)`);
    process.exit(1);
  }
}

if (!process.env.GEMINI_API_KEY && !process.env.ANTHROPIC_API_KEY) {
  console.error("Il faut GEMINI_API_KEY (palier gratuit) ou ANTHROPIC_API_KEY (voir .env.example)");
  process.exit(1);
}

// phone_number_id : .env > mémorisé > détecté chez Kapso > appris au premier message reçu
let phoneId = PHONE_NUMBER_ID || getSetting("phone_number_id") || null;
const learnPhoneId = (id) => {
  if (id && id !== phoneId) {
    phoneId = id;
    setSetting("phone_number_id", id);
    console.log("phone_number_id détecté :", id);
  }
};
async function detectPhoneId() {
  if (phoneId) return;
  try {
    const r = await fetch("https://api.kapso.ai/platform/v1/whatsapp/phone_numbers", { headers: { "X-API-Key": KAPSO_API_KEY } });
    if (!r.ok) return console.warn("Détection du phone_number_id impossible :", r.status);
    const body = await r.json();
    const list = Array.isArray(body) ? body : body.data ?? [];
    const mine = list.filter((n) => JSON.stringify(n).replace(/\D/g, "").includes(C.displayNumber));
    const pick = mine.length === 1 ? mine[0] : list.length === 1 ? list[0] : null;
    if (pick?.phone_number_id) learnPhoneId(pick.phone_number_id);
    else console.warn("Plusieurs numéros chez Kapso, je l'apprendrai au premier message reçu :", list.map((n) => `${n.name ?? "?"}=${n.phone_number_id}`).join(", "));
  } catch (e) {
    console.warn("Détection du phone_number_id impossible :", e.message);
  }
}

// Envoi via le proxy Meta de Kapso (le numéro est géré par Kapso). Retourne true si accepté.
async function graph(body) {
  if (!phoneId) {
    console.error("phone_number_id encore inconnu : envoi impossible");
    return false;
  }
  try {
    const r = await fetch(`https://api.kapso.ai/meta/whatsapp/v24.0/${phoneId}/messages`, {
      method: "POST",
      headers: { "X-API-Key": KAPSO_API_KEY, "Content-Type": "application/json" },
      body: JSON.stringify({ messaging_product: "whatsapp", ...body }),
    });
    if (!r.ok) console.error("Kapso API", r.status, (await r.text()).slice(0, 300));
    return r.ok;
  } catch (e) {
    console.error("Kapso API injoignable :", e.message);
    return false;
  }
}
const sendText = (to, body) => graph({ to, type: "text", text: { body } });
const markRead = (id) => graph({ status: "read", message_id: id });

// Alerte propriétaire. Hors fenêtre de 24 h, WhatsApp exige un template :
// ce message n'arrive que si OWNER_PHONE a écrit au numéro récemment.
async function notifyOwner(phone, events) {
  if (!OWNER_PHONE) return;
  for (const e of events) {
    const line =
      e.type === "booking" ? `Nouveau RDV #${e.id} : ${e.name} (+${phone}) — ${e.service}, ${e.jour} à ${e.heure}`
      : e.type === "cancel" ? `RDV #${e.id} annulé par +${phone}`
      : e.type === "error" ? `Erreur agent pour +${phone} : ${e.message}`
      : `Passage de relais demandé par +${phone} : ${e.reason}`;
    await sendText(OWNER_PHONE, line);
  }
}

// Anti-abus : max N messages par fenêtre et par client
const hits = new Map();
function rate(phone) {
  const { max, windowMinutes } = C.rateLimit;
  const since = Date.now() - windowMinutes * 60e3;
  const list = (hits.get(phone) ?? []).filter((t) => t > since);
  list.push(Date.now());
  hits.set(phone, list);
  return list.length <= max ? "ok" : list.length === max + 1 ? "warn" : "drop";
}

// File d'attente par client : un message à la fois, dans l'ordre
const queues = new Map();
const enqueue = (phone, job) => {
  const next = (queues.get(phone) ?? Promise.resolve()).then(job).catch((e) => console.error(e));
  queues.set(phone, next);
  next.finally(() => queues.get(phone) === next && queues.delete(phone));
};

async function process_(msg) {
  const phone = msg.from;
  if (msg.type === "reaction") return;
  await markRead(msg.id);

  if (isMuted(phone)) {
    // L'équipe a repris la conversation ; "bot" ou "rdv" réactive l'agent.
    if (msg.type === "text" && /^\s*(bot|rdv)\s*$/i.test(msg.text.body)) {
      unmute(phone);
      return sendText(phone, "Je reprends la main 🙂 Que puis-je faire pour vous ?");
    }
    return;
  }
  const r = rate(phone);
  if (r === "drop") return;
  if (r === "warn") return sendText(phone, "Vous m'écrivez très vite 🙂 Patientez quelques minutes ou l'équipe vous répondra.");
  if (msg.type !== "text")
    return sendText(phone, "Merci de m'écrire votre demande en message texte 🙏");

  try {
    const { reply, events } = await handleMessage({ phone, text: msg.text.body });
    await sendText(phone, reply);
    await notifyOwner(phone, events);
  } catch (e) {
    console.error("handleMessage :", e.status ?? "", e.message);
    await sendText(phone, "Désolé, j'ai un souci technique. Un membre de l'équipe vous répondra bientôt 🙏");
    await notifyOwner(phone, [{ type: "error", message: String(e.message).slice(0, 120) }]);
  }
}

// Déduplication : idempotency-key (Kapso) + seen() (DB)
const idempotencyKeys = new Set();
function checkIdempotency(key) {
  if (!key) return false;
  if (idempotencyKeys.has(key)) return true;
  idempotencyKeys.add(key);
  // Nettoyage périodique (limite à 10k clés)
  if (idempotencyKeys.size > 10000) {
    const keys = Array.from(idempotencyKeys);
    idempotencyKeys.clear();
    keys.slice(5000).forEach(k => idempotencyKeys.add(k));
  }
  return false;
}

// Extraction du numéro client au format Kapso v2
function extractPhone(payload) {
  // Priorité : conversation.phone_number (numéro de conversation) > message.from
  return payload.conversation?.phone_number || payload.message?.from;
}

// Conversion d'un payload Kapso v2 vers le format interne attendu par process_()
function kapsoToInternal(payload) {
  const msg = payload.message;
  if (!msg) return null;
  // Ignorer les messages sortants (direction est dans msg.kapso.direction selon doc Kapso)
  if (msg.kapso?.direction === "outbound") return null;
  // Ignorer les réactions
  if (msg.type === "reaction") return null;
  // Ignorer les messages sans contenu textuel
  if (msg.type !== "text" || !msg.text?.body) return null;
  // Extraire le numéro
  const phone = extractPhone(payload);
  if (!phone) {
    console.warn("Message sans numéro (BSUID ?), ignoré :", msg.id);
    return null;
  }
  return {
    id: msg.id,
    from: phone,
    type: msg.type,
    text: { body: msg.text.body },
  };
}

const app = express();
app.use(express.json({ verify: (req, _res, buf) => (req.rawBody = buf) }));

app.get("/health", (_req, res) => res.send("ok"));

app.post("/webhook", (req, res) => {
  // Signature Kapso : HMAC-SHA256 hex du corps brut, header X-Webhook-Signature
  const sig = req.get("X-Webhook-Signature") ?? "";
  const expected = crypto.createHmac("sha256", WEBHOOK_SECRET).update(req.rawBody ?? "").digest("hex");
  if (sig.length !== expected.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected)))
    return res.sendStatus(401);

  // Type d'événement Kapso : traiter uniquement whatsapp.message.received
  const eventType = req.get("X-Webhook-Event");
  if (eventType !== "whatsapp.message.received") {
    res.sendStatus(200);
    return;
  }

  // Déduplication via X-Idempotency-Key
  const idempotencyKey = req.get("X-Idempotency-Key");
  if (checkIdempotency(idempotencyKey)) {
    res.sendStatus(200);
    return;
  }

  res.sendStatus(200); // répondre vite (Kapso attend 200 en moins de 10 s), traiter ensuite

  // Payload Kapso v2 : format individuel ou batch
  const payloads = req.body.batch ? (req.body.data ?? []) : [req.body];

  for (const payload of payloads) {
    // Apprendre phone_number_id à la racine du payload Kapso
    if (payload.phone_number_id) learnPhoneId(payload.phone_number_id);

    const internal = kapsoToInternal(payload);
    if (!internal) continue;

    // Double déduplication via seen() (DB)
    if (seen(internal.id)) continue;

    enqueue(internal.from, () => process_(internal));
  }
});

// Export pour tests (permettre d'injecter des dépendances et tester sans app.listen)
export function createApp(deps = {}) {
  const testApp = express();
  testApp.use(express.json({ verify: (req, _res, buf) => (req.rawBody = buf) }));

  testApp.get("/health", (_req, res) => res.send("ok"));

  testApp.post("/webhook", (req, res) => {
    // Utiliser WEBHOOK_SECRET injecté ou global
    const secret = deps.WEBHOOK_SECRET || WEBHOOK_SECRET;
    const sig = req.get("X-Webhook-Signature") ?? "";
    const expected = crypto.createHmac("sha256", secret).update(req.rawBody ?? "").digest("hex");
    if (sig.length !== expected.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected)))
      return res.sendStatus(401);

    const eventType = req.get("X-Webhook-Event");
    if (eventType !== "whatsapp.message.received") {
      res.sendStatus(200);
      return;
    }

    const idempotencyKey = req.get("X-Idempotency-Key");
    if (checkIdempotency(idempotencyKey)) {
      res.sendStatus(200);
      return;
    }

    res.sendStatus(200);

    const payloads = req.body.batch ? (req.body.data ?? []) : [req.body];

    for (const payload of payloads) {
      if (payload.phone_number_id) learnPhoneId(payload.phone_number_id);

      const internal = kapsoToInternal(payload);
      if (!internal) continue;

      if (seen(internal.id)) continue;

      // Utiliser enqueue injecté ou global
      const enqueueFn = deps.enqueue || enqueue;
      enqueueFn(internal.from, () => process_(internal));
    }
  });

  return testApp;
}

// Export pour tests unitaires
export { kapsoToInternal, extractPhone, checkIdempotency };

// Démarrer uniquement lorsque ce fichier est exécuté directement.
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  process.on("unhandledRejection", (e) => console.error("unhandledRejection", e));
  app.listen(PORT, () => {
    console.log(`Agent ID9 sur le port ${PORT}`);
    detectPhoneId();
    startReminders(graph);
  });
}

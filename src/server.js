import express from "express";
import crypto from "node:crypto";
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";
import { handleMessage } from "./agent.js";
import { seen, isMuted, unmute, getSetting, setSetting, getContactStatus, setContactStatus } from "./db.js";
import { resolveConsent } from "./consent.js";
import { startReminders } from "./reminders.js";
import { notify, retryPendingNotifications, recoverStaleSending } from "./notify.js";
import { expirePastAppointments } from "./booking.js";
import { config as C } from "./config.js";

const { KAPSO_API_KEY, PHONE_NUMBER_ID, WEBHOOK_SECRET, OWNER_PHONE, PORT = 3000 } = process.env;

// Timeout des appels HTTP vers Kapso : sans lui, une API muette bloque la file du client.
const KAPSO_TIMEOUT_MS = 15_000;
let httpFetch = fetch;
export const _setHttpFetch = (f) => (httpFetch = f); // pour les tests
const fetchKapso = (url, options = {}, timeoutMs = KAPSO_TIMEOUT_MS) =>
  httpFetch(url, { ...options, signal: AbortSignal.timeout(timeoutMs) });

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
    const response = await fetchKapso("https://api.kapso.ai/platform/v1/whatsapp/phone_numbers", {
      headers: { "X-API-Key": KAPSO_API_KEY },
    });
    if (!response.ok) return console.warn("Détection du phone_number_id impossible :", response.status);
    const body = await response.json();
    const list = Array.isArray(body) ? body : body.data ?? [];
    const mine = list.filter((item) => JSON.stringify(item).replace(/\D/g, "").includes(C.displayNumber));
    const pick = mine.length === 1 ? mine[0] : list.length === 1 ? list[0] : null;
    if (pick?.phone_number_id) learnPhoneId(pick.phone_number_id);
    else console.warn(
      "Plusieurs numéros chez Kapso, je l'apprendrai au premier message reçu :",
      list.map((item) => `${item.name ?? "?"}=${item.phone_number_id}`).join(", "),
    );
  } catch (error) {
    console.warn("Détection du phone_number_id impossible :", error.message);
  }
}

export async function graph(body, timeoutMs = KAPSO_TIMEOUT_MS) {
  if (!phoneId) {
    console.error("phone_number_id encore inconnu : envoi impossible");
    return false;
  }
  try {
    const response = await fetchKapso(`https://api.kapso.ai/meta/whatsapp/v24.0/${phoneId}/messages`, {
      method: "POST",
      headers: { "X-API-Key": KAPSO_API_KEY, "Content-Type": "application/json" },
      body: JSON.stringify({ messaging_product: "whatsapp", ...body }),
    }, timeoutMs);
    if (!response.ok) console.error("Kapso API", response.status, (await response.text()).slice(0, 300));
    return response.ok;
  } catch (error) {
    console.error("Kapso API injoignable :", error.message);
    return false;
  }
}

const sendText = (to, body) => graph({ to, type: "text", text: { body } });
const markRead = (id) => graph({ status: "read", message_id: id });

async function notifyOwner(phone, events) {
  if (!OWNER_PHONE) return;
  const send = (body) => sendText(OWNER_PHONE, body);
  for (const event of events ?? []) {
    // Notifications commerciales et demandes de devis : file persistante avec retry,
    // déduplication et états pending/sending/sent/failed.
    if (event.type === "notify") {
      await notify(phone, {
        kind: "commercial_notify",
        signature: event.signature,
        body: `À vérifier (sans transfert) : +${phone} — ${event.reason}`,
      }, send);
      continue;
    }
    if (event.type === "quote_submitted") {
      await notify(phone, {
        kind: "quote_submitted",
        signature: event.signature,
        body: `${event.summary}\n\nClient joignable : +${phone} — répondre par e-mail pour le devis.`,
      }, send);
      continue;
    }
    const line =
      event.type === "booking" ? `Nouveau RDV #${event.id} : ${event.name} (+${phone}) — ${event.service}, ${event.jour} à ${event.heure}`
      : event.type === "cancel" ? `RDV #${event.id} annulé par +${phone}`
      : event.type === "error" ? `Erreur agent pour +${phone} : ${event.message}`
      : `Passage de relais demandé par +${phone} : ${event.reason}`;
    await sendText(OWNER_PHONE, line);
  }
}

const hits = new Map();
function rate(phone) {
  const { max, windowMinutes } = C.rateLimit;
  const since = Date.now() - windowMinutes * 60e3;
  const list = (hits.get(phone) ?? []).filter((timestamp) => timestamp > since);
  list.push(Date.now());
  hits.set(phone, list);
  return list.length <= max ? "ok" : list.length === max + 1 ? "warn" : "drop";
}

const queues = new Map();
const enqueue = (phone, job) => {
  const next = (queues.get(phone) ?? Promise.resolve()).then(job).catch((error) => console.error(error));
  queues.set(phone, next);
  next.finally(() => queues.get(phone) === next && queues.delete(phone));
};

async function process_(message) {
  const phone = message.from;
  if (message.type === "reaction") return;

  // Consentement explicite obligatoire : aucun message personnel n'est transmis à l'IA.
  const decision = resolveConsent({
    status: getContactStatus(phone),
    text: message.text?.body ?? "",
  });
  if (decision.statusChanged) setContactStatus(phone, decision.status);

  if (decision.action === "ignore") return;
  await markRead(message.id);

  if (decision.action === "prompt") {
    // ID9 est l'unique commande qui permet de relancer le parcours de consentement.
    // Le silence du relais humain est préservé : seul OUI (activated) y met fin.
    return sendText(phone,
      "Bonjour ! Vous souhaitez discuter avec l'assistant virtuel d'Impact Digital 9 pour découvrir nos services et obtenir de l'aide ? Répondez OUI pour continuer ou NON si vous préférez parler directement à Wensly.");
  }
  if (decision.action === "declined") {
    return sendText(phone,
      "Compris. L'assistant automatique ne vous répondra plus. Vous pouvez continuer à communiquer directement avec Wensly. Pour réactiver l'assistant, envoyez ID9.");
  }
  if (decision.action === "activated") {
    // Consentement explicite confirmé : on sort du silence du relais humain si nécessaire.
    unmute(phone);
    return sendText(phone,
      "Parfait ! Vous êtes en contact avec l'assistant virtuel d'Impact Digital 9. Comment puis-je vous aider ?");
  }

  // Le relais humain reste prioritaire pendant sa période de silence.
  if (isMuted(phone)) return;

  const limit = rate(phone);
  if (limit === "drop") return;
  if (limit === "warn")
    return sendText(phone, "Vous m'écrivez très vite 🙂 Patientez quelques minutes ou l'équipe vous répondra.");
  if (message.type !== "text")
    return sendText(phone, "Merci de m'écrire votre demande en message texte 🙏");

  try {
    const { reply, events } = await handleMessage({ phone, text: message.text.body });
    await sendText(phone, reply);
    await notifyOwner(phone, events);
  } catch (error) {
    console.error("handleMessage :", error.status ?? "", error.message);
    await sendText(phone, "Désolé, j'ai un souci technique. Un membre de l'équipe vous répondra bientôt 🙏");
    await notifyOwner(phone, [{ type: "error", message: String(error.message).slice(0, 120) }]);
  }
}

const defaultIdempotencyKeys = new Set();
export function checkIdempotency(key, store = defaultIdempotencyKeys) {
  if (typeof key !== "string" || !key.trim()) return false;
  if (store.has(key)) return true;
  store.add(key);
  if (store.size > 10000) {
    const retained = Array.from(store).slice(-5000);
    store.clear();
    retained.forEach((item) => store.add(item));
  }
  return false;
}

export function extractPhone(payload) {
  const raw = payload?.conversation?.phone_number || payload?.message?.from || null;
  // Accepte un numéro formaté, mais rejette les identifiants alphanumériques (ex. BSUID).
  if (typeof raw !== "string" || !raw.trim() || !/^\+?[\d\s().-]+$/.test(raw)) return null;
  const digits = raw.replace(/\D/g, "");
  // Un numéro international E.164 contient au maximum 15 chiffres.
  return digits.length >= 8 && digits.length <= 15 ? digits : null;
}

export function kapsoToInternal(payload) {
  const message = payload?.message;
  if (!message || typeof message !== "object") return null;
  if (message.kapso?.direction === "outbound") return null;
  if (message.type !== "text" || typeof message.text?.body !== "string" || !message.text.body.trim()) return null;
  if (typeof message.id !== "string" || !message.id.trim()) return null;

  const phone = extractPhone(payload);
  if (typeof phone !== "string" || !phone.trim()) return null;

  return {
    id: message.id,
    from: phone,
    type: "text",
    text: { body: message.text.body },
  };
}

function isValidSignature(signature, rawBody, secret) {
  if (typeof signature !== "string" || !/^[a-f0-9]{64}$/i.test(signature)) return false;
  const expected = crypto.createHmac("sha256", secret).update(rawBody).digest();
  const received = Buffer.from(signature, "hex");
  return received.length === expected.length && crypto.timingSafeEqual(received, expected);
}

export function createApp(deps = {}) {
  const secret = deps.WEBHOOK_SECRET;
  if (typeof secret !== "string" || !secret)
    throw new Error("createApp exige une dépendance WEBHOOK_SECRET non vide.");

  const seenMessage = deps.seen ?? seen;
  const enqueueMessage = deps.enqueue ?? enqueue;
  const processMessage = deps.processMessage ?? process_;
  const learnPhone = deps.learnPhoneId ?? learnPhoneId;
  const logger = deps.logger ?? console;
  const idempotencyKeys = deps.idempotencyKeys ?? new Set();

  const app = express();
  app.use(express.json({
    verify: (req, _res, buffer) => { req.rawBody = Buffer.from(buffer); },
  }));

  app.get("/health", (_req, res) => res.send("ok"));

  app.post("/webhook", (req, res) => {
    const signature = req.get("X-Webhook-Signature") ?? "";
    if (!isValidSignature(signature, req.rawBody ?? Buffer.alloc(0), secret))
      return res.sendStatus(401);

    if (req.get("X-Webhook-Event") !== "whatsapp.message.received")
      return res.sendStatus(200);

    const isBatch = req.body?.batch === true;
    if (isBatch && !Array.isArray(req.body.data))
      return res.status(400).send("Invalid batch payload");

    const payloads = isBatch ? req.body.data : [req.body];
    if (!payloads.every((payload) => payload && typeof payload === "object" && !Array.isArray(payload)))
      return res.status(400).send("Invalid webhook payload");

    // La clé n'est consommée qu'après validation : un payload refusé pourra être renvoyé avec la même clé.
    const idempotencyKey = req.get("X-Idempotency-Key");
    if (checkIdempotency(idempotencyKey, idempotencyKeys))
      return res.sendStatus(200);

    res.sendStatus(200);

    for (const payload of payloads) {
      try {
        if (payload.phone_number_id) learnPhone(payload.phone_number_id);
        const internal = kapsoToInternal(payload);
        if (!internal) continue;
        if (seenMessage(internal.id)) continue;
        enqueueMessage(internal.from, () => processMessage(internal));
      } catch (error) {
        logger.error("Erreur de traitement du webhook :", error);
      }
    }
  });

  return app;
}

function validateEnvironment() {
  for (const [key, value] of Object.entries({ KAPSO_API_KEY, WEBHOOK_SECRET })) {
    if (!value) throw new Error(`Variable manquante : ${key} (voir .env.example)`);
  }
  if (!process.env.GEMINI_API_KEY && !process.env.ANTHROPIC_API_KEY)
    throw new Error("Il faut GEMINI_API_KEY (palier gratuit) ou ANTHROPIC_API_KEY (voir .env.example)");
}

export function startServer() {
  validateEnvironment();
  const app = createApp({ WEBHOOK_SECRET, seen, enqueue, processMessage: process_, learnPhoneId });
  const server = app.listen(PORT, () => {
    console.log(`Agent ID9 sur le port ${PORT}`);
    detectPhoneId();
    startReminders(graph);
    // File de notifications : récupération des envois interrompus + retry périodique.
    recoverStaleSending();
    expirePastAppointments();
    const timer = setInterval(() => {
      expirePastAppointments();
      retryPendingNotifications((body) => sendText(OWNER_PHONE, body))
        .catch((e) => console.error("retry notifications :", e.message));
    }, 5 * 60e3);
    timer.unref?.();
  });
  return server;
}

const isMainModule = process.argv[1]
  && import.meta.url === pathToFileURL(resolve(process.argv[1])).href;

if (isMainModule) {
  process.on("unhandledRejection", (error) => console.error("unhandledRejection", error));
  try {
    startServer();
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}

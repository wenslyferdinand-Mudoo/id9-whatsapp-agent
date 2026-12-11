import express from "express";
import crypto from "node:crypto";
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";
import { handleMessage } from "./agent.js";
import db, { seen, isMuted, unmute, getSetting, setSetting, getContactStatus, setContactStatus } from "./db.js";
import { resolveConsent } from "./consent.js";
import { startReminders } from "./reminders.js";
import { notify, retryPendingNotifications, recoverStaleSending } from "./notify.js";
import { expirePastAppointments } from "./booking.js";
import { config as C } from "./config.js";
import { createRateLimiter } from "./rate-limit.js";

const { KAPSO_API_KEY, PHONE_NUMBER_ID, WEBHOOK_SECRET, OWNER_PHONE, PORT = 3000 } = process.env;

// Timeout des appels HTTP vers Kapso : sans lui, une API muette bloque la file du client.
const KAPSO_TIMEOUT_MS = 15_000;
let httpFetch = fetch;
export const _setHttpFetch = (f) => (httpFetch = f); // pour les tests
const fetchKapso = (url, options = {}, timeoutMs = KAPSO_TIMEOUT_MS) =>
  httpFetch(url, { ...options, signal: AbortSignal.timeout(timeoutMs) });

// Routage sortant WhatsApp : PHONE_NUMBER_ID (env) est la seule configuration de confiance
// et rend le routage disponible immédiatement. Sans configuration explicite, un identifiant
// n'est utilisé qu'après validation auprès de Kapso : une valeur settings persistée n'est
// jamais considérée comme fiable avant confirmation, et un webhook reçu pendant la détection
// attend le même résultat au lieu de déclencher une validation parallèle.
export function createPhoneIdRouter({
  envPhoneId = null,
  initial = null,
  displayNumber,
  fetchPhoneNumbers,
  setSetting,
  logger = console,
}) {
  const locked = Boolean(envPhoneId);
  let current = envPhoneId || null;
  let ready = locked;
  let detectPromise = null;
  const ignored = new Set();
  let numbersPromise = null;

  // La clé settings ne doit jamais contredire la configuration explicite.
  if (locked && initial !== envPhoneId) setSetting("phone_number_id", envPhoneId);

  // La liste Kapso n'est mise en cache qu'en cas de succès : un échec doit pouvoir
  // être retenté par la détection suivante au lieu de rester bloqué à jamais.
  const listNumbers = () => {
    numbersPromise ??= fetchPhoneNumbers()
      .then((list) => {
        if (!Array.isArray(list) || !list.length) numbersPromise = null;
        return list;
      })
      .catch(() => {
        numbersPromise = null;
        return null;
      });
    return numbersPromise;
  };

  const isBusinessItem = (item) =>
    JSON.stringify(item).replace(/\D/g, "").includes(displayNumber);

  const resolveBusinessId = async () => {
    const list = await listNumbers();
    if (!list) return { status: "unavailable" };
    const mine = list.filter(isBusinessItem);
    const pick = mine.length === 1 ? mine[0] : list.length === 1 ? list[0] : null;
    return pick?.phone_number_id ? { status: "ok", id: pick.phone_number_id } : { status: "ambiguous" };
  };

  const adopt = (id) => {
    current = id;
    ready = true;
    setSetting("phone_number_id", id);
    logger.log("phone_number_id détecté :", id);
  };

  const warnIgnored = (id) => {
    if (ignored.has(id)) return;
    ignored.add(id);
    logger.warn(`phone_number_id ${id} ignoré : PHONE_NUMBER_ID configuré prime`);
  };

  // Détection partagée : les appels concurrents (boot, webhooks, envois) attendent
  // le même résultat. En cas d'échec, la promesse est libérée pour permettre un retry.
  const detect = () => {
    if (locked) {
      detectPromise ??= (async () => {
        const r = await resolveBusinessId();
        if (r.status === "ok" && r.id !== current)
          logger.warn(`PHONE_NUMBER_ID (${current}) diffère du numéro métier détecté (${r.id})`);
        return current;
      })();
      return detectPromise;
    }
    if (!detectPromise) {
      detectPromise = (async () => {
        try {
          const r = await resolveBusinessId();
          if (r.status === "ok") {
            if (current !== r.id) adopt(r.id);
          } else {
            ready = false;
            current = null;
            logger.warn(
              r.status === "ambiguous"
                ? "phone_number_id indéterminé : plusieurs numéros possibles chez Kapso"
                : "phone_number_id indisponible : détection Kapso impossible",
            );
          }
        } catch (error) {
          ready = false;
          current = null;
          logger.warn("Détection du phone_number_id impossible :", error.message);
        } finally {
          if (!ready) detectPromise = null;
        }
        return current;
      })();
    }
    return detectPromise;
  };

  // Attend que le routage soit utilisable ; résout immédiatement si déjà prêt.
  const whenReady = () => (ready ? Promise.resolve(current) : detect());

  const get = () => (ready ? current : null);

  const learn = async (id) => {
    if (typeof id !== "string" || !id.trim()) return get();
    const candidate = id.trim();
    if (candidate === current) return get();
    if (locked) {
      warnIgnored(candidate);
      return get();
    }
    await whenReady();
    if (!ready || candidate === current) return get();
    logger.warn(`phone_number_id ${candidate} ignoré : ne correspond pas au numéro métier (${current})`);
    return get();
  };

  return { learn, detect, whenReady, get, locked: () => locked };
}

const phoneRouter = createPhoneIdRouter({
  envPhoneId: PHONE_NUMBER_ID?.trim() || null,
  initial: getSetting("phone_number_id"),
  displayNumber: C.displayNumber,
  fetchPhoneNumbers: async () => {
    const response = await fetchKapso("https://api.kapso.ai/platform/v1/whatsapp/phone_numbers", {
      headers: { "X-API-Key": KAPSO_API_KEY },
    });
    if (!response.ok) return null;
    const body = await response.json();
    return Array.isArray(body) ? body : body.data ?? [];
  },
  setSetting,
});

export async function graph(body, timeoutMs = KAPSO_TIMEOUT_MS) {
  const pid = phoneRouter.get();
  if (!pid) {
    console.error("phone_number_id encore inconnu : envoi impossible");
    return false;
  }
  try {
    const response = await fetchKapso(`https://api.kapso.ai/meta/whatsapp/v24.0/${pid}/messages`, {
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

const rate = createRateLimiter(C.rateLimit);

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
  // Aucun envoi ne doit partir avant que le numéro métier soit validé (détection Kapso
  // partagée au premier message si PHONE_NUMBER_ID est absent). Sans env, la première
  // requête attend la détection ; en cas d'échec elle est retentée au message suivant.
  await phoneRouter.whenReady();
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
  if (message.kapso?.direction === "outbound" || message.type === "reaction") return null;
  if (typeof message.id !== "string" || !message.id.trim()) return null;

  // Les transcriptions vocales Kapso et les réponses interactives sont du texte fiable à traiter
  // par le même parcours consentement/agent. Le média brut n'est jamais transmis au LLM.
  const transcript = message.type === "audio" ? message.kapso?.transcript?.text : null;
  const interactiveText = message.button?.text
    ?? message.interactive?.button_reply?.title
    ?? message.interactive?.list_reply?.title
    ?? message.interactive?.nfm_reply?.body;
  const body = message.type === "text" ? message.text?.body
    : typeof transcript === "string" ? transcript
    : typeof interactiveText === "string" ? interactiveText
    : "";

  if (message.type === "text" && (typeof body !== "string" || !body.trim())) return null;
  const phone = extractPhone(payload);
  if (typeof phone !== "string" || !phone.trim()) return null;

  return {
    id: message.id,
    from: phone,
    type: body.trim() ? "text" : message.type,
    text: { body: typeof body === "string" ? body : "" },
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
  const learnPhone = deps.learnPhoneId ?? phoneRouter.learn;
  const logger = deps.logger ?? console;
  const idempotencyKeys = deps.idempotencyKeys ?? new Set();

  const app = express();
  app.use(express.json({
    verify: (req, _res, buffer) => { req.rawBody = Buffer.from(buffer); },
  }));

  // Liveness reste indépendante de SQLite ; readiness vérifie uniquement que la base répond.
  app.get("/health", (_req, res) => res.send("ok"));
  const readyCheck = deps.readyCheck ?? (() => db.prepare("select 1").get());
  app.get("/ready", (_req, res) => {
    try {
      readyCheck();
      return res.send("ready");
    } catch {
      return res.sendStatus(503);
    }
  });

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
  const aiKeyNames = ["GEMINI_API_KEY", "GROQ_API_KEY", "OPENROUTER_API_KEY", "OPENAI_API_KEY", "ANTHROPIC_API_KEY"];
  if (!aiKeyNames.some((key) => process.env[key]))
    throw new Error("Il faut au moins une clé IA configurée (Gemini, Groq, OpenRouter, OpenAI ou Claude ; voir .env.example)");
}

export function startServer() {
  validateEnvironment();
  const app = createApp({ WEBHOOK_SECRET, seen, enqueue, processMessage: process_, learnPhoneId: phoneRouter.learn });
  const server = app.listen(PORT, () => {
    console.log(`Agent ID9 sur le port ${PORT}`);
    phoneRouter.detect();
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

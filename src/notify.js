import crypto from "node:crypto";
import db from "./db.js";

// File persistante de notifications admin.
// pending → sending → sent | failed ; les 'sending' orphelins (>5 min) redeviennent 'failed'.
// Limite connue : si Kapso accepte le message mais que la réponse réseau est perdue
// (timeout), un retry peut produire un doublon WhatsApp — compromis at-least-once assumé.

const MAX_ATTEMPTS = 5;

export const signatureFor = (kind, ...parts) =>
  `${kind}:${crypto.createHash("sha256").update(parts.join("|")).digest("hex").slice(0, 24)}`;

const enqueueTx = db.transaction((phone, kind, signature, body) => {
  if (kind === "quote_submitted") {
    // Unicité structurelle : index unique (kind, signature) — INSERT OR IGNORE.
    return db
      .prepare("insert or ignore into notify_log(phone,kind,signature,body) values(?,?,?,?)")
      .run(phone, kind, signature, body).changes === 1;
  }
  const dup = db
    .prepare(
      `select 1 from notify_log where phone=? and kind=? and signature=?
         and status != 'failed' and created_at > datetime('now','-24 hours') limit 1`
    )
    .get(phone, kind, signature);
  if (dup) return false;
  db.prepare("insert into notify_log(phone,kind,signature,body) values(?,?,?,?)").run(phone, kind, signature, body);
  return true;
});

/** Enfile une notification. Déduplication atomique : jamais deux lignes logiques identiques. */
export function enqueueNotification({ phone, kind, signature, body }) {
  return enqueueTx.immediate(phone, kind, signature, body);
}

/** Réserve la notification pour envoi (claim atomique pending|failed → sending). */
export function claimNotification(id) {
  return db
    .prepare(
      `update notify_log set status='sending', attempts=attempts+1, sending_at=CURRENT_TIMESTAMP
       where id=? and status in ('pending','failed') returning *`
    )
    .get(id) ?? null;
}

export function markNotification(id, ok, error = null) {
  if (ok) {
    db.prepare("update notify_log set status='sent', sent_at=?, sending_at=null, last_error=null where id=?").run(new Date().toISOString(), id);
  } else {
    db.prepare("update notify_log set status='failed', sending_at=null, last_error=? where id=?").run(String(error ?? "").slice(0, 200), id);
  }
}

/** Remet en file les 'sending' orphelins (process interrompu entre claim et envoi). */
export function recoverStaleSending() {
  return db
    .prepare("update notify_log set status='failed', sending_at=null, last_error='envoi interrompu' where status='sending' and datetime(coalesce(sending_at, created_at)) < datetime('now', '-5 minutes')")
    .run().changes;
}

/**
 * Tente d'envoyer une notification : enqueue + claim + send + mark.
 * sendFn(texte) doit retourner true/false. Ne lève jamais d'exception.
 */
export async function notify(phone, { kind, signature, body }, sendFn) {
  const queued = enqueueNotification({ phone, kind, signature, body });
  if (!queued) return { queued: false };
  const row = db
    .prepare("select id from notify_log where phone=? and kind=? and signature=? order by id desc limit 1")
    .get(phone, kind, signature);
  return { queued: true, ...await dispatch(row.id, sendFn) };
}

async function dispatch(id, sendFn) {
  const claimed = claimNotification(id);
  if (!claimed) return { sent: false, reason: "déjà prise ou terminale" };
  let ok = false;
  let err = null;
  try {
    ok = await sendFn(claimed.body);
  } catch (e) {
    err = e.message;
  }
  markNotification(id, ok, err);
  return { sent: ok, id };
}

/** Retente les notifications pending/failed non épuisées. Retourne le nombre envoyées. */
export async function retryPendingNotifications(sendFn) {
  recoverStaleSending();
  const rows = db
    .prepare(
      `select id from notify_log where status in ('pending','failed')
         and attempts < ? and created_at > datetime('now','-48 hours') order by id`
    )
    .all(MAX_ATTEMPTS);
  let sent = 0;
  for (const { id } of rows) {
    const r = await dispatch(id, sendFn);
    if (r.sent) sent++;
  }
  return sent;
}

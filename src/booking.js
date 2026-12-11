import { DateTime } from "luxon";
import db from "./db.js";
import { config as C } from "./config.js";

const now = () => DateTime.now().setZone(C.timezone);
const at = (date, time) => DateTime.fromISO(`${date}T${time}`, { zone: C.timezone });
const fmt = (r) => {
  const s = DateTime.fromISO(r.start_utc, { zone: "utc" }).setZone(C.timezone).setLocale("fr");
  return {
    id: r.id,
    service: C.services.find((x) => x.id === r.service)?.label ?? r.service,
    date: s.toISODate(),
    jour: s.toFormat("cccc d LLLL"),
    heure: s.toFormat("HH:mm"),
  };
};

function daySlots(day) {
  const out = [];
  for (const [from, to] of C.hours[day.weekday] || []) {
    let t = at(day.toISODate(), from);
    const end = at(day.toISODate(), to);
    while (t.plus({ minutes: C.slotMinutes }) <= end) {
      out.push(t);
      t = t.plus({ minutes: C.slotMinutes });
    }
  }
  return out;
}

export function availableSlots(date) {
  const day = DateTime.fromISO(date, { zone: C.timezone });
  if (!day.isValid) return { error: "Date invalide (format AAAA-MM-JJ)." };
  const n = now();
  if (day.endOf("day") < n || day.startOf("day") > n.plus({ days: C.horizonDays }))
    return { error: `Date hors plage : réservation possible jusqu'à ${C.horizonDays} jours.` };
  const taken = new Set(
    db
      .prepare("select start_utc from appointments where status='confirmed' and start_utc between ? and ?")
      .all(day.startOf("day").toUTC().toISO(), day.endOf("day").toUTC().toISO())
      .map((r) => r.start_utc)
  );
  const earliest = n.plus({ hours: C.minNoticeHours });
  const slots = daySlots(day)
    .filter((s) => s >= earliest && !taken.has(s.toUTC().toISO()))
    .map((s) => s.toFormat("HH:mm"));
  return { date: day.toISODate(), jour: day.setLocale("fr").toFormat("cccc d LLLL"), slots };
}

export function listUpcoming(phone) {
  return db
    .prepare("select * from appointments where phone=? and status='confirmed' and start_utc>=? order by start_utc")
    .all(phone, DateTime.utc().toISO())
    .map(fmt);
}

export function book({ phone, name, serviceId, date, time }) {
  if (!C.services.some((s) => s.id === serviceId))
    return { error: "Service inconnu.", services: C.services.map((s) => s.id) };
  if (listUpcoming(phone).length >= C.maxUpcomingPerPhone)
    return { error: "Limite de rendez-vous à venir atteinte pour ce numéro. Annuler un rendez-vous d'abord." };
  const avail = availableSlots(date);
  if (avail.error) return avail;
  if (!avail.slots.includes(time)) return { error: "Créneau indisponible.", slots: avail.slots };
  const start = at(date, time);
  const end = start.plus({ minutes: C.slotMinutes });
  try {
    const r = db
      .prepare("insert into appointments(phone,name,service,start_utc,end_utc) values (?,?,?,?,?)")
      .run(phone, name ?? null, serviceId, start.toUTC().toISO(), end.toUTC().toISO());
    return { ok: true, rendez_vous: fmt(db.prepare("select * from appointments where id=?").get(r.lastInsertRowid)) };
  } catch (e) {
    if (String(e.code).startsWith("SQLITE_CONSTRAINT")) return { error: "Créneau déjà pris." };
    throw e;
  }
}

export function cancel({ phone, id }) {
  const r = db
    .prepare("update appointments set status='cancelled' where id=? and phone=? and status='confirmed'")
    .run(id, phone);
  return r.changes ? { ok: true } : { error: "Rendez-vous introuvable pour ce numéro." };
}

/**
 * Marque 'expired' les rendez-vous confirmés dont la fin est passée.
 * Jamais 'completed' : la ligne et toutes ses informations sont conservées,
 * seul le statut change (les filtres status='confirmed' l'excluent
 * naturellement des listes, disponibilités et rappels).
 */
export function expirePastAppointments() {
  return db
    .prepare("update appointments set status='expired' where status='confirmed' and end_utc<?")
    .run(new Date().toISOString()).changes;
}

export const MAX_REMINDER_ATTEMPTS = 3;

/** Rendez-vous à rappeler : dans les prochaines `hoursBefore` h, pas trop proches, pris longtemps à l'avance,
 *  et dont les envois n'ont pas encore épuisé les tentatives. */
export function dueReminders(at_ = DateTime.utc()) {
  const { hoursBefore, minLeadHours } = C.reminder;
  return db
    .prepare("select * from appointments where status='confirmed' and reminder_sent=0 and reminder_attempts<? and start_utc>? and start_utc<=?")
    .all(MAX_REMINDER_ATTEMPTS, at_.plus({ hours: minLeadHours }).toISO(), at_.plus({ hours: hoursBefore }).toISO())
    .filter((r) => DateTime.fromSQL(r.created_at, { zone: "utc" }) <= DateTime.fromISO(r.start_utc).minus({ hours: hoursBefore }))
    .map((r) => ({ ...fmt(r), phone: r.phone, name: r.name }));
}
export const markReminded = (id) =>
  db.prepare("update appointments set reminder_sent=1, reminder_last_error=null where id=?").run(id);
/** Compte un échec d'envoi. Renvoie le nombre de tentatives (0 si déjà envoyé ou plafond atteint). */
export function markReminderFailed(id, error) {
  return (
    db
      .prepare("update appointments set reminder_attempts=reminder_attempts+1, reminder_last_error=? where id=? and reminder_sent=0 and reminder_attempts<? returning reminder_attempts")
      .get(error ?? null, id, MAX_REMINDER_ATTEMPTS)?.reminder_attempts ?? 0
  );
}

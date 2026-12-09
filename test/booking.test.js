process.env.DB_PATH = ":memory:";
const assert = (await import("node:assert/strict")).default;
const { DateTime } = await import("luxon");
const { availableSlots, book, cancel, listUpcoming, dueReminders, markReminderFailed, markReminded } = await import("../src/booking.js");
const db = (await import("../src/db.js")).default;
const { config: C } = await import("../src/config.js");
const { getContactStatus, setContactStatus } = await import("../src/db.js");
const { sendDueReminders } = await import("../src/reminders.js");

// prochain jour ouvré d'au moins 2 jours
let d = DateTime.now().setZone(C.timezone).plus({ days: 2 });
while (!C.hours[d.weekday]) d = d.plus({ days: 1 });
const date = d.toISODate();

const a = availableSlots(date);
assert.ok(a.slots.length > 0, "des créneaux existent");
assert.equal(a.slots[0], "09:00");

const r1 = book({ phone: "50900000001", name: "Test", serviceId: "consultation", date, time: "10:00" });
assert.ok(r1.ok, "réservation OK");
assert.ok(!availableSlots(date).slots.includes("10:00"), "créneau retiré");

const r2 = book({ phone: "50900000002", name: "Autre", serviceId: "consultation", date, time: "10:00" });
assert.ok(r2.error, "double réservation refusée");

assert.ok(book({ phone: "50900000003", name: "X", serviceId: "inconnu", date, time: "11:00" }).error);
assert.ok(availableSlots("2020-01-01").error, "date passée refusée");
assert.ok(availableSlots("pas-une-date").error);

assert.equal(cancel({ phone: "50900000002", id: r1.rendez_vous.id }).error !== undefined, true, "autre numéro ne peut pas annuler");
assert.ok(cancel({ phone: "50900000001", id: r1.rendez_vous.id }).ok);
assert.ok(availableSlots(date).slots.includes("10:00"), "créneau libéré");
assert.equal(listUpcoming("50900000001").length, 0);

// rappels : éligible, 3 échecs max, jamais renvoyé après envoi
const startR = DateTime.utc().plus({ hours: 10 });
const insR = db.prepare("insert into appointments(phone,name,service,start_utc,end_utc,created_at) values (?,?,?,?,?,?)");
const created = DateTime.utc().minus({ days: 2 }).toSQL({ includeOffset: false });
const rowR = insR.run("50999999999", "Rappel", "consultation", startR.toISO(), startR.plus({ minutes: 30 }).toISO(), created);
const idR = Number(rowR.lastInsertRowid);
assert.ok(dueReminders().some((x) => x.id === idR), "RDV éligible au rappel");
assert.equal(markReminderFailed(idR, "template refusé"), 1);
assert.equal(markReminderFailed(idR, "template refusé"), 2);
assert.ok(dueReminders().some((x) => x.id === idR), "encore éligible avant 3 échecs");
assert.equal(markReminderFailed(idR, "template refusé"), 3);
assert.ok(!dueReminders().some((x) => x.id === idR), "abandonné après 3 échecs");
assert.equal(markReminderFailed(idR, "encore"), 0, "le compteur est borné à 3");

const startR2 = DateTime.utc().plus({ hours: 11 });
const rowR2 = insR.run("50988888888", "Envoyé", "shooting", startR2.toISO(), startR2.plus({ minutes: 30 }).toISO(), created);
const idR2 = Number(rowR2.lastInsertRowid);
markReminded(idR2);
assert.ok(!dueReminders().some((x) => x.id === idR2), "un rappel envoyé n'est jamais reproposé");
assert.equal(markReminderFailed(idR2, "trop tard"), 0, "un rappel envoyé ne peut plus échouer");



// consentement : seuls les contacts actifs reçoivent un rappel automatique.
const reminderCases = [
  ["50970000001", "active"],
  ["50970000002", "inactive"],
  ["50970000003", "awaiting_consent"],
  ["50970000004", "declined"],
];
const reminderIds = [];
for (const [phone, status] of reminderCases) {
  setContactStatus(phone, status);
  const start = DateTime.utc().plus({ hours: 12 + reminderIds.length });
  const row = insR.run(phone, "Test consentement", "consultation", start.toISO(), start.plus({ minutes: 30 }).toISO(), created);
  reminderIds.push({ phone, id: Number(row.lastInsertRowid), status });
}
const reminderSends = [];
const reminderResult = await sendDueReminders(async (payload) => {
  reminderSends.push(payload.to);
  return true;
}, { templateName: "test_template" });
assert.deepEqual(reminderSends, ["50970000001"], "seul le contact active reçoit le rappel");
assert.deepEqual(reminderResult, { sent: 1, skipped: 3, failed: 0 });
for (const item of reminderIds) {
  const row = db.prepare("select reminder_sent, reminder_attempts from appointments where id=?").get(item.id);
  if (item.status === "active") {
    assert.equal(row.reminder_sent, 1, "le rappel actif est marqué envoyé");
  } else {
    assert.equal(row.reminder_sent, 0, `le rappel ${item.status} reste non envoyé`);
    assert.equal(row.reminder_attempts, 0, "un rappel bloqué par le consentement ne consomme aucune tentative");
  }
  assert.equal(getContactStatus(item.phone), item.status);
}

console.log("OK : les rappels automatiques respectent le consentement explicite");

console.log("OK : tous les tests passent");

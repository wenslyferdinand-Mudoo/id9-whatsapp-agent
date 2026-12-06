process.env.DB_PATH = ":memory:";
const assert = (await import("node:assert/strict")).default;
const { DateTime } = await import("luxon");
const { availableSlots, book, cancel, listUpcoming } = await import("../src/booking.js");
const { config: C } = await import("../src/config.js");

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
console.log("OK : tous les tests passent");

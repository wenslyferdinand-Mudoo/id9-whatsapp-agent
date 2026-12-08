import assert from "node:assert/strict";
process.env.DB_PATH = ":memory:";
const { resolveConsent } = await import("../src/consent.js");
const { getContactStatus, setContactStatus } = await import("../src/db.js");
const decide = (status, text) => resolveConsent({ status, text });

assert.equal(decide("inactive", "Bonjour").action, "ignore");
assert.equal(decide("inactive", "Tu es là ?").action, "ignore");
assert.equal(decide("inactive", " ID9 ").action, "prompt");
assert.equal(decide("awaiting_consent", "Bonjour").action, "ignore");
assert.equal(decide("awaiting_consent", "oui").action, "activated");
assert.equal(decide("awaiting_consent", "NON").status, "declined");
assert.equal(decide("declined", "Salut").action, "ignore");
assert.equal(decide("declined", "OUI").action, "ignore");
assert.equal(decide("declined", "ID9").action, "prompt");
assert.equal(decide("active", "Je voudrais un devis").action, "continue");
assert.equal(decide("active", "STOP").status, "declined");
assert.equal(decide("active", "NON").action, "declined");

assert.equal(getContactStatus("50911111111"), "inactive");
setContactStatus("50911111111", "active");
setContactStatus("50922222222", "declined");
assert.equal(getContactStatus("50911111111"), "active");
assert.equal(getContactStatus("50922222222"), "declined");
assert.equal(getContactStatus("50933333333"), "inactive");
assert.throws(() => setContactStatus("50911111111", "unknown"), /invalide/);
console.log("OK : consentement explicite, refus, réactivation et persistance");

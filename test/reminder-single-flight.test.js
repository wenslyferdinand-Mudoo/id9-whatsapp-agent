import assert from "node:assert/strict";
process.env.DB_PATH = ":memory:";
const { createSingleFlight } = await import("../src/reminders.js");

let calls = 0;
let release;
const gate = new Promise((resolve) => { release = resolve; });
const run = createSingleFlight(async () => {
  calls += 1;
  await gate;
});
const first = run();
assert.equal(await run(), false, "un second tick concurrent est ignoré");
assert.equal(calls, 1);
release();
assert.equal(await first, true);
assert.equal(await run(), true, "un tick ultérieur est autorisé après la fin du premier");
assert.equal(calls, 2);
console.log("OK : les cycles de rappels ne se chevauchent pas");

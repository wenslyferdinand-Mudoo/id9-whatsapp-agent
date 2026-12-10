import assert from "node:assert/strict";

// Routage sortant multi-numéros : PHONE_NUMBER_ID verrouille le numéro métier,
// et sans configuration explicite un identifiant n'est appris qu'après
// vérification qu'il correspond au numéro affiché (displayNumber).

const { createPhoneIdRouter } = await import("../src/server.js");

const DISPLAY = "50931634848";
const BUSINESS_ID = "382638728270087";
const FOREIGN_ID = "597907523413541";

const KAPSO_LIST = [
  { phone_number_id: BUSINESS_ID, display_phone_number: "+509 31 63 4848", name: "ID9" },
  { phone_number_id: FOREIGN_ID, display_phone_number: "+56 9 2040 3095", name: "Autre" },
];

function makeRouter({ envPhoneId = null, initial = null, list = KAPSO_LIST, store = {} } = {}) {
  const warnings = [];
  const logs = [];
  const writes = [];
  const router = createPhoneIdRouter({
    envPhoneId,
    initial,
    displayNumber: DISPLAY,
    fetchPhoneNumbers: async () => list,
    setSetting: (k, v) => { writes.push([k, v]); store[k] = v; },
    logger: { log: (...a) => logs.push(a.join(" ")), warn: (...a) => warnings.push(a.join(" ")) },
  });
  return { router, warnings, logs, writes, store };
}

// 1. PHONE_NUMBER_ID configuré :prioritaire absolu, jamais écrasé par un webhook.
{
  const { router, warnings, writes } = makeRouter({ envPhoneId: BUSINESS_ID, initial: FOREIGN_ID });
  assert.equal(router.locked(), true);
  assert.equal(router.get(), BUSINESS_ID);
  assert.deepEqual(writes, [["phone_number_id", BUSINESS_ID]], "settings réaligné sur PHONE_NUMBER_ID");
  assert.equal(await router.learn(FOREIGN_ID), BUSINESS_ID, "webhook étranger refusé");
  assert.equal(await router.learn("id-inconnu"), BUSINESS_ID, "ID inconnu refusé");
  assert.equal(await router.learn(FOREIGN_ID), BUSINESS_ID, "ID étranger répété refusé");
  assert.equal(router.get(), BUSINESS_ID);
  assert.equal(warnings.length, 2, "un avertissement par identifiant étranger distinct");
  assert.ok(warnings.every((w) => w.includes("PHONE_NUMBER_ID configuré prime")));
  console.log("OK : PHONE_NUMBER_ID verrouillé, webhooks étrangers ignorés");
}

// 2. Webhook du bon numéro : conservé sans effet de bord.
{
  const { router, writes } = makeRouter({ envPhoneId: BUSINESS_ID });
  assert.equal(await router.learn(BUSINESS_ID), BUSINESS_ID);
  assert.equal(writes.length, 1, "seul le réalignement initial de settings est écrit");
  console.log("OK : webhook métier sans changement");
}

// 3. Sans PHONE_NUMBER_ID : le numéro métier est appris après validation Kapso.
{
  const { router, writes } = makeRouter({ initial: null });
  assert.equal(router.locked(), false);
  assert.equal(await router.learn(FOREIGN_ID), null, "numéro étranger refusé");
  assert.equal(await router.learn(BUSINESS_ID), BUSINESS_ID, "numéro métier accepté");
  assert.equal(router.get(), BUSINESS_ID);
  assert.deepEqual(writes.at(-1), ["phone_number_id", BUSINESS_ID]);
  console.log("OK : sans env, validation Kapso avant apprentissage");
}

// 4. Sans PHONE_NUMBER_ID et API Kapso injoignable : jamais d'acceptation silencieuse.
{
  const { router } = makeRouter({ initial: null, list: null });
  assert.equal(await router.learn(BUSINESS_ID), null, "aucun ID accepté sans validation");
  assert.equal(router.get(), null);
  console.log("OK : API indisponible -> refus conservateur");
}

// 5. Détection au boot : résout le numéro métier parmi plusieurs, corrige un settings erroné.
{
  const { router, writes } = makeRouter({ initial: FOREIGN_ID });
  assert.equal(await router.detect(), BUSINESS_ID);
  assert.equal(router.get(), BUSINESS_ID);
  assert.deepEqual(writes.at(-1), ["phone_number_id", BUSINESS_ID], "settings erroné corrigé");
  console.log("OK : detect() auto-répare un settings étranger");
}

// 6. Détection verrouillée : PHONE_NUMBER_ID prime même si Kapso renvoie autre chose.
{
  const { router, warnings } = makeRouter({ envPhoneId: "env-configured-id" });
  assert.equal(await router.detect(), "env-configured-id");
  assert.equal(router.get(), "env-configured-id");
  assert.ok(warnings.some((w) => w.includes("diffère")), "écart signalé");
  console.log("OK : detect() ne contourne jamais PHONE_NUMBER_ID");
}

// 7. Entrées invalides ignorées sans appel réseau utile.
{
  const { router } = makeRouter({ envPhoneId: BUSINESS_ID });
  assert.equal(await router.learn(""), BUSINESS_ID);
  assert.equal(await router.learn(null), BUSINESS_ID);
  assert.equal(await router.learn(123), BUSINESS_ID);
  assert.equal(await router.learn("   "), BUSINESS_ID);
  console.log("OK : entrées invalides ignorées");
}

// 8. Un seul numéro chez Kapso : fallback historique préservé.
{
  const { router } = makeRouter({ initial: null, list: [KAPSO_LIST[1]] });
  assert.equal(await router.detect(), FOREIGN_ID, "numéro unique adopté même sans match displayNumber");
  console.log("OK : fallback mono-numéro préservé");
}

console.log("OK : tous les tests phone-routing sont définis et exécutés.");

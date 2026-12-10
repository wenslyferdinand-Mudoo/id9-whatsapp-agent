import assert from "node:assert/strict";

// Routage sortant multi-numéros : PHONE_NUMBER_ID verrouille le numéro métier.
// Sans configuration explicite, le routage n'est disponible qu'après validation
// Kapso : une valeur settings n'est jamais une source de confiance, et les appels
// concurrents (detect, learn, whenReady) partagent la même détection.

const { createPhoneIdRouter } = await import("../src/server.js");

const DISPLAY = "50931634848";
const BUSINESS_ID = "382638728270087";
const FOREIGN_ID = "597907523413541";

const KAPSO_LIST = [
  { phone_number_id: BUSINESS_ID, display_phone_number: "+509 31 63 4848", name: "ID9" },
  { phone_number_id: FOREIGN_ID, display_phone_number: "+56 9 2040 3095", name: "Autre" },
];

function makeRouter({ envPhoneId = null, initial = null, list = KAPSO_LIST, fetchImpl } = {}) {
  const warnings = [];
  const logs = [];
  const writes = [];
  const store = {};
  let fetchCalls = 0;
  const router = createPhoneIdRouter({
    envPhoneId,
    initial,
    displayNumber: DISPLAY,
    fetchPhoneNumbers: fetchImpl ?? (async () => { fetchCalls++; return list; }),
    setSetting: (k, v) => { writes.push([k, v]); store[k] = v; },
    logger: { log: (...a) => logs.push(a.join(" ")), warn: (...a) => warnings.push(a.join(" ")) },
  });
  return { router, warnings, logs, writes, store, fetchCalls: () => fetchCalls };
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// 1. PHONE_NUMBER_ID configuré : prêt immédiatement, prioritaire absolu.
{
  const { router, warnings, writes } = makeRouter({ envPhoneId: BUSINESS_ID, initial: FOREIGN_ID });
  assert.equal(router.locked(), true);
  assert.equal(router.get(), BUSINESS_ID, "prêt sans attendre Kapso");
  assert.deepEqual(writes, [["phone_number_id", BUSINESS_ID]], "settings réaligné sur PHONE_NUMBER_ID");
  assert.equal(await router.learn(FOREIGN_ID), BUSINESS_ID, "webhook étranger refusé");
  assert.equal(await router.learn("id-inconnu"), BUSINESS_ID, "ID inconnu refusé");
  assert.equal(await router.learn(FOREIGN_ID), BUSINESS_ID);
  assert.equal(router.get(), BUSINESS_ID);
  assert.equal(warnings.length, 2, "un avertissement par identifiant étranger distinct");
  assert.ok(warnings.every((w) => w.includes("PHONE_NUMBER_ID configuré prime")));
  console.log("OK : PHONE_NUMBER_ID verrouillé, webhooks étrangers ignorés");
}

// 2. Sans env : la valeur settings initiale n'est JAMAIS utilisée comme valide.
{
  const { router, writes } = makeRouter({ initial: FOREIGN_ID });
  assert.equal(router.locked(), false);
  assert.equal(router.get(), null, "settings périmé non fiable avant validation");
  assert.equal(await router.whenReady(), BUSINESS_ID, "détection résout le numéro métier");
  assert.equal(router.get(), BUSINESS_ID);
  assert.deepEqual(writes.at(-1), ["phone_number_id", BUSINESS_ID], "settings corrigé après validation");
  console.log("OK : identifiant SQLite périmé jamais utilisé");
}

// 3. API Kapso indisponible : échec conservateur, aucune adoption, retry possible.
{
  let up = false;
  const { router, warnings } = makeRouter({
    initial: FOREIGN_ID,
    fetchImpl: async () => { if (!up) return null; return KAPSO_LIST; },
  });
  assert.equal(await router.whenReady(), null, "routage indisponible");
  assert.equal(router.get(), null, "aucun envoi possible");
  assert.equal(await router.learn(BUSINESS_ID), null, "learn refusé sans validation");
  assert.ok(warnings.some((w) => w.includes("indisponible")));
  up = true; // Kapso revient : la prochaine demande relance une détection
  assert.equal(await router.whenReady(), BUSINESS_ID, "retry après rétablissement");
  assert.equal(router.get(), BUSINESS_ID);
  console.log("OK : API indisponible -> refus conservateur + retry");
}

// 4. Réponse ambiguë : plusieurs numéros métier possibles -> indisponible.
{
  const ambiguous = [
    { phone_number_id: "id-a", display_phone_number: "+509 31 63 4848" },
    { phone_number_id: "id-b", name: "copie", phone_number: "50931634848" },
  ];
  const { router, warnings } = makeRouter({ initial: null, list: ambiguous });
  assert.equal(await router.detect(), null);
  assert.equal(router.get(), null);
  assert.ok(warnings.some((w) => w.includes("indéterminé")));
  console.log("OK : réponse ambiguë -> routage indisponible");
}

// 5. Détection lente : learn et whenReady attendent la même promesse (1 seul appel API).
{
  let resolveFetch;
  const gate = new Promise((r) => { resolveFetch = r; });
  let calls = 0;
  const { router } = makeRouter({
    initial: null,
    fetchImpl: async () => { calls++; await gate; return KAPSO_LIST; },
  });
  const w = router.whenReady();
  const l = router.learn(FOREIGN_ID); // webhook reçu pendant la détection
  const d = router.detect();          // troisième appel concurrent
  await sleep(10);
  assert.equal(calls, 1, "une seule requête Kapso malgré 3 appels concurrents");
  resolveFetch();
  assert.equal(await w, BUSINESS_ID);
  assert.equal(await l, BUSINESS_ID, "webhook étranger refusé après validation");
  assert.equal(await d, BUSINESS_ID);
  assert.equal(router.get(), BUSINESS_ID);
  console.log("OK : détection lente partagée, webhook en attente correctement routé");
}

// 6. Webhook du numéro métier après validation : conservé sans effet de bord.
{
  const { router, writes } = makeRouter({ initial: null });
  await router.whenReady();
  const before = writes.length;
  assert.equal(await router.learn(BUSINESS_ID), BUSINESS_ID);
  assert.equal(writes.length, before, "aucune réécriture inutile");
  console.log("OK : webhook métier sans changement");
}

// 7. Entrées invalides ignorées sans déclencher de détection.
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

// 9. detect() verrouillé : PHONE_NUMBER_ID prime, écart signalé sans remplacement.
{
  const { router, warnings } = makeRouter({ envPhoneId: "env-configured-id" });
  assert.equal(await router.detect(), "env-configured-id");
  assert.equal(router.get(), "env-configured-id");
  assert.ok(warnings.some((w) => w.includes("diffère")), "écart signalé");
  console.log("OK : detect() ne contourne jamais PHONE_NUMBER_ID");
}

console.log("OK : tous les tests phone-routing sont définis et exécutés.");

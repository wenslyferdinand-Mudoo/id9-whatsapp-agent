import assert from "node:assert/strict";
import crypto from "node:crypto";
import http from "node:http";
// Isoler SQLite dans une base mémoire avant tout import du serveur et de src/db.js.
process.env.DB_PATH = ":memory:";
process.env.PHONE_NUMBER_ID = "test-phone-number-id"; // sinon graph() renvoie false sans appeler fetch

const {
  createApp,
  kapsoToInternal,
  extractPhone,
  checkIdempotency,
  graph,
  _setHttpFetch,
} = await import("../src/server.js");

const SECRET = "test-secret-12345678";

function signBody(body, secret = SECRET) {
  return crypto.createHmac("sha256", secret).update(body).digest("hex");
}

async function getPath(server, path) {
  return new Promise((resolve, reject) => {
    const req = http.get({ hostname: "127.0.0.1", port: server.address().port, path }, (res) => {
      res.resume();
      res.on("end", () => resolve(res.statusCode));
    });
    req.on("error", reject);
  });
}

async function postWebhook(server, payload, headers = {}, rawBody = JSON.stringify(payload)) {
  const body = rawBody;
  const options = {
    method: "POST",
    hostname: "127.0.0.1",
    port: server.address().port,
    path: "/webhook",
    headers: {
      "Content-Type": "application/json",
      "Content-Length": Buffer.byteLength(body),
      ...headers,
    },
  };

  return new Promise((resolve, reject) => {
    const req = http.request(options, (res) => {
      let responseBody = "";
      res.on("data", (chunk) => { responseBody += chunk; });
      res.on("end", () => resolve({ status: res.statusCode, body: responseBody }));
    });
    req.on("error", reject);
    req.write(body);
    req.end();
  });
}

function makeMessage(id, text = "Bonjour", overrides = {}) {
  return {
    message: {
      id,
      type: "text",
      kapso: { direction: "inbound" },
      text: { body: text },
      from: "50900000001",
      ...overrides,
    },
    conversation: { phone_number: "50900000001" },
  };
}

function webhookHeaders(body, key) {
  return {
    "X-Webhook-Event": "whatsapp.message.received",
    "X-Webhook-Signature": signBody(body),
    ...(key ? { "X-Idempotency-Key": key } : {}),
  };
}

async function testKapsoConversion() {
  const valid = makeMessage("msg1");
  const converted = kapsoToInternal(valid);
  assert.deepEqual(converted, {
    id: "msg1",
    from: "50900000001",
    type: "text",
    text: { body: "Bonjour" },
  });

  assert.equal(kapsoToInternal(makeMessage("out1", "Réponse", {
    kapso: { direction: "outbound" },
  })), null, "Les messages sortants sont ignorés");

  assert.equal(kapsoToInternal(makeMessage("reaction1", "", { type: "reaction" })), null);
  assert.deepEqual(kapsoToInternal(makeMessage("image1", "", { type: "image" })), {
    id: "image1", from: "50900000001", type: "image", text: { body: "" },
  }, "un média sans transcription reste identifiable pour la réponse contrôlée");
  const audio = makeMessage("audio1", "", { type: "audio" });
  audio.message.kapso.transcript = { text: "STOP" };
  assert.deepEqual(kapsoToInternal(audio), {
    id: "audio1", from: "50900000001", type: "text", text: { body: "STOP" },
  }, "la transcription audio Kapso devient du texte pour le consentement");
  const interactive = makeMessage("button1", "", { type: "button", button: { text: "OUI" } });
  assert.equal(kapsoToInternal(interactive).text.body, "OUI", "la réponse interactive textuelle est reconnue");
  assert.equal(kapsoToInternal(makeMessage("", "Sans identifiant")), null);
  assert.equal(kapsoToInternal({
    message: { id: "no-phone", type: "text", text: { body: "Test" } },
    conversation: {},
  }), null);

  const priority = makeMessage("priority");
  priority.message.from = "50900000002";
  priority.conversation.phone_number = "50900000003";
  assert.equal(extractPhone(priority), "50900000003");
  assert.equal(kapsoToInternal(priority).from, "50900000003");

  // numéro formaté (« +509 00 00 0001 ») : normalisé en chiffres pour une identité stable
  const formatted = makeMessage("formatted");
  formatted.conversation.phone_number = "+509 00 00 0001";
  assert.equal(extractPhone(formatted), "50900000001");
  assert.equal(kapsoToInternal(formatted).from, "50900000001");
  assert.equal(extractPhone({ conversation: {}, message: { from: "abc" } }), null, "sans chiffres -> ignoré");
  assert.equal(extractPhone({ conversation: {}, message: { from: "abc123xyz" } }), null, "identifiant alphanumérique contenant des chiffres -> ignoré");
  assert.equal(kapsoToInternal({
    message: {
      id: "bsuid",
      type: "text",
      kapso: { direction: "inbound" },
      text: { body: "Bonjour" },
      from: "abc123xyz",
    },
    conversation: {},
  }), null, "un identifiant alphanumérique ne devient pas une identité téléphonique");

  console.log("OK : conversion Kapso → interne");
}

async function testIdempotencyStore() {
  const store = new Set();
  assert.equal(checkIdempotency("key1", store), false);
  assert.equal(checkIdempotency("key1", store), true);
  assert.equal(checkIdempotency("key2", store), false);
  assert.equal(checkIdempotency(null, store), false);
  assert.equal(checkIdempotency("", store), false);
  console.log("OK : idempotence isolée");
}

async function testWebhookHTTP() {
  const processed = [];
  const jobs = [];
  const seenIds = new Set();
  const learnedPhoneIds = [];
  const app = createApp({
    WEBHOOK_SECRET: SECRET,
    seen: (id) => {
      if (seenIds.has(id)) return true;
      seenIds.add(id);
      return false;
    },
    enqueue: (_phone, job) => {
      const task = Promise.resolve().then(job);
      jobs.push(task);
    },
    processMessage: async (message) => { processed.push(message); },
    learnPhoneId: (id) => learnedPhoneIds.push(id),
    logger: { error: (...args) => { throw new Error(args.map(String).join(" ")); } },
  });

  const server = http.createServer(app);
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });

  const drainJobs = async () => {
    await Promise.all(jobs.splice(0));
  };
  assert.equal(await getPath(server, "/health"), 200, "liveness reste disponible");
  assert.equal(await getPath(server, "/ready"), 200, "readiness confirme SQLite disponible");

  const unavailableApp = createApp({ WEBHOOK_SECRET: SECRET, readyCheck: () => { throw new Error("synthetic database failure"); } });
  const unavailableServer = http.createServer(unavailableApp);
  await new Promise((resolve, reject) => {
    unavailableServer.once("error", reject);
    unavailableServer.listen(0, "127.0.0.1", resolve);
  });
  try {
    assert.equal(await getPath(unavailableServer, "/ready"), 503, "readiness signale une base indisponible");
  } finally {
    await new Promise((resolve) => unavailableServer.close(resolve));
  }

  try {
    const validPayload = makeMessage("http-1");
    let body = JSON.stringify(validPayload);

    let response = await postWebhook(server, validPayload, webhookHeaders(body, "http-key-1"));
    assert.equal(response.status, 200, "Signature valide");
    await drainJobs();
    assert.equal(processed.length, 1, "Le message entrant est effectivement traité");

    response = await postWebhook(server, validPayload, {
      "X-Webhook-Event": "whatsapp.message.received",
      "X-Webhook-Signature": "invalid-signature",
    });
    assert.equal(response.status, 401, "Signature invalide rejetée");

    response = await postWebhook(server, validPayload, {
      "X-Webhook-Event": "whatsapp.message.received",
    });
    assert.equal(response.status, 401, "Signature absente rejetée");

    const tamperedBody = JSON.stringify(makeMessage("tampered", "Texte modifié"));
    response = await postWebhook(
      server,
      validPayload,
      webhookHeaders(body, "tampered-key"),
      tamperedBody,
    );
    assert.equal(response.status, 401, "Corps modifié après signature rejeté");

    response = await postWebhook(server, makeMessage("http-1"), webhookHeaders(body, "new-key-same-message"));
    assert.equal(response.status, 200);
    await drainJobs();
    assert.equal(processed.length, 1, "Le doublon SQLite simulé est ignoré même avec une autre clé");

    response = await postWebhook(server, validPayload, webhookHeaders(body, "http-key-1"));
    assert.equal(response.status, 200, "Même clé d'idempotence acceptée sans retraitement");
    await drainJobs();
    assert.equal(processed.length, 1);

    const batch = {
      batch: true,
      data: [
        makeMessage("batch-1", "Premier"),
        { malformed: true },
        makeMessage("batch-2", "Deuxième"),
      ],
    };
    body = JSON.stringify(batch);
    response = await postWebhook(server, batch, webhookHeaders(body, "batch-key"));
    assert.equal(response.status, 200, "Batch valide accepté");
    await drainJobs();
    assert.equal(processed.length, 3, "Les éléments valides du batch sont traités");
    
    const malformedBatch = { batch: true, data: {} };
    body = JSON.stringify(malformedBatch);
    response = await postWebhook(server, malformedBatch, webhookHeaders(body, "malformed-batch"));
    assert.equal(response.status, 400, "Batch mal formé rejeté");

    const otherEvent = makeMessage("other-event");
    body = JSON.stringify(otherEvent);
    response = await postWebhook(server, otherEvent, {
      ...webhookHeaders(body, "other-event-key"),
      "X-Webhook-Event": "whatsapp.message.sent",
    });
    assert.equal(response.status, 200, "Événement non pris en charge acquitté");
    await drainJobs();
    assert.equal(processed.length, 3, "Événement non pris en charge non traité");

    const outbound = makeMessage("outbound", "Réponse", {
      kapso: { direction: "outbound" },
    });
    body = JSON.stringify(outbound);
    response = await postWebhook(server, outbound, webhookHeaders(body, "outbound-key"));
    assert.equal(response.status, 200);
    await drainJobs();
    assert.equal(processed.length, 3, "Message sortant ignoré");

    const withPhoneId = {
      ...makeMessage("learn-phone"),
      phone_number_id: "test-phone-number-id",
    };
    body = JSON.stringify(withPhoneId);
    response = await postWebhook(server, withPhoneId, webhookHeaders(body, "learn-phone-key"));
    assert.equal(response.status, 200);
    await drainJobs();
    assert.deepEqual(learnedPhoneIds, ["test-phone-number-id"]);

    // P3 : un payload invalide est rejeté SANS consommer sa clé d'idempotence
    const badBatch = { batch: true, data: "pas-un-tableau" };
    body = JSON.stringify(badBatch);
    response = await postWebhook(server, badBatch, webhookHeaders(body, "cle-reprise"));
    assert.equal(response.status, 400, "Batch mal formé rejeté");

    const afterBad = makeMessage("apres-400", "Valide après rejet");
    body = JSON.stringify(afterBad);
    response = await postWebhook(server, afterBad, webhookHeaders(body, "cle-reprise"));
    assert.equal(response.status, 200, "Même clé acceptée après un 400 : la clé n'a pas été consommée");
    await drainJobs();
    assert.equal(processed.length, 5, "Le message valide est bien traité");

    const dupAfterBad = makeMessage("doublon-cle", "Doublon");
    body = JSON.stringify(dupAfterBad);
    response = await postWebhook(server, dupAfterBad, webhookHeaders(body, "cle-reprise"));
    assert.equal(response.status, 200);
    await drainJobs();
    assert.equal(processed.length, 5, "La clé consommée par le message valide bloque le doublon");

    const isolatedApp = createApp({
      WEBHOOK_SECRET: SECRET,
      seen: () => false,
      enqueue: (_phone, job) => { jobs.push(Promise.resolve().then(job)); },
      processMessage: async (message) => { processed.push(message); },
      logger: console,
    });
    const isolatedServer = http.createServer(isolatedApp);
    await new Promise((resolve, reject) => {
      isolatedServer.once("error", reject);
      isolatedServer.listen(0, "127.0.0.1", resolve);
    });
    try {
      body = JSON.stringify(makeMessage("isolated"));
      response = await postWebhook(isolatedServer, makeMessage("isolated"), webhookHeaders(body, "http-key-1"));
      assert.equal(response.status, 200, "Les clés d'idempotence sont isolées par instance");
      await drainJobs();
    } finally {
      await new Promise((resolve) => isolatedServer.close(resolve));
    }

    console.log("OK : tests HTTP webhook, signatures, injection et déduplication");
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
}

async function testKapsoTimeout() {
  // fetch qui ne répond jamais : le signal d'abandon doit faire échouer la requête
  // (le setTimeout garde la boucle d'événements vivante le temps de l'abort)
  let aborted = false;
  _setHttpFetch((url, opts) => new Promise((_, reject) => {
    const guard = setTimeout(() => reject(new Error("abort jamais reçu")), 1000);
    opts.signal.addEventListener("abort", () => { aborted = true; clearTimeout(guard); reject(opts.signal.reason); });
  }));
  try {
    const t0 = Date.now();
    const res = await graph({ to: "50900000005", type: "text", text: { body: "test" } }, 50);
    assert.equal(res, false, "graph() retourne false au lieu de rester bloqué");
    assert.ok(aborted, "le signal de timeout a réellement avorté la requête");
    assert.ok(Date.now() - t0 < 900, "l'échec arrive bien au bout du timeout, pas du garde-fou");
  } finally {
    _setHttpFetch(fetch);
  }

  // Comportement nominal préservé : réponse OK -> true
  _setHttpFetch(async () => ({ ok: true, status: 200, text: async () => "{}" }));
  try {
    assert.equal(await graph({ to: "50900000005", type: "text", text: { body: "test" } }), true);
  } finally {
    _setHttpFetch(fetch);
  }
  console.log("OK : timeout des appels Kapso");
}

await testKapsoConversion();
await testIdempotencyStore();
await testKapsoTimeout();
await testWebhookHTTP();
console.log("OK : tous les tests server sont définis et exécutés par ce fichier.");

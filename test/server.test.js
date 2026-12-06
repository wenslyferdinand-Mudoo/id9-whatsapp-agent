process.env.DB_PATH = ":memory:";
process.env.WEBHOOK_SECRET = "test-secret-12345678";
process.env.GEMINI_API_KEY = "fake-gemini-key";
process.env.KAPSO_API_KEY = "fake-kapso-key";
process.env.OWNER_PHONE = "50999999999";
process.env.PORT = "0"; // port aléatoire pour tests

import assert from "node:assert/strict";
import crypto from "node:crypto";
import http from "node:http";
const { _setClient } = await import("../src/agent.js");
const { createApp, kapsoToInternal, checkIdempotency } = await import("../src/server.js");

// Mock agent pour éviter d'appeler Gemini
_setClient({
  messages: { create: async () => ({ content: [{ text: "Réponse test" }] }) },
});

// Signature HMAC helper
function signBody(body, secret) {
  return crypto.createHmac("sha256", secret).update(body).digest("hex");
}

// Helper pour requêtes HTTP
async function postWebhook(server, payload, headers = {}) {
  const body = JSON.stringify(payload);
  const options = {
    method: "POST",
    hostname: "localhost",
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
      let data = "";
      res.on("data", (chunk) => (data += chunk));
      res.on("end", () => resolve({ status: res.statusCode, body: data }));
    });
    req.on("error", reject);
    req.write(body);
    req.end();
  });
}

// Tests unitaires de conversion
async function testKapsoToInternal() {
  // Test 1: message entrant valide
  const payload1 = {
    message: {
      id: "msg1",
      type: "text",
      kapso: { direction: "inbound" },
      text: { body: "Bonjour" },
      from: "50912345678",
    },
    conversation: { phone_number: "50912345678" },
  };
  const result1 = kapsoToInternal(payload1);
  assert.ok(result1, "Message valide converti");
  assert.equal(result1.id, "msg1");
  assert.equal(result1.from, "50912345678");
  assert.equal(result1.type, "text");
  assert.equal(result1.text.body, "Bonjour");

  // Test 2: message sortant ignoré (direction dans kapso)
  const payload2 = {
    message: {
      id: "msg2",
      type: "text",
      kapso: { direction: "outbound" },
      text: { body: "Réponse" },
      from: "50912345678",
    },
    conversation: { phone_number: "50912345678" },
  };
  const result2 = kapsoToInternal(payload2);
  assert.ok(!result2, "Message sortant ignoré");

  // Test 3: réaction ignorée
  const payload3 = {
    message: {
      id: "msg3",
      type: "reaction",
      from: "50912345678",
    },
    conversation: { phone_number: "50912345678" },
  };
  const result3 = kapsoToInternal(payload3);
  assert.ok(!result3, "Réaction ignorée");

  // Test 4: message sans texte ignoré
  const payload4 = {
    message: {
      id: "msg4",
      type: "image",
      from: "50912345678",
    },
    conversation: { phone_number: "50912345678" },
  };
  const result4 = kapsoToInternal(payload4);
  assert.ok(!result4, "Message non textuel ignoré");

  // Test 5: message sans numéro ignoré (BSUID)
  const payload5 = {
    message: {
      id: "msg5",
      type: "text",
      kapso: { direction: "inbound" },
      text: { body: "Test" },
    },
    conversation: {},
  };
  const result5 = kapsoToInternal(payload5);
  assert.ok(!result5, "Message sans numéro ignoré");

  // Test 6: numéro prioritaire depuis conversation.phone_number
  const payload6 = {
    message: {
      id: "msg6",
      type: "text",
      kapso: { direction: "inbound" },
      text: { body: "Test" },
      from: "50911111111",
    },
    conversation: { phone_number: "50922222222" },
  };
  const result6 = kapsoToInternal(payload6);
  assert.equal(result6.from, "50922222222", "Numéro conversation prioritaire");

  console.log("OK : tests conversion Kapso → interne");
}

// Tests unitaires de déduplication
async function testIdempotency() {
  assert.ok(!checkIdempotency("key1"), "Première occurrence acceptée");
  assert.ok(checkIdempotency("key1"), "Doublon rejeté");
  assert.ok(!checkIdempotency("key2"), "Autre clé acceptée");
  assert.ok(checkIdempotency("key2"), "Doublon rejeté");
  assert.ok(!checkIdempotency(null), "Clé null ignorée");

  console.log("OK : tests idempotency");
}

// Tests HTTP réels
async function testWebhookHTTP() {
  const app = createApp({ WEBHOOK_SECRET: process.env.WEBHOOK_SECRET });
  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, resolve));

  const secret = process.env.WEBHOOK_SECRET;

  // Test 1: signature valide → 200
  const payloadValid = {
    message: {
      id: "test1",
      type: "text",
      kapso: { direction: "inbound" },
      text: { body: "Bonjour" },
      from: "50912345678",
    },
    conversation: { phone_number: "50912345678" },
  };
  const bodyValid = JSON.stringify(payloadValid);
  const sigValid = signBody(bodyValid, secret);
  const res1 = await postWebhook(server, payloadValid, {
    "X-Webhook-Event": "whatsapp.message.received",
    "X-Webhook-Signature": sigValid,
    "X-Idempotency-Key": "key-test1",
  });
  assert.equal(res1.status, 200, "Signature valide → 200");

  // Test 2: signature invalide → 401
  const res2 = await postWebhook(server, payloadValid, {
    "X-Webhook-Event": "whatsapp.message.received",
    "X-Webhook-Signature": "invalid-signature",
    "X-Idempotency-Key": "key-test2",
  });
  assert.equal(res2.status, 401, "Signature invalide → 401");

  // Test 3: événement individuel (déjà testé dans Test 1, mais explicite)
  // Test 4: événement batch avec deux messages
  const payloadBatch = {
    batch: true,
    data: [
      {
        message: {
          id: "batch1",
          type: "text",
          kapso: { direction: "inbound" },
          text: { body: "Message 1" },
          from: "50912345678",
        },
        conversation: { phone_number: "50912345678" },
      },
      {
        message: {
          id: "batch2",
          type: "text",
          kapso: { direction: "inbound" },
          text: { body: "Message 2" },
          from: "50912345678",
        },
        conversation: { phone_number: "50912345678" },
      },
    ],
  };
  const bodyBatch = JSON.stringify(payloadBatch);
  const sigBatch = signBody(bodyBatch, secret);
  const res4 = await postWebhook(server, payloadBatch, {
    "X-Webhook-Event": "whatsapp.message.received",
    "X-Webhook-Signature": sigBatch,
    "X-Idempotency-Key": "key-batch",
  });
  assert.equal(res4.status, 200, "Batch → 200");

  // Test 5: événement non pris en charge → 200 sans traitement
  const payloadOther = {
    message: {
      id: "other1",
      type: "text",
      kapso: { direction: "inbound" },
      text: { body: "Test" },
      from: "50912345678",
    },
    conversation: { phone_number: "50912345678" },
  };
  const bodyOther = JSON.stringify(payloadOther);
  const sigOther = signBody(bodyOther, secret);
  const res5 = await postWebhook(server, payloadOther, {
    "X-Webhook-Event": "whatsapp.message.sent",
    "X-Webhook-Signature": sigOther,
    "X-Idempotency-Key": "key-other",
  });
  assert.equal(res5.status, 200, "Événement non pris en charge → 200");

  // Test 6: message sortant avec kapso.direction → ignoré
  const payloadOutbound = {
    message: {
      id: "outbound1",
      type: "text",
      kapso: { direction: "outbound" },
      text: { body: "Réponse" },
      from: "50912345678",
    },
    conversation: { phone_number: "50912345678" },
  };
  const bodyOutbound = JSON.stringify(payloadOutbound);
  const sigOutbound = signBody(bodyOutbound, secret);
  const res6 = await postWebhook(server, payloadOutbound, {
    "X-Webhook-Event": "whatsapp.message.received",
    "X-Webhook-Signature": sigOutbound,
    "X-Idempotency-Key": "key-outbound",
  });
  assert.equal(res6.status, 200, "Message sortant → 200 (ignoré)");

  // Test 7: message entrant valide (déjà testé, mais explicite)
  // Test 8: doublon → 200 (déjà traité)
  const res8 = await postWebhook(server, payloadValid, {
    "X-Webhook-Event": "whatsapp.message.received",
    "X-Webhook-Signature": sigValid,
    "X-Idempotency-Key": "key-test1", // même clé
  });
  assert.equal(res8.status, 200, "Doublon → 200 (déjà traité)");

  await new Promise((resolve) => server.close(resolve));

  console.log("OK : tests HTTP webhook");
}

// Suite de tests
(async () => {
  await testKapsoToInternal();
  await testIdempotency();
  await testWebhookHTTP();
  console.log("OK : tous les tests server passent");
})();

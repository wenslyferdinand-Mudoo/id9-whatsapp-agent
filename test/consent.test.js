import assert from "node:assert/strict";
import crypto from "node:crypto";
import http from "node:http";
process.env.DB_PATH = ":memory:";
process.env.PHONE_NUMBER_ID = "test-phone-number-id";
process.env.ANTHROPIC_API_KEY = "test";
const { resolveConsent } = await import("../src/consent.js");
const { getContactStatus, setContactStatus, mute, isMuted } = await import("../src/db.js");
const { createApp, _setHttpFetch } = await import("../src/server.js");
const { _setClient } = await import("../src/agent.js");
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

// Intégration webhook → process_ réel : le consentement ne doit jamais contourner
// le silence de 12 h du relais humain. sendText/markRead sont observés via _setHttpFetch.
const SECRET = "consent-test-secret";
const sign = (body) => crypto.createHmac("sha256", SECRET).update(body).digest("hex");

function waMessage(id, text, phone) {
  return {
    message: { id, type: "text", kapso: { direction: "inbound" }, text: { body: text }, from: phone },
    conversation: { phone_number: phone },
  };
}

async function postWebhook(server, payload) {
  const body = JSON.stringify(payload);
  return new Promise((resolve, reject) => {
    const req = http.request({
      method: "POST",
      hostname: "127.0.0.1",
      port: server.address().port,
      path: "/webhook",
      headers: {
        "Content-Type": "application/json",
        "Content-Length": Buffer.byteLength(body),
        "X-Webhook-Event": "whatsapp.message.received",
        "X-Webhook-Signature": sign(body),
      },
    }, (res) => {
      let responseBody = "";
      res.on("data", (chunk) => { responseBody += chunk; });
      res.on("end", () => resolve({ status: res.statusCode, body: responseBody }));
    });
    req.on("error", reject);
    req.write(body);
    req.end();
  });
}

async function testHandoffMuteConsent() {
  const sent = [];
  _setHttpFetch(async (_url, opts) => {
    sent.push(JSON.parse(opts.body));
    return { ok: true, status: 200, text: async () => "{}" };
  });
  _setClient({
    messages: {
      create: async () => ({
        stop_reason: "end_turn",
        content: [{ type: "text", text: "Reponse bot ID9" }],
      }),
    },
  });

  const jobs = [];
  // processMessage omis : createApp utilise le vrai process_.
  const app = createApp({
    WEBHOOK_SECRET: SECRET,
    enqueue: (_phone, job) => jobs.push(Promise.resolve().then(job)),
    logger: console,
  });
  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const drain = async () => { await Promise.all(jobs.splice(0)); };
  const textsTo = (phone, since) => sent.slice(since).filter((b) => b.type === "text" && b.to === phone);

  const phone = "50988888888";
  try {
    const say = async (id, text) => {
      const before = sent.length;
      const res = await postWebhook(server, waMessage(id, text, phone));
      assert.equal(res.status, 200);
      await drain();
      return before;
    };

    // Relais humain actif : un message ordinaire ne reçoit aucune réponse automatique.
    setContactStatus(phone, "active");
    mute(phone, 12);
    let mark = await say("hm-1", "Bonjour");
    assert.equal(textsTo(phone, mark).length, 0, "muet pendant le relais humain");

    // ID9 seul : le prompt part, mais le silence est préservé.
    mark = await say("hm-2", "ID9");
    assert.equal(getContactStatus(phone), "awaiting_consent");
    assert.ok(isMuted(phone), "ID9 ne doit pas lever le relais humain");
    assert.ok(textsTo(phone, mark).some((b) => /OUI/.test(b.text.body)), "prompt de consentement envoyé");

    // Message ordinaire pendant awaiting_consent : ignoré sans réponse.
    mark = await say("hm-3", "Bonjour");
    assert.equal(textsTo(phone, mark).length, 0);

    // OUI : activation et fin du silence (réactivation documentée ID9 → OUI).
    mark = await say("hm-4", "OUI");
    assert.equal(getContactStatus(phone), "active");
    assert.ok(!isMuted(phone), "OUI lève le silence après consentement explicite");
    assert.ok(textsTo(phone, mark).length > 0, "message d'activation envoyé");

    // Après activation, l'assistant répond de nouveau.
    mark = await say("hm-5", "Bonjour");
    assert.ok(textsTo(phone, mark).some((b) => b.text.body === "Reponse bot ID9"), "l'assistant répond après OUI");

    // Une image sans transcription reçoit une réponse contrôlée, sans appel IA.
    const image = waMessage("hm-image", "", phone);
    image.message.type = "image";
    delete image.message.text;
    mark = sent.length;
    const imageResponse = await postWebhook(server, image);
    assert.equal(imageResponse.status, 200);
    await drain();
    assert.ok(textsTo(phone, mark).some((b) => /message texte/.test(b.text.body)));

    // Un STOP prononcé est appliqué à partir de la transcription audio Kapso.
    const audio = waMessage("hm-audio-stop", "", phone);
    audio.message.type = "audio";
    audio.message.kapso.transcript = { text: "STOP" };
    mark = sent.length;
    const audioResponse = await postWebhook(server, audio);
    assert.equal(audioResponse.status, 200);
    await drain();
    assert.equal(getContactStatus(phone), "declined", "STOP vocal désactive le consentement");
    assert.ok(textsTo(phone, mark).some((b) => /ne vous répondra plus/.test(b.text.body)));

    // Réactivation explicite avant le scénario de relais suivant.
    await say("hm-reactivate-id9", "ID9");
    await say("hm-reactivate-yes", "OUI");

    // Nouveau relais + STOP : declined, silence préservé.
    mute(phone, 12);
    mark = await say("hm-6", "STOP");
    assert.equal(getContactStatus(phone), "declined");
    assert.ok(isMuted(phone), "STOP ne doit pas lever le relais humain");
    assert.ok(textsTo(phone, mark).length > 0, "message d'arrêt envoyé");

    // ID9 puis NON pendant un relais : declined, silence préservé.
    mark = await say("hm-7", "ID9");
    assert.equal(getContactStatus(phone), "awaiting_consent");
    assert.ok(isMuted(phone), "ID9 ne doit pas lever le relais humain");
    mark = await say("hm-8", "NON");
    assert.equal(getContactStatus(phone), "declined");
    assert.ok(isMuted(phone), "NON ne doit pas lever le relais humain");
  } finally {
    await new Promise((resolve) => server.close(resolve));
    _setHttpFetch(fetch);
  }
  console.log("OK : consentement et silence du relais humain");
}

await testHandoffMuteConsent();

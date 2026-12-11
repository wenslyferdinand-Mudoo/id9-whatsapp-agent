import assert from "node:assert/strict";
process.env.DB_PATH = ":memory:";
process.env.KAPSO_API_KEY = "synthetic-kapso-key";
process.env.WEBHOOK_SECRET = "synthetic-webhook-secret";
process.env.GROQ_API_KEY = "synthetic-groq-key";
process.env.LLM_PROVIDER = "groq";
process.env.PHONE_NUMBER_ID = "synthetic-phone-number-id";
process.env.PORT = "0";

const { startServer } = await import("../src/server.js");
const db = (await import("../src/db.js")).default;
const server = startServer();
await new Promise((resolve, reject) => {
  server.once("listening", resolve);
  server.once("error", reject);
});
await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
db.close();
console.log("OK : démarrage avec Groq comme fournisseur IA principal");

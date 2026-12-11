import { dueReminders, markReminded, markReminderFailed, MAX_REMINDER_ATTEMPTS } from "./booking.js";
import { getContactStatus } from "./db.js";

/** Envoie uniquement les rappels des contacts ayant donné leur consentement explicite. */
export async function sendDueReminders(sendRaw, {
  templateName = process.env.REMINDER_TEMPLATE,
  lang = process.env.REMINDER_LANG || "fr",
  getDue = dueReminders,
  getStatus = getContactStatus,
} = {}) {
  if (!templateName) return { sent: 0, skipped: 0, failed: 0 };

  const result = { sent: 0, skipped: 0, failed: 0 };
  for (const r of getDue()) {
    // Vérification au moment de l'envoi : un STOP/NON doit aussi bloquer les rappels déjà planifiés.
    if (getStatus(r.phone) !== "active") {
      result.skipped += 1;
      continue;
    }

    let ok = false;
    let err = "";
    try {
      ok = await sendRaw({
        to: r.phone,
        type: "template",
        template: {
          name: templateName,
          language: { code: lang },
          components: [
            {
              type: "body",
              parameters: [r.name || "client", r.jour, r.heure].map((text) => ({ type: "text", text })),
            },
          ],
        },
      });
    } catch (e) {
      err = e.message;
    }

    if (ok) {
      markReminded(r.id);
      result.sent += 1;
    } else {
      // Trois échecs maximum : un template rejeté ne doit pas être retenté indéfiniment.
      const attempts = markReminderFailed(r.id, err || "envoi échoué");
      result.failed += 1;
      console.warn(`Rappel #${r.id} en échec (${attempts}/${MAX_REMINDER_ATTEMPTS})${attempts >= MAX_REMINDER_ATTEMPTS ? " — abandonné" : ""} : ${err || "?"}`);
    }
  }
  return result;
}

/** Empêche deux cycles asynchrones identiques de se chevaucher dans une même instance. */
export function createSingleFlight(task) {
  let running = false;
  return async (...args) => {
    if (running) return false;
    running = true;
    try {
      await task(...args);
      return true;
    } finally {
      running = false;
    }
  };
}

/** Rappels J-1 par template WhatsApp (obligatoire hors fenêtre de 24 h). Actif si REMINDER_TEMPLATE est défini.
 *  Corps du template attendu : variables {{1}} = nom, {{2}} = jour, {{3}} = heure. */
export function startReminders(sendRaw, { intervalMs = 5 * 60e3 } = {}) {
  const name = process.env.REMINDER_TEMPLATE;
  if (!name) return;
  const lang = process.env.REMINDER_LANG || "fr";
  const tick = createSingleFlight(async () => {
    try {
      await sendDueReminders(sendRaw, { templateName: name, lang });
    } catch (e) {
      console.error("Rappels :", e.message);
    }
  });
  setInterval(tick, intervalMs).unref();
  tick();
  console.log(`Rappels activés (template ${name}, ${lang})`);
}

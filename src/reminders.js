import { dueReminders, markReminded } from "./booking.js";

/** Rappels J-1 par template WhatsApp (obligatoire hors fenêtre de 24 h). Actif si REMINDER_TEMPLATE est défini.
 *  Corps du template attendu : variables {{1}} = nom, {{2}} = jour, {{3}} = heure. */
export function startReminders(sendRaw, { intervalMs = 5 * 60e3 } = {}) {
  const name = process.env.REMINDER_TEMPLATE;
  if (!name) return;
  const lang = process.env.REMINDER_LANG || "fr";
  const tick = async () => {
    try {
      for (const r of dueReminders()) {
        const ok = await sendRaw({
          to: r.phone,
          type: "template",
          template: {
            name,
            language: { code: lang },
            components: [
              {
                type: "body",
                parameters: [r.name || "client", r.jour, r.heure].map((text) => ({ type: "text", text })),
              },
            ],
          },
        });
        if (ok) markReminded(r.id);
      }
    } catch (e) {
      console.error("Rappels :", e.message);
    }
  };
  setInterval(tick, intervalMs).unref();
  tick();
  console.log(`Rappels activés (template ${name}, ${lang})`);
}

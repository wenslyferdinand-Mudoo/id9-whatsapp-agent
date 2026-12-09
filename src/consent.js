const COMMANDS = Object.freeze({
  start: /^id9$/i,
  yes: /^oui$/i,
  no: /^(?:non|stop)$/i,
});

export function resolveConsent({ status = "inactive", text = "" } = {}) {
  const command = String(text).normalize("NFKC").trim();
  if (COMMANDS.start.test(command)) {
    return { status: "awaiting_consent", statusChanged: status !== "awaiting_consent", action: "prompt" };
  }
  if (status === "awaiting_consent") {
    if (COMMANDS.yes.test(command)) return { status: "active", statusChanged: true, action: "activated" };
    if (COMMANDS.no.test(command)) return { status: "declined", statusChanged: true, action: "declined" };
    return { status, statusChanged: false, action: "ignore" };
  }
  if (status === "active" && COMMANDS.no.test(command)) {
    return { status: "declined", statusChanged: true, action: "declined" };
  }
  if (status !== "active") return { status, statusChanged: false, action: "ignore" };
  return { status: "active", statusChanged: false, action: "continue" };
}

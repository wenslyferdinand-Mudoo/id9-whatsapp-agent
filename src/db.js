import Database from "better-sqlite3";

const db = new Database(process.env.DB_PATH || "data.db");
db.pragma("journal_mode = WAL");
db.exec(`
create table if not exists appointments(
  id integer primary key autoincrement,
  phone text not null,
  name text,
  service text not null,
  start_utc text not null,
  end_utc text not null,
  status text not null default 'confirmed',
  created_at text default current_timestamp
);
-- empêche deux rendez-vous confirmés sur le même créneau
create unique index if not exists uniq_slot on appointments(start_utc) where status='confirmed';
create table if not exists settings(key text primary key, value text not null);
create table if not exists muted(phone text primary key, until_utc text not null);
create table if not exists contact_consent(
  phone text primary key,
  status text not null check(status in ('inactive','awaiting_consent','active','declined')),
  updated_at text not null default current_timestamp
);
create table if not exists seen_messages(wa_id text primary key, created_at text default current_timestamp);
create table if not exists history(phone text primary key, json text not null, updated_at text default current_timestamp);
create table if not exists quote_requests(
  id integer primary key autoincrement,
  phone text not null,
  service text not null,
  status text not null default 'collecting',
  fields json not null default '{}',
  email text,
  fields_version integer not null default 0,
  confirmed_version integer,
  confirmed_at text,
  created_at text default current_timestamp,
  updated_at text default current_timestamp,
  submitted_at text
);
-- une seule demande active (collecting ou completed) par client
create unique index if not exists uniq_active_quote on quote_requests(phone) where status in ('collecting','completed');
create table if not exists notify_log(
  id integer primary key autoincrement,
  phone text not null,
  kind text not null,
  signature text not null,
  body text not null,
  status text not null default 'pending',
  attempts integer not null default 0,
  last_error text,
  created_at text default current_timestamp,
  sending_at text,
  sent_at text
);
-- une notification quote_submitted par demande (signature = 'quote:'+id)
create unique index if not exists uniq_quote_notif on notify_log(kind, signature) where kind='quote_submitted';
create index if not exists idx_notify_pending on notify_log(status, created_at);
`);

// migrations douces pour une base créée avant les rappels (colonnes ajoutées sans perte)
const apptCols = db.prepare("pragma table_info(appointments)").all().map((c) => c.name);
for (const [col, ddl] of [
  ["reminder_sent", "alter table appointments add column reminder_sent integer not null default 0"],
  ["reminder_attempts", "alter table appointments add column reminder_attempts integer not null default 0"],
  ["reminder_last_error", "alter table appointments add column reminder_last_error text"],
]) {
  if (!apptCols.includes(col)) db.exec(ddl);
}

// Migration douce : horodatage du claim, distinct de la création de la notification.
const notifyCols = db.prepare("pragma table_info(notify_log)").all().map((c) => c.name);
if (!notifyCols.includes("sending_at")) db.exec("alter table notify_log add column sending_at text");
// Accorder une fenêtre complète aux envois déjà en cours lors de cette migration.
db.prepare("update notify_log set sending_at=current_timestamp where status='sending' and sending_at is null").run();

export const mute = (phone, hours) =>
  db.prepare("insert into muted(phone,until_utc) values(?,?) on conflict(phone) do update set until_utc=excluded.until_utc")
    .run(phone, new Date(Date.now() + hours * 3600e3).toISOString());
export const unmute = (phone) => db.prepare("delete from muted where phone=?").run(phone);
export const isMuted = (phone) => {
  const r = db.prepare("select until_utc from muted where phone=?").get(phone);
  return !!r && r.until_utc > new Date().toISOString();
};

export const seen = (id) =>
  db.prepare("insert or ignore into seen_messages(wa_id) values (?)").run(id).changes === 0;

// Le contexte conversationnel fourni au LLM expire après 24 h d'inactivité.
// La ligne history est CONSERVÉE en base (données commerciales intactes) :
// seul le contenu n'est plus injecté dans les prompts, ce qui empêche la
// réutilisation d'anciens créneaux/devis devenus obsolètes.
const HISTORY_TTL_HOURS = 24;
export const loadHistory = (phone) => {
  const r = db
    .prepare("select json from history where phone=? and updated_at > datetime('now', ?)")
    .get(phone, `-${HISTORY_TTL_HOURS} hours`);
  return r ? JSON.parse(r.json) : [];
};
export const saveHistory = (phone, msgs) =>
  db.prepare(
    "insert into history(phone,json) values(?,?) on conflict(phone) do update set json=excluded.json, updated_at=current_timestamp"
  ).run(phone, JSON.stringify(msgs.slice(-20)));

export default db;

export const getSetting = (k) => db.prepare("select value from settings where key=?").get(k)?.value;
export const setSetting = (k, v) =>
  db.prepare("insert into settings(key,value) values(?,?) on conflict(key) do update set value=excluded.value").run(k, v);


const CONTACT_STATUSES = new Set(["inactive", "awaiting_consent", "active", "declined"]);
export const getContactStatus = (phone) =>
  db.prepare("select status from contact_consent where phone=?").get(phone)?.status ?? "inactive";
export const setContactStatus = (phone, status) => {
  if (!CONTACT_STATUSES.has(status)) throw new Error("Statut de consentement invalide.");
  return db.prepare(
    "insert into contact_consent(phone,status,updated_at) values(?,?,current_timestamp) " +
    "on conflict(phone) do update set status=excluded.status, updated_at=current_timestamp"
  ).run(phone, status);
};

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
create table if not exists seen_messages(wa_id text primary key, created_at text default current_timestamp);
create table if not exists history(phone text primary key, json text not null, updated_at text default current_timestamp);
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

export const loadHistory = (phone) => {
  const r = db.prepare("select json from history where phone=?").get(phone);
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

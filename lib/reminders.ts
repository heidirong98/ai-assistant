import { createHash } from "node:crypto";
import type { DatabaseSync } from "node:sqlite";
import type { PushSubscription, VapidKeys } from "web-push";

export function subscription(value: unknown): PushSubscription | null {
  const item = value as PushSubscription | null;
  if (
    !item ||
    typeof item.endpoint !== "string" ||
    item.endpoint.length > 2048 ||
    !/^https:\/\/(?:web\.push\.apple\.com|fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com)\/[A-Za-z0-9_:/=-]+$/.test(
      item.endpoint,
    )
  )
    return null;
  const { p256dh, auth } = item.keys ?? {};
  if (
    typeof p256dh !== "string" ||
    typeof auth !== "string" ||
    !/^B[\w-]{86}$/.test(p256dh) ||
    !/^[-\w]{22}$/.test(auth)
  )
    return null;
  return { endpoint: item.endpoint, keys: { p256dh, auth } };
}
const hash = (token: string) =>
  createHash("sha256").update(token).digest("hex");
export function reminderStore(db: DatabaseSync) {
  db.exec(`
  CREATE TABLE IF NOT EXISTS push_keys(id INTEGER PRIMARY KEY CHECK(id=1), public TEXT, private TEXT);
  CREATE TABLE IF NOT EXISTS push_devices(
    endpoint TEXT PRIMARY KEY, data TEXT NOT NULL, at TEXT NOT NULL,
    last_day TEXT NOT NULL DEFAULT '', session TEXT UNIQUE NOT NULL
  );
  CREATE TRIGGER IF NOT EXISTS revoke_push AFTER DELETE ON sessions BEGIN
    DELETE FROM push_devices WHERE session=OLD.token_hash;
  END;
  `);
  return {
    keys(generate: () => VapidKeys) {
      const get = () =>
        db
          .prepare(
            "SELECT public AS publicKey, private AS privateKey FROM push_keys",
          )
          .get() as VapidKeys | undefined;
      const current = get();
      if (current) return current;
      const pair = generate();
      db.prepare("INSERT OR IGNORE INTO push_keys VALUES(1,?,?)").run(
        pair.publicKey,
        pair.privateKey,
      );
      return get()!;
    },
    setting(token: string) {
      return db
        .prepare("SELECT at FROM push_devices WHERE session=?")
        .get(hash(token))?.at as string | undefined;
    },
    enable(token: string, sub: PushSubscription, at: string) {
      const key = hash(token);
      db.prepare(
        "DELETE FROM push_devices WHERE session=? AND endpoint<>?",
      ).run(key, sub.endpoint);
      db.prepare(
        `INSERT INTO push_devices(endpoint,data,at,session) VALUES(?,?,?,?)
        ON CONFLICT(endpoint) DO UPDATE SET data=excluded.data,at=excluded.at,session=excluded.session`,
      ).run(sub.endpoint, JSON.stringify(sub), at, key);
    },
    disable(token: string) {
      db.prepare("DELETE FROM push_devices WHERE session=?").run(hash(token));
    },
    async deliver(
      now: Date,
      send: (sub: PushSubscription) => Promise<unknown>,
    ) {
      const clock = now.toLocaleTimeString("en-GB", {
        timeZone: "Asia/Shanghai",
        hour12: false,
        hour: "2-digit",
        minute: "2-digit",
      });
      const day = now.toLocaleDateString("sv-SE", {
        timeZone: "Asia/Shanghai",
      });
      const rows = db
        .prepare(
          `SELECT data,session FROM push_devices JOIN sessions ON session=token_hash
        WHERE expires_ms>? AND at=? AND last_day<>?`,
        )
        .all(now.getTime(), clock, day);
      for (const row of rows) {
        // Claim before network I/O. Do not duplicate a reminder after a restart.
        const result = db
          .prepare(
            "UPDATE push_devices SET last_day=? WHERE session=? AND last_day<>? AND at=?",
          )
          .run(day, row.session, day, clock);
        if (!result.changes) continue;
        try {
          await send(JSON.parse(String(row.data)));
        } catch (e) {
          if (
            [404, 410].includes((e as { statusCode?: number })?.statusCode ?? 0)
          )
            db.prepare(
              "DELETE FROM push_devices WHERE session=? AND data=?",
            ).run(row.session, row.data);
          else console.warn("知行提醒发送失败，今天不再重复发送");
        }
      }
    },
  };
}

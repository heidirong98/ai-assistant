import { readingStore } from "./reading-store";
import { DatabaseSync } from "node:sqlite";
import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { initial, type State } from "./state";
import { accountStore } from "./auth";
import { openInbox } from "./inbox";
import { reminderStore } from "./reminders";
import { growthStore } from "./growth";
export function openStore(path: string, now: () => number = Date.now) {
  if (path !== ":memory:")
    mkdirSync(dirname(path), { recursive: true, mode: 0o700 });
  const db = new DatabaseSync(path);
  db.exec(
    "PRAGMA busy_timeout=4000; CREATE TABLE IF NOT EXISTS workspace(id INTEGER PRIMARY KEY,rev INTEGER,body TEXT)",
  );
  db.prepare("INSERT OR IGNORE INTO workspace VALUES (1,0,?)").run(
    JSON.stringify(initial),
  );
  const auth = accountStore(db, now);
  const inbox = openInbox(db);
  function read(): State {
    return inbox.merge(
      JSON.parse(
        db.prepare("SELECT body FROM workspace WHERE id=1").get()!
          .body as string,
      ) as State,
    );
  }
  const growth = growthStore(db, read, now);
  return {
    auth,
    inbox,
    readings: readingStore(db, read, now),
    reminders: reminderStore(db),
    growth,
    read,
    // Check the workspace and pending phone captures together, without
    // deserializing the entire library between model and tool calls.
    isCurrent(state: State) {
      const row = db
        .prepare(
          `SELECT rev,
        (SELECT id FROM inbox WHERE note IS NOT NULL ORDER BY seq DESC LIMIT 1) AS cursor
        FROM workspace WHERE id=1`,
        )
        .get();
      return (
        row?.rev === state.rev &&
        (row.cursor ?? undefined) === state.inboxCursor
      );
    },
    write(s: State) {
      const { inboxCursor, ...snapshot } = s;
      db.exec("BEGIN IMMEDIATE");
      try {
        const saved =
          db
            .prepare(
              "UPDATE workspace SET rev=rev+1,body=? WHERE id=1 AND rev=?",
            )
            .run(JSON.stringify({ ...snapshot, rev: s.rev + 1 }), s.rev)
            .changes === 1;
        if (saved && inboxCursor) inbox.acknowledge(inboxCursor);
        if (saved) growth.prune();
        db.exec("COMMIT");
        return saved;
      } catch (error) {
        db.exec("ROLLBACK");
        throw error;
      }
    },
    close() {
      db.close();
    },
  };
}
let db: ReturnType<typeof openStore> | undefined;
export const store = () =>
  (db ??= openStore(process.env.ZHIXING_DB || "data/zhixing.db"));

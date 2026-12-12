import { DatabaseSync } from "node:sqlite";
import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { initial, type State } from "./state";
import { accountStore } from "./auth";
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
  return {
    auth: accountStore(db, now),
    read(): State {
      return JSON.parse(
        db.prepare("SELECT body FROM workspace WHERE id=1").get()!
          .body as string,
      );
    },
    write(s: State) {
      return (
        db
          .prepare("UPDATE workspace SET rev=rev+1,body=? WHERE id=1 AND rev=?")
          .run(JSON.stringify({ ...s, rev: s.rev + 1 }), s.rev).changes === 1
      );
    },
    close() {
      db.close();
    },
  };
}
let db: ReturnType<typeof openStore> | undefined;
export const store = () =>
  (db ??= openStore(process.env.ZHIXING_DB || "data/zhixing.db"));

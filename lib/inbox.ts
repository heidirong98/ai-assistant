import type { DatabaseSync } from "node:sqlite";
import { createHash, randomBytes } from "node:crypto";
import type { Note, State } from "./state";

const digest = (s: string) => createHash("sha256").update(s).digest("hex");
export function openInbox(db: DatabaseSync) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS inbox(
      seq INTEGER PRIMARY KEY AUTOINCREMENT, id TEXT NOT NULL UNIQUE, fingerprint TEXT NOT NULL, note TEXT
    );
    CREATE INDEX IF NOT EXISTS pending_notes ON inbox(seq) WHERE note IS NOT NULL;
    CREATE TABLE IF NOT EXISTS sync_device(id INTEGER PRIMARY KEY CHECK(id=1), digest TEXT NOT NULL);
    CREATE TRIGGER IF NOT EXISTS revoke_sync AFTER UPDATE OF digest ON owner BEGIN DELETE FROM sync_device; END;
  `);
  return {
    append(note: Note) {
      const json = JSON.stringify(note);
      // A second Mac scan can supply a newer timestamp for the same selected line.
      const source =
        note.source === "自选摘要" && note.signal === "困境"
          ? "Mac · 自选摘要"
          : note.source;
      const fingerprint = digest(
        JSON.stringify([
          note.body,
          note.kind,
          source,
          note.followUpId,
          ...(note.study ? [note.study] : []),
        ]),
      );
      const added = db
        .prepare(
          "INSERT OR IGNORE INTO inbox(id,fingerprint,note) VALUES(?,?,?)",
        )
        .run(note.id, fingerprint, json);
      if (added.changes) return "created";
      return db.prepare("SELECT fingerprint FROM inbox WHERE id=?").get(note.id)
        ?.fingerprint === fingerprint
        ? "duplicate"
        : "conflict";
    },
    importRows(notes: Note[]) {
      db.exec("BEGIN IMMEDIATE");
      try {
        let created = 0;
        for (const note of notes) {
          const result = this.append(note);
          if (result === "conflict") {
            db.exec("ROLLBACK");
            return null;
          }
          if (result === "created") created++;
        }
        db.exec("COMMIT");
        return { created, duplicates: notes.length - created };
      } catch (e) {
        db.exec("ROLLBACK");
        throw e;
      }
    },
    // A desktop editor only acknowledges the entries in its own snapshot.
    merge(state: State) {
      const pending = db
        .prepare(
          "SELECT id,note FROM inbox WHERE note IS NOT NULL ORDER BY seq DESC",
        )
        .all();
      if (pending.length) {
        state.inboxCursor = String(pending[0].id);
        const existing = new Set(state.notes.map((n) => n.id));
        const fresh = pending
          .filter((row) => !existing.has(String(row.id)))
          .map((row) => JSON.parse(String(row.note)) as Note);
        state.notes = [...fresh, ...state.notes].sort(
          (a, b) => b.time - a.time,
        );
      }
      return state;
    },
    acknowledge(cursor: string) {
      db.prepare(
        "UPDATE inbox SET note=NULL WHERE seq<=(SELECT seq FROM inbox WHERE id=?) AND note IS NOT NULL",
      ).run(cursor);
    },
    pair() {
      const token = randomBytes(32).toString("hex");
      db.prepare("INSERT OR REPLACE INTO sync_device VALUES(1,?)").run(
        digest(token),
      );
      return token;
    },
    paired() {
      return !!db.prepare("SELECT id FROM sync_device").get();
    },
    revoke() {
      db.exec("DELETE FROM sync_device");
    },
    permits(token: string) {
      return (
        /^[a-f0-9]{64}$/.test(token) &&
        !!db
          .prepare("SELECT id FROM sync_device WHERE digest=?")
          .get(digest(token))
      );
    },
  };
}

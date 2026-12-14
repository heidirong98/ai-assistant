import type { DatabaseSync } from "node:sqlite";
import { articles, type Article } from "./content";
import { guides, type Feed } from "./reading-catalog";
import { downloadFeed, sources } from "./reading-feeds";
import { beijingDay } from "./reflections.mjs";
import type { State } from "./state";

// The book has a single owner. Feed refresh and impressions never rewrite the
// workspace snapshot, mark anything read, or invalidate a draft on another tab.
export function readingStore(
  db: DatabaseSync,
  read: () => State,
  now: () => number,
  load = downloadFeed,
) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS reading_source(site TEXT PRIMARY KEY, updated TEXT, attempted INTEGER);
    CREATE TABLE IF NOT EXISTS reading_item(title TEXT PRIMARY KEY, url TEXT UNIQUE, body TEXT, fetched INTEGER);
    CREATE TABLE IF NOT EXISTS reading_seen(title TEXT PRIMARY KEY, time INTEGER);
  `);
  const known = db.prepare("SELECT 1 FROM reading_item WHERE title=?");
  const info = db.prepare(
    "SELECT updated,attempted FROM reading_source WHERE site=?",
  );
  // Refresh the selection metadata on existing URLs, preserving title-based
  // bookmarks even when an upstream headline changes.
  const save = db.prepare(`INSERT OR IGNORE INTO reading_item VALUES(?,?,?,?)
    ON CONFLICT(url) DO UPDATE SET fetched=excluded.fetched,
    body=json_set(excluded.body,'$.title',reading_item.title)`);
  const mark = db.prepare("INSERT OR REPLACE INTO reading_seen VALUES(?,?)");
  const dayMs = 86400000;
  function has(title: string, state: State) {
    return (
      articles.some((a) => a.title === title) ||
      guides.some((a) => a.title === title) ||
      state.library?.some((a) => a.title === title) ||
      !!known.get(title)
    );
  }
  function prune(time: number) {
    const s = read();
    const keep = new Set([
      ...s.read,
      ...s.stars,
      ...s.notes.map((n) => n.source),
    ]);
    const remove = db.prepare("DELETE FROM reading_item WHERE title=?");
    for (const { title } of db
      .prepare("SELECT title FROM reading_item WHERE fetched<?")
      .all(time - 7 * dayMs)) {
      if (!keep.has(String(title))) remove.run(title);
    }
    db.prepare("DELETE FROM reading_seen WHERE time<?").run(time - 7 * dayMs);
  }
  let pending: Promise<void> | undefined;
  async function update(time: number, retry: boolean) {
    const day = beijingDay(new Date(time));
    await Promise.all(
      sources.map(async (source) => {
        const { site } = source;
        const old = info.get(site);
        if (
          (old?.updated === day &&
            time - Number(old.attempted) < 4 * 3600000) ||
          (old &&
            !retry &&
            beijingDay(new Date(Number(old.attempted))) === day &&
            time - Number(old.attempted) < 15 * 60000)
        )
          return;
        const items = await load(source, time).catch(() => null);
        // A successful check may legitimately find nothing worth adding.
        if (!items) {
          db.prepare(
            "INSERT INTO reading_source VALUES(?,'',?) ON CONFLICT(site) DO UPDATE SET attempted=excluded.attempted, updated=CASE WHEN reading_source.updated=? THEN '' ELSE reading_source.updated END",
          ).run(site, time, day);
          return;
        }
        db.exec("BEGIN IMMEDIATE");
        try {
          for (const a of items) {
            const url = a.origin!.url;
            save.run(a.title, url, JSON.stringify(a), time);
          }
          db.prepare("INSERT OR REPLACE INTO reading_source VALUES(?,?,?)").run(
            site,
            day,
            time,
          );
          db.exec("COMMIT");
        } catch (e) {
          db.exec("ROLLBACK");
          throw e;
        }
      }),
    );
    prune(time);
  }
  return {
    has,
    seen(titles: unknown) {
      if (!Array.isArray(titles) || !titles.length || titles.length > 3)
        return false;
      const s = read();
      if (
        !titles.every(
          (t) => typeof t === "string" && t.length <= 128 && has(t, s),
        )
      )
        return false;
      const time = now();
      for (const title of titles) mark.run(title, time);
      return true;
    },
    async feed(retry: boolean, online = true): Promise<Feed> {
      const time = now();
      if (online) {
        pending ??= update(time, retry).finally(() => {
          pending = undefined;
        });
        await pending;
      }
      return {
        sources: online
          ? sources.map(({ site }) => ({
              site,
              updated: String(info.get(site)?.updated ?? ""),
            }))
          : [],
        items: db
          .prepare("SELECT body FROM reading_item ORDER BY fetched DESC, title")
          .all()
          .map((row) => JSON.parse(String(row.body)) as Article),
        seen: db
          .prepare(
            "SELECT title FROM reading_seen WHERE time>=? ORDER BY time DESC",
          )
          .all(time - 7 * dayMs)
          .map((row) => String(row.title)),
      };
    },
  };
}

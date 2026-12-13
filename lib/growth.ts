import { createHash, randomUUID } from "node:crypto";
import type { DatabaseSync } from "node:sqlite";
import { complete, ModelError, type modelStore } from "./model";
import { beijingDay } from "./reflections.mjs";
import { followups } from "./followups";
import { morningFor } from "./growth-schedule";
import {
  recapStore,
  recapContext,
  type GrowthRecap,
  type RecapSource,
} from "./growth-recaps";
import {
  growthPrompt,
  practiceRefs,
  summary,
  type GrowthDay,
  type Practice,
} from "./growth-prompt";
import { chatId, promptSources, retrieve } from "./knowledge";
import type { Note, State } from "./state";

type Models = ReturnType<typeof modelStore>;
type Settings = {
  rev: number;
  goal: string;
  version: string;
  claim: string;
  lease: number;
  failedDay: string;
  error: string;
  attemptDay: string;
  attempts: number;
};
type Saved = GrowthDay & {
  input: string;
  feedback?: string | string[];
  reviewed?: RecapSource[];
  modelVersion?: string;
  revisions?: number; // pre-calendar records
  reviews: number;
};
export type GrowthView = {
  rev: number;
  goal: string;
  enabled: boolean;
  status:
    | "off"
    | "authorize"
    | "scheduled"
    | "pending"
    | "working"
    | "ready"
    | "error"
    | "tomorrow";
  error?: string;
  today?: GrowthDay;
  history: GrowthDay[];
  recaps: GrowthRecap[];
  hasMore: boolean;
};
const hash = (v: unknown) =>
  createHash("sha256").update(JSON.stringify(v)).digest("hex");
const maxAttempts = 3;

// A change to a title, reading state or unrelated note is not a new result.
export function feedbackText(n: Note) {
  if (
    n.followUpId &&
    (n.kind === "复盘" ||
      (n.kind === "随想" && n.followUpId.startsWith("growth:")))
  )
    return JSON.stringify([n.followUpId, n.kind, n.body.trim()]);
  return n.outcome?.trim() || "";
}

export function newFeedback(before: Note[], after: Note[]) {
  const earlier = new Map(before.map((n) => [n.id, feedbackText(n)]));
  return after.some((n) => {
    const text = feedbackText(n);
    return !!text && text !== earlier.get(n.id);
  });
}

function inputHash(state: State, version: string) {
  const { themes, focus, notes, library, chat, read, stars, done, plan } =
    state;
  return hash([
    version,
    themes,
    focus,
    notes,
    library,
    chat,
    read,
    stars,
    done,
    plan,
  ]);
}
function visible({
  input,
  feedback,
  reviewed,
  modelVersion,
  revisions,
  reviews,
  ...entry
}: Saved): GrowthDay {
  return entry;
}

export function growthStore(
  db: DatabaseSync,
  read: () => State,
  now: () => number,
) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS growth_settings(
      id INTEGER PRIMARY KEY CHECK(id=1),rev INTEGER NOT NULL DEFAULT 0,
      goal TEXT NOT NULL DEFAULT '', version TEXT NOT NULL DEFAULT '',
      claim TEXT NOT NULL DEFAULT '', lease INTEGER NOT NULL DEFAULT 0,
      failedDay TEXT NOT NULL DEFAULT '', error TEXT NOT NULL DEFAULT '',
      attemptDay TEXT NOT NULL DEFAULT '', attempts INTEGER NOT NULL DEFAULT 0
    );
    INSERT OR IGNORE INTO growth_settings(id) VALUES(1);
    CREATE TABLE IF NOT EXISTS growth_days(day TEXT PRIMARY KEY, body TEXT NOT NULL);
  `);
  const settings = () =>
    db.prepare("SELECT * FROM growth_settings WHERE id=1").get() as Settings;
  const recaps = recapStore(db);
  const today = () => beijingDay(new Date(now()));
  const stale = () => new ModelError("目标或模型已变更，请刷新后重试。", 409);
  function configured(models: Models, cfg: Settings) {
    if (!cfg.version) return false;
    const info = models.info();
    return info.enabled && cfg.version === info.version;
  }
  function disconnect() {
    db.exec(
      "UPDATE growth_settings SET rev=rev+1,version='',claim='',lease=0,failedDay='',error='' WHERE id=1 AND version<>''",
    );
  }
  function configure(data: Record<string, unknown>, models: Models) {
    const old = settings();
    if (data.rev !== old.rev) throw stale();
    let goal = old.goal,
      version = "";
    const { action } = data;
    if (action === "enable" || action === "goal") {
      if (
        typeof data.goal !== "string" ||
        !data.goal.trim() ||
        data.goal.length > 500
      )
        throw new ModelError("请写下 500 字以内的长期目标。");
      goal = data.goal.trim();
      if (action === "enable") {
        if (data.consent !== true)
          throw new ModelError("请确认自动使用书房资料的范围。");
        const info = models.info();
        if (!info.enabled || data.modelVersion !== info.version) throw stale();
        version = info.version;
      }
    } else if (action === "retry") {
      if (
        !configured(models, old) ||
        old.version !== data.modelVersion ||
        inspect(models).view.status !== "error"
      )
        throw stale();
      version = old.version;
    } else if (action === "reset") goal = "";
    else if (action !== "pause") throw new ModelError("未知的成长设置操作。");
    db.exec("BEGIN IMMEDIATE");
    try {
      if (
        !db
          .prepare(
            `UPDATE growth_settings SET rev=rev+1,goal=?,version=?,claim='',lease=0,failedDay='',error='' WHERE id=1 AND rev=?`,
          )
          .run(goal, version, old.rev).changes
      )
        throw stale();
      if (action === "reset")
        db.exec("DELETE FROM growth_days; DELETE FROM growth_recaps");
      if (action === "enable" || action === "reset" || action === "retry") {
        // Explicit activation is durable even before the first morning wake-up.
        db.prepare(
          "UPDATE growth_settings SET attemptDay=?,attempts=? WHERE id=1",
        ).run(
          today(),
          action === "retry" ? Math.min(old.attempts, maxAttempts - 1) : 0,
        );
      }
      db.exec("COMMIT");
    } catch (error) {
      db.exec("ROLLBACK");
      throw error;
    }
  }
  function entries(
    day: string,
    limit: number,
    goal: string | null = null,
    before: string | null = null,
  ) {
    return db
      .prepare(
        `SELECT body FROM growth_days WHERE day<=?
          AND (? IS NULL OR json_extract(body,'$.goal')=?)
          AND (? IS NULL OR day<?) ORDER BY day DESC LIMIT ?`,
      )
      .all(day, goal, goal, before, before, limit)
      .map((row) => JSON.parse(String(row.body)) as Saved);
  }
  // A phone can sync an older result after a newer one. Compare the actual
  // feedback, not the note timestamp, order, title or unrelated edits.
  function practiceFor(
    state: State,
    goal: string,
    day: string,
    current?: Saved,
  ) {
    const seen = Array.isArray(current?.feedback)
      ? new Set(current.feedback)
      : undefined;
    const feedback: string[] = [];
    const byNote = new Map(state.notes.map((n) => [n.id, n]));
    const tasks = new Set(
      followups(state.notes)
        .filter((t) => t.done)
        .map((t) => t.note.id),
    );
    const notes = state.notes
      .filter((n) => feedbackText(n))
      .sort((a, b) => b.time - a.time);
    const candidates: { item: Practice; fresh: boolean }[] = [];
    const actions = notes.some((n) => n.followUpId?.startsWith("growth:"))
      ? db
          .prepare(
            `
      SELECT day, json_extract(body,'$.id') AS id, json_extract(body,'$.action') AS action,
        json_extract(body,'$.verify') AS verify
      FROM growth_days WHERE day<=? AND json_extract(body,'$.goal')=?
      `,
          )
          .all(day, goal)
      : [];
    const byId = new Map(actions.map((row) => [row.id, row]));
    for (const n of notes) {
      const note = "note:" + n.id;
      let item: Practice;
      if (n.followUpId?.startsWith("growth:")) {
        const row = byId.get(n.followUpId);
        if (!row) continue;
        item = {
          note,
          kind: n.kind === "复盘" ? "实践结果" : "本人纠正",
          day: String(row.day),
          action: String(row.action),
          verify: String(row.verify),
        };
      } else {
        const original = n.followUpId ? byNote.get(n.followUpId) : n;
        if (!original) continue;
        const agent = original.id.startsWith("agent:");
        if (agent && !tasks.has(original.id)) continue;
        item = {
          note,
          kind: agent ? "跟进结果" : "手记结果",
          day: beijingDay(new Date(original.createdAt ?? original.time)),
          action: original.body.slice(0, 320),
          verify: original.hypothesis?.slice(0, 320) ?? "",
        };
      }
      const key = hash([n.id, feedbackText(n)]);
      feedback.push(key);
      // Previous releases stored a single incompatible digest. Keep their
      // action until a new feedback event or the next scheduled morning.
      const fresh = seen
        ? !seen.has(key)
        : !!current && n.time > current.updatedAt;
      candidates.push({ item, fresh });
    }
    const selected = new Map<Practice["kind"], Practice>();
    for (const { item } of candidates.sort(
      (a, b) => Number(b.fresh) - Number(a.fresh),
    )) {
      if (!selected.has(item.kind)) selected.set(item.kind, item);
    }
    return {
      practice: [...selected.values()],
      feedback,
      review: !!candidates[0]?.fresh,
    };
  }
  function inspect(
    models: Models,
    todayOnly = false,
    before = "",
    includeRecaps = !todayOnly,
  ) {
    const cfg = settings(),
      day = today(),
      enabled = configured(models, cfg);
    const recent = entries(day, todayOnly || before ? 1 : 9);
    const current = recent[0]?.day === day ? recent.shift() : undefined;
    const history = todayOnly
      ? []
      : before
        ? entries(day, 8, null, before < day ? before : day)
        : recent;
    const existing = current?.goal === cfg.goal ? current : undefined;
    const view: GrowthView = {
      rev: cfg.rev,
      goal: todayOnly && !enabled ? "" : cfg.goal,
      enabled,
      status: cfg.version ? "authorize" : "off",
      today: todayOnly && !enabled ? undefined : existing && visible(existing),
      history: history.slice(0, 7).map(visible),
      recaps:
        enabled && includeRecaps
          ? recaps.recent(cfg.goal, todayOnly ? 1 : 4)
          : [],
      hasMore: history.length > 7,
    };
    if (!enabled) return { view };
    if (cfg.lease > now())
      return { view: { ...view, status: "working" as const } };
    if (cfg.failedDay === day)
      return { view: { ...view, status: "error" as const, error: cfg.error } };
    if (!existing && cfg.attemptDay !== day && now() < morningFor(day))
      return { view: { ...view, status: "scheduled" as const } };
    const state = read();
    const { practice, feedback, review } = practiceFor(
      state,
      cfg.goal,
      day,
      existing,
    );
    const switched =
      existing?.modelVersion && existing.modelVersion !== cfg.version;
    if (existing && !review && !switched)
      return { view: { ...view, status: "ready" as const } };
    if (cfg.attemptDay === day && cfg.attempts >= maxAttempts) {
      if (existing) return { view: { ...view, status: "tomorrow" as const } };
      return {
        view: {
          ...view,
          status: "error" as const,
          error:
            "资料在分析期间发生变化。已暂停今天的自动尝试，重试会再次调用模型。",
        },
      };
    }
    if (existing && review && !switched && existing.reviews >= 2)
      return { view: { ...view, status: "tomorrow" as const } };
    return {
      view: { ...view, status: "pending" as const },
      work: {
        cfg,
        day,
        state,
        existing,
        review,
        practice,
        feedback,
      },
    };
  }
  async function run(models: Models, generate = complete) {
    const cfgNow = settings();
    if (!cfgNow.version || cfgNow.failedDay === today()) return;
    if (cfgNow.lease > now()) return cfgNow.lease;
    if (!configured(models, cfgNow)) {
      disconnect();
      return;
    }
    const { work } = inspect(models, true);
    if (!work) return;
    const { cfg, day, state, existing, review, practice, feedback } = work;
    const input = inputHash(state, cfg.version);
    const claim = randomUUID();
    if (
      !db
        .prepare(
          `UPDATE growth_settings SET claim=?,lease=?,
        attempts=CASE WHEN attemptDay=? THEN attempts+1 ELSE 1 END,attemptDay=?
        WHERE id=1 AND rev=? AND lease<=? AND (attemptDay<>? OR attempts<?)`,
        )
        .run(claim, now() + 90000, day, day, cfg.rev, now(), day, maxAttempts)
        .changes
    )
      return;
    try {
      const connection = models.active(cfg.version);
      if (!connection) return;
      // A month's last morning may still need the preceding calendar month.
      // Only the requested period slices and seven recent days enter the prompt.
      const history = entries(day, existing ? 7 : 62, cfg.goal, day);
      const windows = existing
        ? []
        : recaps.pending(day, cfg.goal, history, state);
      const prompt = growthPrompt(
        state,
        cfg.goal,
        day,
        history.slice(0, 7),
        existing,
        practice,
        review,
        windows,
        recaps.recent(cfg.goal),
      );
      const raw = await generate(connection, prompt.messages);
      if (
        !configured(models, cfg) ||
        settings().claim !== claim ||
        today() !== day
      )
        return;
      if (input !== inputHash(read(), cfg.version)) return now() + 1500;
      const { judgment, reports } = prompt.parse(raw);
      const reviewed = existing?.reviewed?.slice() ?? [];
      if (review) {
        const { note, kind, day: originalDay } = practice[0];
        if (!reviewed.some((item) => item.note === note))
          reviewed.push({ note, kind, day: originalDay });
      }
      const entry: Saved = {
        ...judgment,
        id: existing?.id ?? "growth:" + randomUUID(),
        day,
        goal: cfg.goal,
        updatedAt: now(),
        previous: (existing || history[0])?.understanding,
        input,
        feedback,
        reviewed,
        modelVersion: cfg.version,
        reviews: (existing?.reviews ?? 0) + Number(review),
      };
      db.exec("BEGIN IMMEDIATE");
      try {
        const saved = db
          .prepare(
            `INSERT OR REPLACE INTO growth_days(day,body)
          SELECT ?,? FROM growth_settings WHERE id=1 AND claim=?`,
          )
          .run(day, JSON.stringify(entry), claim);
        if (saved.changes) {
          // Only today's snapshot needs a list of seen feedback fingerprints.
          if (!existing)
            db.prepare(
              `UPDATE growth_days SET body=json_remove(body,'$.feedback')
            WHERE day=(SELECT max(day) FROM growth_days WHERE day<?)`,
            ).run(day);
          for (const { recap, dependencies } of reports)
            recaps.save(cfg.goal, recap, dependencies);
        }
        db.exec("COMMIT");
      } catch (error) {
        db.exec("ROLLBACK");
        throw error;
      }
    } catch (error) {
      const message =
        error instanceof ModelError
          ? error.message
          : "暂时无法生成今日行动，请稍后重试。";
      db.prepare(
        "UPDATE growth_settings SET failedDay=?,error=? WHERE claim=?",
      ).run(day, message, claim);
    } finally {
      db.prepare(
        "UPDATE growth_settings SET claim='',lease=0 WHERE claim=?",
      ).run(claim);
    }
  }
  function recall(
    models: Models,
    rev: unknown,
    version: unknown,
    question: string,
  ) {
    const cfg = settings();
    if (cfg.rev !== rev || version !== cfg.version || !configured(models, cfg))
      throw stale();
    const day = today();
    const latest = entries(day, 1, cfg.goal)[0];
    const state = read();
    const { practice } = practiceFor(state, cfg.goal, day);
    const evidence = retrieve(
      state,
      question + " " + cfg.goal,
      practice.map((item) => item.note),
    );
    return {
      evidence,
      context: {
        goal: cfg.goal,
        previous: summary(latest),
        recaps: recapContext(recaps.recent(cfg.goal)),
        practice: practiceRefs(practice, evidence),
        sources: promptSources(evidence),
      },
    };
  }
  // Called inside the workspace transaction, after merging any later phone captures.
  // A deleted source must not survive as an excerpt or a premise for tomorrow.
  function prune() {
    if (!db.prepare("SELECT 1 FROM growth_days LIMIT 1").get()) return;
    const state = read();
    const present = new Set([
      ...state.notes.map((n) => "note:" + n.id),
      ...(state.library || []).map((a) => "book:" + a.id),
      ...state.chat.map(chatId),
    ]);
    const removed = db
      .prepare(
        `DELETE FROM growth_days WHERE day IN (
      SELECT d.day FROM growth_days d,json_each(d.body,'$.evidence') e
      WHERE json_extract(e.value,'$.kind') NOT IN ('短读','练习')
        AND json_extract(e.value,'$.id') NOT IN (SELECT value FROM json_each(?))
      ) RETURNING day, json_extract(body,'$.goal') AS goal, json_extract(body,'$.understanding') AS text`,
      )
      .all(JSON.stringify([...present]));
    recaps.prune(present);
    for (const item of removed) {
      if (item.day === today()) {
        db.prepare(
          `UPDATE growth_settings SET claim='',lease=0,failedDay=?,error=?
          WHERE goal=? AND version<>''`,
        ).run(
          item.day,
          "今日判断引用的材料已移除。可重试，或等明早重新选材。",
          item.goal,
        );
      }
      db.prepare(
        "UPDATE growth_days SET body=json_remove(body,'$.previous') WHERE json_extract(body,'$.previous')=?",
      ).run(item.text);
    }
    db.prepare(
      `UPDATE growth_days SET body=json_remove(body,'$.study')
      WHERE json_extract(body,'$.study.kind')='藏书'
      AND json_extract(body,'$.study.id') NOT IN (SELECT value FROM json_each(?))`,
    ).run(JSON.stringify([...present]));
  }
  return {
    configure,
    disconnect,
    authorized(revision: number, modelVersion: string) {
      const cfg = settings();
      return (
        !!cfg.version && cfg.rev === revision && cfg.version === modelVersion
      );
    },
    run,
    recall,
    prune,
    view: (
      models: Models,
      todayOnly = false,
      before = "",
      includeRecaps = !todayOnly,
    ): GrowthView => inspect(models, todayOnly, before, includeRecaps).view,
  };
}

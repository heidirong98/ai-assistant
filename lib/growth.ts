import { createHash, randomUUID } from "node:crypto";
import type { DatabaseSync } from "node:sqlite";
import { complete, ModelError, type modelStore } from "./model";
import { beijingDay } from "./reflections.mjs";
import { followups } from "./followups";
import {
  growthPrompt,
  practiceRefs,
  summary,
  type GrowthDay,
  type Practice,
} from "./growth-prompt";
import { chatId, promptSources, retrieve } from "./knowledge";
import type { State } from "./state";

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
  feedback: string;
  revisions: number;
  reviews: number;
};
export type GrowthView = {
  rev: number;
  goal: string;
  enabled: boolean;
  status:
    | "off"
    | "authorize"
    | "pending"
    | "working"
    | "ready"
    | "error"
    | "tomorrow";
  error?: string;
  today?: GrowthDay;
  history: GrowthDay[];
  hasMore: boolean;
};
const hash = (v: unknown) =>
  createHash("sha256").update(JSON.stringify(v)).digest("hex");
function snapshot(state: State, version: string) {
  const { themes, focus, notes, library, chat, read, stars, done, plan } =
    state;
  return {
    input: hash([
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
    ]),
    feedback: hash([
      ...notes.filter((n) => n.followUpId?.startsWith("growth:")),
      ...followups(notes)
        .filter((item) => item.done)
        .map(({ note, review }) => review ?? note),
    ]),
  };
}
function visible({
  input,
  feedback,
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
      if (action === "reset") db.exec("DELETE FROM growth_days");
      if (action === "enable" || action === "reset" || action === "retry") {
        // A manual retry grants one further attempt when the daily limit was reached.
        db.prepare("UPDATE growth_settings SET attempts=? WHERE id=1").run(
          action === "retry" ? Math.min(old.attempts, 3) : 0,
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
  // Keep the owner's latest direct correction and result with the action they
  // refer to, even when the day has fallen outside the recent history window.
  function practiceFor(state: State, goal: string, day: string) {
    const task = followups(state.notes).find((item) => item.done);
    const result = task && (task.review ?? task.note);
    const notes = state.notes
      .filter((n) => n.followUpId?.startsWith("growth:") || n === result)
      .sort((a, b) => b.time - a.time);
    if (!notes.length) return [];
    const rows = db
      .prepare(
        `
      SELECT json_extract(body,'$.id') AS id, day,
        json_extract(body,'$.action') AS action,
        json_extract(body,'$.verify') AS verify
      FROM growth_days WHERE day<=? AND json_extract(body,'$.goal')=?`,
      )
      .all(day, goal);
    const byId = new Map(rows.map((row) => [row.id, row]));
    const selected = new Map<string, Practice>();
    for (const n of notes) {
      if (task && n === result) {
        selected.set("跟进结果", {
          kind: "跟进结果",
          note: "note:" + n.id,
          day: beijingDay(new Date(task.note.createdAt ?? task.note.time)),
          action: task.note.body.slice(0, 320),
          verify: task.note.hypothesis?.slice(0, 320) ?? "",
        });
        continue;
      }
      const row = byId.get(n.followUpId!);
      const kind = n.kind === "复盘" ? "实践结果" : "本人纠正";
      if (!row || selected.has(kind)) continue;
      selected.set(kind, {
        note: "note:" + n.id,
        kind,
        day: String(row.day),
        action: String(row.action),
        verify: String(row.verify),
      });
      if (selected.size === (task ? 3 : 2)) break;
    }
    return [...selected.values()];
  }
  function inspect(models: Models, todayOnly = false, before = "") {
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
      hasMore: history.length > 7,
    };
    if (!enabled) return { view };
    if (cfg.lease > now())
      return { view: { ...view, status: "working" as const } };
    if (cfg.failedDay === day)
      return { view: { ...view, status: "error" as const, error: cfg.error } };
    const state = read();
    const signature = snapshot(state, cfg.version);
    if (existing?.input === signature.input)
      return { view: { ...view, status: "ready" as const } };
    if (cfg.attemptDay === day && cfg.attempts >= 4) {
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
    const review = !!existing && existing.feedback !== signature.feedback;
    // At most one extra evidence pass and two feedback passes per day's action.
    if (existing && (review ? existing.reviews >= 2 : existing.revisions >= 1))
      return { view: { ...view, status: "tomorrow" as const } };
    return {
      view: { ...view, status: "pending" as const },
      work: {
        cfg,
        day,
        state,
        existing,
        review,
        signature,
      },
    };
  }
  let idle = "";
  async function run(models: Models, generate = complete) {
    const cfgNow = settings();
    if (!cfgNow.version || cfgNow.lease > now() || cfgNow.failedDay === today())
      return;
    if (!configured(models, cfgNow)) {
      disconnect();
      return;
    }
    // An inbox insert does not advance workspace.rev. Check both before
    // deciding the background worker can skip parsing the workspace.
    const mark = JSON.stringify([
      cfgNow.rev,
      today(),
      db
        .prepare(
          "SELECT rev,(SELECT max(seq) FROM inbox) AS seq FROM workspace WHERE id=1",
        )
        .get(),
    ]);
    if (mark === idle) return;
    const { view, work } = inspect(models, true);
    if (!work) {
      if (view.status === "ready" || view.status === "tomorrow") idle = mark;
      return;
    }
    const { cfg, day, state, existing, review, signature } = work;
    const claim = randomUUID();
    if (
      !db
        .prepare(
          `UPDATE growth_settings SET claim=?,lease=?,
        attempts=CASE WHEN attemptDay=? THEN attempts+1 ELSE 1 END,attemptDay=?
        WHERE id=1 AND rev=? AND lease<=? AND (attemptDay<>? OR attempts<4)`,
        )
        .run(claim, now() + 90000, day, day, cfg.rev, now(), day).changes
    )
      return;
    try {
      const connection = models.active(cfg.version);
      if (!connection) return;
      const history = entries(day, 7, cfg.goal, day);
      const prompt = growthPrompt(
        state,
        cfg.goal,
        day,
        history,
        existing,
        practiceFor(state, cfg.goal, day),
        review,
      );
      const raw = await generate(connection, prompt.messages);
      if (
        !configured(models, cfg) ||
        settings().claim !== claim ||
        today() !== day ||
        signature.input !== snapshot(read(), cfg.version).input
      )
        return;
      const judgment = prompt.parse(raw);
      const entry: Saved = {
        ...judgment,
        id: existing?.id ?? "growth:" + randomUUID(),
        day,
        goal: cfg.goal,
        updatedAt: now(),
        previous: (existing || history[0])?.understanding,
        ...signature,
        revisions: (existing?.revisions ?? 0) + Number(!!existing && !review),
        reviews: (existing?.reviews ?? 0) + Number(review),
      };
      db.prepare(
        `INSERT OR REPLACE INTO growth_days(day,body)
        SELECT ?,? FROM growth_settings WHERE id=1 AND claim=?`,
      ).run(day, JSON.stringify(entry), claim);
      idle = mark;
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
    const practice = practiceFor(state, cfg.goal, day);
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
    ) RETURNING json_extract(body,'$.understanding') AS text`,
      )
      .all(JSON.stringify([...present]));
    for (const item of removed) {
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
    view: (models: Models, todayOnly = false, before = ""): GrowthView =>
      inspect(models, todayOnly, before).view,
  };
}

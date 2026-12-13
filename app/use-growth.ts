import { useCallback, useEffect, useRef, useState } from "react";
import type { GrowthView } from "../lib/growth";
import { dayMs, morningFor } from "../lib/growth-schedule";
import { beijingDay } from "../lib/reflections.mjs";
import { privateFetch } from "./session";

export function useGrowth(
  active: boolean,
  revision: string,
  todayOnly = false,
  includeRecaps = !todayOnly,
  paused = false,
) {
  const [view, setView] = useState<GrowthView>();
  const [error, report] = useState("");
  const [busy, setBusy] = useState(false);
  const [before, showBefore] = useState("");
  const writing = useRef(false);
  const sequence = useRef(0);
  const refresh = useCallback(async () => {
    if (!active || paused || writing.current) return;
    const id = ++sequence.current;
    try {
      const res = await privateFetch(
        todayOnly
          ? "/api/growth?today=1" + (includeRecaps ? "&recaps=1" : "")
          : before
            ? "/api/growth?before=" + encodeURIComponent(before)
            : "/api/growth",
        { cache: "no-store" },
      );
      if (!res.ok) throw Error();
      const next = await res.json();
      if (sequence.current === id) {
        setView(next);
        report("");
      }
    } catch {
      if (sequence.current === id) report("没有读到成长记录，请刷新重试。");
    }
  }, [active, paused, todayOnly, includeRecaps, before]);
  useEffect(() => {
    if (active) void refresh();
    else {
      setView(undefined);
      report("");
    }
    return () => {
      sequence.current++;
    };
  }, [active, revision, refresh]);
  const pending = view?.status === "pending" || view?.status === "working";
  useEffect(() => {
    if (!active || paused) return;
    const update = () => {
      if (!document.hidden) void refresh();
    };
    // Idle pages refresh at the date change or the morning run. A pending
    // response schedules one status check, never another model request.
    const now = Date.now();
    const day = beijingDay(new Date(now));
    const morning = morningFor(day);
    const boundary =
      now < morning ? morning : Date.parse(day + "T00:00:00+08:00") + dayMs;
    const timer = view?.enabled
      ? setTimeout(update, pending && !error ? 2000 : boundary - now + 500)
      : undefined;
    window.addEventListener("focus", update);
    window.addEventListener("online", update);
    document.addEventListener("visibilitychange", update);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("focus", update);
      window.removeEventListener("online", update);
      document.removeEventListener("visibilitychange", update);
    };
  }, [active, paused, pending, refresh, view, error]);

  async function change(
    action: "goal" | "enable" | "pause" | "reset" | "retry",
    fields: object = {},
  ) {
    if (!active || writing.current || !view) return false;
    writing.current = true;
    sequence.current++;
    setBusy(true);
    report("");
    try {
      const res = await privateFetch("/api/growth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, rev: view.rev, ...fields }),
      });
      const next = await res.json();
      if (!res.ok) {
        report(next.error || "设置未保存，请重试。");
        return false;
      }
      setView(next);
      showBefore("");
      return true;
    } catch {
      report("未能更新成长设置，请检查连接后重试。");
      return false;
    } finally {
      setBusy(false);
      writing.current = false;
    }
  }
  return {
    view: active ? view : undefined,
    pending,
    error,
    busy,
    before,
    showBefore,
    refresh,
    change,
  };
}

export type Growth = ReturnType<typeof useGrowth>;

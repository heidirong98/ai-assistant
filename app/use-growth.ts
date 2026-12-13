import { useCallback, useEffect, useRef, useState } from "react";
import type { GrowthView } from "../lib/growth";
import { privateFetch } from "./session";

export function useGrowth(
  active: boolean,
  revision: string,
  todayOnly = false,
) {
  const [view, setView] = useState<GrowthView>();
  const [error, report] = useState("");
  const [busy, setBusy] = useState(false);
  const [before, showBefore] = useState("");
  const writing = useRef(false);
  const sequence = useRef(0);
  const refresh = useCallback(async () => {
    if (!active || writing.current) return;
    const id = ++sequence.current;
    try {
      const res = await privateFetch(
        todayOnly
          ? "/api/growth?today=1"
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
  }, [active, todayOnly, before]);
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
    if (!active) return;
    const update = () => {
      if (!document.hidden) void refresh();
    };
    const timer = setInterval(update, pending ? 2000 : 60000);
    window.addEventListener("focus", update);
    document.addEventListener("visibilitychange", update);
    return () => {
      clearInterval(timer);
      window.removeEventListener("focus", update);
      document.removeEventListener("visibilitychange", update);
    };
  }, [active, pending, refresh]);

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

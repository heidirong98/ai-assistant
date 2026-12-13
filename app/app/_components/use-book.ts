import { useCallback, useEffect, useRef, useState } from "react";
import { watchLogout } from "../../logout";
import { privateFetch } from "../../session";
import { initial, type State } from "../../../lib/state";
import type { Capture } from "../../../lib/pocket";
import { enqueue, pending, discard } from "../../../public/mobile/outbox.js";

type Queued = Capture & { review?: boolean };
type Feed = { state: State; paired: boolean };
type Mode = "loading" | "login" | "locked" | "ready" | "setup" | "error";
type Auth = { mode: Mode; username?: string };
const empty: Feed = { state: initial, paired: false };

export async function post(data: object, path = "/api/mobile") {
  const r = await privateFetch(path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
  });
  if (!r.ok) throw Error(String(r.status));
  return r.status === 204 ? {} : r.json();
}
export function useBook() {
  const [auth, setAuth] = useState<Auth>({ mode: "loading" });
  const [feed, setFeed] = useState(empty);
  const [notice, say] = useState("");
  const [offline, setOffline] = useState(false);
  const [queue, setQueue] = useState<Queued[]>([]);
  const [busy, mark] = useState(false);
  const version = useRef(0);
  const syncing = useRef(false);
  const plans = useRef(new Map<string, { value: string; rev: number }>());

  useEffect(() => {
    if (auth.mode !== "ready") plans.current.clear();
    function warn(e: BeforeUnloadEvent) {
      if (!plans.current.size) return;
      e.preventDefault();
      e.returnValue = true;
    }
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [auth.mode]);

  const refresh = useCallback(async () => {
    const seq = ++version.current;
    try {
      const r = await fetch("/api/auth", { cache: "no-store" });
      if (!r.ok) throw Error();
      const user: Auth = await r.json();
      let next = empty;
      let drafts: Queued[] = [];
      if (user.mode === "ready") {
        const data = await privateFetch("/api/mobile", { cache: "no-store" });
        if (!data.ok) throw Error();
        const { state, paired } = await data.json();
        next = { state: { ...initial, ...state }, paired };
        drafts = await pending().catch(() => []);
      }
      if (seq === version.current) {
        setFeed(next);
        setQueue(drafts);
        setOffline(false);
        setAuth(user);
      }
    } catch {
      if (seq !== version.current) return;
      setOffline(true);
      setAuth((prev) => (prev.mode === "loading" ? { mode: "error" } : prev));
    }
  }, []);

  useEffect(() => {
    if ("serviceWorker" in navigator && window.isSecureContext)
      navigator.serviceWorker
        .register("/sw.js", { scope: "/app", updateViaCache: "none" })
        .catch(() => say("离线快记暂不可用，可在线记录。"));
    function lock(expired?: Event) {
      version.current++;
      setAuth({ mode: "login" });
      setFeed(empty);
      setQueue([]);
      plans.current.clear();
      say(expired ? "请重新登录书房。" : "");
    }
    const stopWatching = watchLogout(() => lock());
    function disconnect() {
      setOffline(true);
    }
    function visible() {
      if (!document.hidden) void refresh();
    }
    function restored(event: PageTransitionEvent) {
      // A normal pageshow follows the initial refresh. Only recheck on history restore.
      if (event.persisted) void refresh();
    }
    void refresh();
    window.addEventListener("online", refresh);
    window.addEventListener("offline", disconnect);
    window.addEventListener("focus", refresh);
    window.addEventListener("pageshow", restored);
    document.addEventListener("visibilitychange", visible);
    window.addEventListener("zhixing-expired", lock);
    return () => {
      version.current++;
      window.removeEventListener("online", refresh);
      window.removeEventListener("offline", disconnect);
      window.removeEventListener("focus", refresh);
      window.removeEventListener("pageshow", restored);
      document.removeEventListener("visibilitychange", visible);
      window.removeEventListener("zhixing-expired", lock);
      stopWatching();
    };
  }, [refresh]);
  useEffect(() => {
    if (!notice) return;
    const id = setTimeout(() => say(""), 3400);
    return () => clearTimeout(id);
  }, [notice]);

  const send = useCallback(
    async (drafts: Queued[]) => {
      if (syncing.current || !drafts.length) return;
      syncing.current = true;
      try {
        for (const note of drafts) {
          await post({ action: "capture", note });
          await discard(note.id);
        }
        say("快记已同步到私密内院");
        await refresh();
      } catch {
        setQueue(await pending().catch(() => drafts));
        say("仍有快记待同步，请到「快记」重试。");
      } finally {
        syncing.current = false;
      }
    },
    [refresh],
  );
  useEffect(() => {
    if (auth.mode !== "ready" || offline) return;
    void pending()
      .then((list: Queued[]) => send(list.filter((n) => !n.review)))
      .catch(() => {});
  }, [auth, offline, send]);

  async function capture(note: Capture) {
    if (busy || auth.mode !== "ready") return false;
    say("");
    mark(true);
    let saved = false;
    try {
      try {
        await enqueue(note);
        saved = true;
      } catch {
        /* Online save also works without IndexedDB. */
      }
      await post({ action: "capture", note });
      if (saved) await discard(note.id);
      await refresh();
      return true;
    } catch {
      if (saved) {
        setQueue(await pending().catch(() => [note]));
        if (!note.followUpId) say("已暂存到本机，联网登录后将重试。");
      } else say("保存失败，请保留文字再试。");
      return saved ? ("queued" as const) : false;
    } finally {
      mark(false);
    }
  }
  async function mutate(data: object, message = "") {
    if (busy) return false;
    mark(true);
    try {
      await post(data);
      await refresh();
      if (message) say(message);
      return true;
    } catch (e) {
      say(
        e instanceof Error && e.message === "409"
          ? "书房有更新，请复制草稿后刷新再试。"
          : "未能更新，请检查连接后重试。",
      );
      return false;
    } finally {
      mark(false);
    }
  }
  async function remove(id: string) {
    try {
      await discard(id);
      setQueue(await pending());
    } catch {
      say("未能移除，请重试。");
    }
  }
  return {
    ...feed,
    plans,
    auth,
    notice,
    say,
    refresh,
    mutate,
    queue,
    capture,
    send,
    remove,
    offline,
    busy,
  };
}
export type Book = ReturnType<typeof useBook>;

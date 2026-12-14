import { useState, useRef, useEffect } from "react";
import { initial, State, type Note } from "../lib/state";
import type { ModelInfo } from "../lib/model";
export async function privateFetch(url: string, options?: RequestInit) {
  const res = await fetch(url, options);
  if (res.status === 401) window.dispatchEvent(new Event("zhixing-expired"));
  return res;
}
export function useSession() {
  const [s, show] = useState(initial),
    ref = useRef(initial);
  const [status, setStatus] = useState("loading"),
    [modelConfig, setModelConfig] = useState<ModelInfo | null>(null);
  const [toast, tell] = useState(""),
    timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const busy = useRef(false);
  function say(t: string) {
    if (timer.current) clearTimeout(timer.current);
    tell(t);
    timer.current = setTimeout(() => tell(""), 2600);
  }
  useEffect(() => {
    let active = true;
    privateFetch("/api/state", { cache: "no-store" })
      .then((r) => {
        if (!r.ok) throw Error();
        return r.json();
      })
      .then(({ state, modelConfig }) => {
        if (active) {
          ref.current = state;
          show(state);
          setModelConfig(modelConfig);
          setStatus("ok");
        }
      })
      .catch(() => setStatus("error"));
    return () => {
      active = false;
    };
  }, []);
  // A streamed assistant response is already committed by the server. Pull
  // the new revision instead of writing the old browser snapshot over it.
  async function refresh() {
    const res = await privateFetch("/api/state", { cache: "no-store" });
    if (!res.ok) throw Error();
    const { state, modelConfig } = await res.json();
    if (state.rev >= ref.current.rev) {
      ref.current = state;
      show(state);
      setModelConfig(modelConfig);
    }
  }
  async function save(
    change: Partial<State> | ((v: State) => Partial<State>),
    notice = "",
  ) {
    if (busy.current || status !== "ok") {
      say("请稍候再试");
      return false;
    }
    busy.current = true;
    const v = ref.current,
      next = { ...v, ...(typeof change === "function" ? change(v) : change) };
    try {
      const r = await privateFetch("/api/state", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(next),
      });
      if (r.status === 409) {
        setStatus("conflict");
        return false;
      }
      if (!r.ok) throw Error();
      next.rev++;
      ref.current = next;
      show(next);
      if (notice) say(notice);
      return true;
    } catch {
      say("未保存，请检查本地服务后重试");
      return false;
    } finally {
      busy.current = false;
    }
  }
  // Quick additions only append. A stale desktop must never replace a more
  // recent phone edit. Reuse the inbox id when a response got lost in transit.
  const retry = useRef<Note | null>(null);
  async function append(note: Note) {
    if (busy.current || status !== "ok") {
      say("书房正在更新，请稍后再试");
      return false;
    }
    const last = retry.current;
    if (
      last &&
      last.body === note.body &&
      last.source === note.source &&
      last.kind === note.kind &&
      last.followUpId === note.followUpId &&
      JSON.stringify(last.study) === JSON.stringify(note.study)
    )
      note = last;
    retry.current = note;
    busy.current = true;
    try {
      const res = await privateFetch("/api/mobile", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "capture", note }),
      });
      if (!res.ok) return false;
      retry.current = null;
      try {
        await refresh();
      } catch {
        // The server already acknowledged the append. Never prompt a second submission.
        if (!ref.current.notes.some((n) => n.id === note.id)) {
          ref.current = { ...ref.current, notes: [note, ...ref.current.notes] };
          show(ref.current);
        }
        say("已保存，暂时无法刷新其余内容。");
      }
      return true;
    } catch {
      return false;
    } finally {
      busy.current = false;
    }
  }
  return {
    s,
    status,
    toast,
    save,
    append,
    say,
    refresh,
    modelConfig,
    setModelConfig,
  };
}

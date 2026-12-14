import { useEffect, useRef, useState } from "react";
import type { Article } from "../../../lib/content";

type Discussion = {
  id: string;
  attached?: Article;
  thoughtId?: string;
  back: "阅读" | "今日" | "思考" | "快记";
};
type Panel = { story?: Article; discussion?: Discussion };

// iOS edge-swipe, browser Back and the in-page back button walk the same
// stack. Only opaque keys enter history. Private contents die on logout.
export function useReadingPanels(path: string, ready: boolean) {
  const [panel, set] = useState<Panel>({});
  const entries = useRef(
    new Map<string, { panel: Panel; scroll: number; path: string }>(),
  );
  useEffect(() => {
    entries.current.clear();
    set({});
  }, [ready]);
  useEffect(() => {
    let frame = 0;
    function restore() {
      const target = entries.current.get(history.state?.zxReader);
      const active = target?.path === location.pathname ? target : null;
      set(active?.panel ?? {});
      cancelAnimationFrame(frame);
      if (active)
        frame = requestAnimationFrame(() => window.scrollTo(0, active.scroll));
    }
    restore();
    window.addEventListener("popstate", restore);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("popstate", restore);
    };
  }, [path]);
  function push(next: Panel) {
    const key = history.state?.zxReader ?? crypto.randomUUID();
    if (!history.state?.zxReader)
      history.replaceState({ zxReader: key }, "", location.href);
    entries.current.set(key, { panel, path, scroll: window.scrollY });
    const id = crypto.randomUUID();
    entries.current.set(id, { panel: next, path, scroll: 0 });
    history.pushState({ zxReader: id }, "", location.href);
    set(next);
    window.scrollTo(0, 0);
  }
  function leave() {
    if (!panel.story && !panel.discussion) return;
    set({});
    if (history.state?.zxReader) history.replaceState(null, "", location.href);
  }
  return {
    ...panel,
    read: (story: Article) => push({ story }),
    discuss: (discussion: Discussion) => push({ ...panel, discussion }),
    back: () => history.back(),
    leave,
  };
}

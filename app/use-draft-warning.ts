import { useEffect } from "react";

// Drafts live in the signed-in React tree only. Never put private text in History or localStorage.
export function useDraftWarning(dirty: boolean) {
  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = true;
    };
    const flag = (event: Event) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    window.addEventListener("zhixing-draft-check", flag);
    return () => {
      window.removeEventListener("beforeunload", warn);
      window.removeEventListener("zhixing-draft-check", flag);
    };
  }, [dirty]);
}

export function confirmLogout(queued = false, editing = false) {
  const clean = window.dispatchEvent(
    new Event("zhixing-draft-check", { cancelable: true }),
  );
  if (clean && !editing && !queued) return true;
  return confirm(
    [
      !clean || editing ? "本页还有未保存的文字，退出后会清空。" : "",
      queued ? "这台设备的待同步快记将保留到下次登录。" : "",
      "确定退出登录吗？",
    ].join(""),
  );
}

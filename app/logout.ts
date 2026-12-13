const logout = "zhixing-logout";

// No private data crosses tabs. Lock locally as soon as another tab logs out,
// even if this tab is offline and cannot revalidate the session.
export function announceLogout() {
  window.dispatchEvent(new Event(logout));
  try {
    const channel = new BroadcastChannel(logout);
    channel.postMessage(logout);
    channel.close();
  } catch {
    // Older browsers can still use the storage event.
  }
  try {
    localStorage.setItem(logout, String(Date.now()));
  } catch {
    // Storage may be disabled. Both clients also recheck on focus.
  }
}

export function watchLogout(lock: () => void) {
  let channel: BroadcastChannel | undefined;
  try {
    channel = new BroadcastChannel(logout);
    channel.onmessage = (e) => {
      if (e.data === logout) lock();
    };
  } catch {
    // No BroadcastChannel on this device.
  }
  function stored(e: StorageEvent) {
    if (e.key === logout && e.newValue) lock();
  }
  window.addEventListener(logout, lock);
  window.addEventListener("storage", stored);
  try {
    // WebKit may only deliver storage events after the first access.
    localStorage.getItem(logout);
  } catch {
    // The channel and focus checks are independent of storage.
  }
  return () => {
    channel?.close();
    window.removeEventListener(logout, lock);
    window.removeEventListener("storage", stored);
  };
}

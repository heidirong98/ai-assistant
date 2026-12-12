// Only user-submitted, unsent entries. No server response is persisted here.
function transact(mode, operation) {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open("zhixing-mobile-outbox", 1);
    open.onupgradeneeded = () =>
      open.result.createObjectStore("drafts", { keyPath: "id" });
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const db = open.result;
      const tx = db.transaction("drafts", mode);
      const request = operation(tx.objectStore("drafts"));
      tx.oncomplete = () => {
        db.close();
        resolve(request.result);
      };
      tx.onabort = () => {
        db.close();
        reject(tx.error);
      };
    };
  });
}
export const enqueue = (note) => transact("readwrite", (s) => s.put(note));
export const pending = () => transact("readonly", (s) => s.getAll());
export const discard = (id) => transact("readwrite", (s) => s.delete(id));

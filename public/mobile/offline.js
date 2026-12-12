import { enqueue } from "./outbox.js";
const field = document.querySelector("textarea");
const status = document.querySelector("[role=status]");
const save = document.querySelector("button");
save.onclick = async () => {
  const body = field.value.trim();
  if (!body) {
    status.textContent = "请先写下想法。";
    return;
  }
  save.disabled = true;
  field.readOnly = true;
  try {
    await enqueue({
      id: crypto.randomUUID(),
      time: Date.now(),
      body,
      kind: "随想",
      source: "离线快记",
      review: true,
    });
    field.value = "";
    status.textContent = "已暂存在本机，登录后可查看并同步。";
  } catch {
    status.textContent = "暂存失败，请复制文字后再试。";
  } finally {
    save.disabled = false;
    field.readOnly = false;
  }
};

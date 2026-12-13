import type { AgentStep } from "../lib/followups";
import type { Message } from "../lib/state";
import { privateFetch } from "./session";

export async function requestAssistant(data: object, signal?: AbortSignal) {
  const res = await privateFetch("/api/assistant", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
    signal,
  });
  if (!res.ok) {
    const error = await res.json().catch(() => null);
    throw new AssistantError(
      error?.error || "助手未能处理请求，请刷新后重试。",
    );
  }
  return res;
}

export class AssistantError extends Error {}

export async function readSteps(
  res: Response,
  emit: (step: AgentStep) => void,
): Promise<Message> {
  if (!res.body) throw new AssistantError("没有收到回复，请检查连接。");
  const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = "";
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += value;
      const lines = buffer.split("\n");
      buffer = lines.pop()!;
      for (const line of lines) {
        if (!line) continue;
        const event = JSON.parse(line);
        if (event.type === "step") emit(event.step);
        if (event.type === "done") return event.message;
        if (event.type === "error") {
          if (event.status === 401)
            window.dispatchEvent(new Event("zhixing-expired"));
          throw new AssistantError(event.error);
        }
      }
    }
    throw new AssistantError("回复中断，请刷新查看推演记录。");
  } finally {
    await reader.cancel().catch(() => {});
  }
}

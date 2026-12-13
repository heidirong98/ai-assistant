import { useEffect, useRef, useState } from "react";
import type { AgentStep } from "../lib/followups";
import type { Message } from "../lib/state";
import {
  AssistantError,
  readSteps,
  requestAssistant,
} from "./assistant-stream";

export function useAssistant(refresh: () => Promise<void>) {
  const controller = useRef<AbortController | null>(null);
  const [steps, setSteps] = useState<AgentStep[]>([]);
  const [working, setWorking] = useState<"ask" | "adopt" | null>(null);
  const [notice, tell] = useState("");
  const [unsynced, keep] = useState<Message>();
  useEffect(() => () => controller.current?.abort(), []);
  async function run(action: "ask" | "adopt", data: object) {
    if (controller.current) return false;
    const current = new AbortController();
    controller.current = current;
    const { signal } = current;
    setWorking(action);
    setSteps([]);
    tell("");
    try {
      const res = await requestAssistant({ action, ...data }, signal);
      const result =
        action === "ask"
          ? await readSteps(res, (step) => setSteps((old) => [...old, step]))
          : undefined;
      try {
        await refresh();
        keep(undefined);
        if (action === "adopt")
          tell("已加入「我的跟进」，到回看日会在「今日」显示。");
      } catch {
        keep(result);
        tell("已保存，但未能同步书房。请刷新查看最新记录。");
      }
      return true;
    } catch (error) {
      if (signal.aborted) {
        tell("已停止，不再继续调用模型。");
        // The last response may have reached the server just before cancellation.
        await refresh().catch(() => {});
      } else
        tell(
          error instanceof AssistantError
            ? error.message
            : "未能连接助手，请检查网络后重试。",
        );
      return false;
    } finally {
      controller.current = null;
      setWorking(null);
    }
  }
  return {
    steps,
    working,
    notice,
    unsynced,
    run,
    stop: () => controller.current?.abort(),
  };
}

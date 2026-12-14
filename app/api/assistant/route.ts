import { adoptFollowup, prepareAgent } from "../../../lib/agent";
import {
  ModelError,
  modelFailure,
  modelStore,
  testToolSupport,
} from "../../../lib/model";
import { privateApi, sessionToken } from "../../../lib/server";
import { store } from "../../../lib/store";

const headers = { "Cache-Control": "private, no-store" };

// Mobile fetches this only when the owner opens the assistant. The general
// phone feed and service worker do not receive conversations or model data.
export function GET(r: Request) {
  const denied = privateApi(r);
  if (denied) return denied;
  const thoughtId = new URL(r.url).searchParams.get("thoughtId");
  const { chat, notes } = store().read();
  if (
    thoughtId !== null &&
    (!thoughtId || !notes.some((n) => n.id === thoughtId))
  )
    return new Response(null, { status: 404, headers });
  const recent =
    thoughtId === null
      ? chat.filter((m) => m.agent && !m.agent.thoughtId).slice(0, 5)
      : chat.filter((m) => m.agent?.thoughtId === thoughtId);
  return Response.json(
    { recent, modelConfig: modelStore().info() },
    { headers },
  );
}

export async function POST(r: Request) {
  const denied = privateApi(r);
  if (denied) return denied;
  const data = await r.json().catch(() => null);
  const db = store();
  const token = sessionToken(r);
  const active = () => !!db.auth.user(token);
  try {
    if (!active()) throw new ModelError("请先登录知行。", 401);
    if (data?.action === "probe") {
      const models = modelStore();
      const connection =
        typeof data.modelVersion === "string" &&
        models.active(data.modelVersion);
      if (!connection) throw new ModelError("请先启用模型。");
      await testToolSupport(
        connection,
        () => active() && models.info().version === data.modelVersion,
        { signal: r.signal },
      );
      return Response.json({ ok: true }, { headers });
    }
    if (data?.action === "adopt") {
      const { id, checkOn } = adoptFollowup(db, data);
      return Response.json({ id, checkOn }, { headers });
    }
    if (data?.action !== "ask") throw new ModelError("请检查助手请求。");
    const run = prepareAgent(db, modelStore(), data, active);
    const cancel = new AbortController();
    const signal = AbortSignal.any([cancel.signal, r.signal]);
    const encoder = new TextEncoder();
    const body = new ReadableStream<Uint8Array>({
      async start(controller) {
        const send = (event: object) => {
          if (!signal.aborted)
            controller.enqueue(encoder.encode(JSON.stringify(event) + "\n"));
        };
        try {
          const message = await run({
            signal,
            emit: (step) => send({ type: "step", step }),
          });
          send({ type: "done", message });
        } catch (error) {
          const issue =
            error instanceof ModelError
              ? error
              : new ModelError(
                  error instanceof Error && error.name === "TimeoutError"
                    ? "推演超过两分钟，已停止。请缩小问题范围。"
                    : "推演未完成，请检查连接后重试。",
                  502,
                );
          send({ type: "error", error: issue.message, status: issue.status });
        } finally {
          if (!cancel.signal.aborted) controller.close();
        }
      },
      cancel() {
        cancel.abort();
      },
    });
    return new Response(body, {
      headers: {
        ...headers,
        "Content-Type": "application/x-ndjson; charset=utf-8",
        "X-Accel-Buffering": "no",
      },
    });
  } catch (error) {
    return modelFailure(error);
  }
}

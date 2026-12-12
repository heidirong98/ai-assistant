import { modelStore, complete, modelFailure } from "../../../lib/model";
import { privateApi } from "../../../lib/server";
import { local } from "../../../lib/guide";
export async function POST(r: Request) {
  const denied = privateApi(r);
  if (denied) return denied;
  const { q, pace, topic, material, modelVersion } =
    (await r.json().catch(() => null)) ?? {};
  if (
    typeof q !== "string" ||
    !q.trim() ||
    q.length > 2000 ||
    typeof topic !== "string" ||
    typeof material !== "string" ||
    material.length > 8000 ||
    topic.length > 128 ||
    ![0, 1, 2].includes(pace)
  )
    return new Response(null, { status: 400 });
  const reply = local(q, pace, topic);
  try {
    const connection = modelStore().active(modelVersion);
    if (!connection)
      return Response.json({ ...reply, by: reply.by + " · 本地引导" });
    const answer = await complete(connection, [
      {
        role: "system",
        content:
          "你是知行的" +
          reply.by +
          "。以中文简洁回应，区分事实和推测，给出可以动手的下一步。没有联网搜索能力。今天可用时间约" +
          [10, 30, 60][pace] +
          "分钟。",
      },
      {
        role: "user",
        content: material
          ? "正在阅读《" + topic + "》\n" + material + "\n我的问题：" + q
          : q,
      },
    ]);
    return Response.json({ by: reply.by + " · " + connection.model, answer });
  } catch (e) {
    return modelFailure(e);
  }
}

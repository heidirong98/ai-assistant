import { modelStore, complete, modelFailure } from "../../../lib/model";
import { privateApi } from "../../../lib/server";
import { local } from "../../../lib/guide";
export async function POST(r: Request) {
  const denied = privateApi(r);
  if (denied) return denied;
  const {
    q,
    pace,
    topic,
    material,
    modelVersion,
    lens = "auto",
  } = (await r.json().catch(() => null)) ?? {};
  if (
    typeof q !== "string" ||
    !q.trim() ||
    q.length > 2000 ||
    typeof topic !== "string" ||
    typeof material !== "string" ||
    material.length > 8000 ||
    topic.length > 128 ||
    ![0, 1, 2].includes(pace) ||
    (lens !== "auto" && lens !== "triad")
  )
    return new Response(null, { status: 400 });
  const reply = local(q, pace, topic, lens);
  try {
    const connection = modelStore().active(modelVersion);
    if (!connection)
      return Response.json({ ...reply, by: reply.by + " · 本地引导" });
    const triadPrompt =
      lens === "triad" || reply.by === "跨职能参谋"
        ? "请同时从【技术边界与复杂度】【产品体验与用户心理】【商业增量与二阶效应】三个视角一针见血地指出盲区，并给出一个最小可证伪的验证步骤。"
        : "以中文简洁回应，少说套话，一针见血，区分事实与推测，给出可验证的下一步。若用户流露急躁或催进度焦虑，先帮其区分真瓶颈与心理惯性。";
    const answer = await complete(connection, [
      {
        role: "system",
        content:
          "你是知行的" +
          reply.by +
          "。" +
          triadPrompt +
          "没有联网搜索能力。今天可用时间约" +
          [10, 30, 60][pace] +
          "分钟。",
      },
      {
        role: "user",
        content: material
          ? "正在研读《" + topic + "》\n" + material + "\n我的问题：" + q
          : q,
      },
    ]);
    return Response.json({ by: reply.by + " · " + connection.model, answer });
  } catch (e) {
    return modelFailure(e);
  }
}

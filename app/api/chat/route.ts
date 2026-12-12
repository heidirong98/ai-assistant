import { configured, allowed } from "../../../lib/server";
import { local } from "../../../lib/guide";
export async function POST(r: Request) {
  if (!allowed(r)) return new Response(null, { status: 403 });
  const { q, pace, topic, material } = (await r.json().catch(() => null)) ?? {};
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
  if (!configured())
    return Response.json({ ...reply, by: reply.by + " · 本地引导" });
  try {
    const res = await fetch(
      process.env.AI_BASE_URL!.replace(/\/$/, "") + "/chat/completions",
      {
        method: "POST",
        redirect: "error",
        signal: AbortSignal.timeout(45000),
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer " + process.env.AI_KEY,
        },
        body: JSON.stringify({
          model: process.env.AI_MODEL,
          messages: [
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
          ],
        }),
      },
    );
    if (!res.ok) throw Error();
    const answer = (await res.json()).choices[0].message.content;
    if (typeof answer !== "string" || !answer.trim()) throw Error();
    return Response.json({ by: reply.by, answer: answer.slice(0, 12000) });
  } catch {
    return new Response(null, { status: 502 });
  }
}

import { allowed } from "../../../lib/server";
import {
  modelStore,
  complete,
  modelFailure,
  ModelError,
} from "../../../lib/model";
export const dynamic = "force-dynamic";
const json = (body: unknown) =>
  Response.json(body, { headers: { "Cache-Control": "no-store" } });
export function GET(r: Request) {
  if (!allowed(r)) return new Response(null, { status: 403 });
  return json(modelStore().info());
}
export async function POST(r: Request) {
  if (!allowed(r) || !r.headers.has("origin"))
    return new Response(null, { status: 403 });
  try {
    const data = await r.json().catch(() => null);
    if (!data || typeof data !== "object")
      throw new ModelError("配置格式有误。");
    const store = modelStore();
    if (data.action === "test") {
      const contact = store.candidate(data);
      const start = Date.now();
      await complete(contact, [{ role: "user", content: "请只回复 OK。" }]);
      return json({ ok: true, elapsedMs: Date.now() - start });
    }
    return json(store.update(data));
  } catch (e) {
    return modelFailure(e);
  }
}

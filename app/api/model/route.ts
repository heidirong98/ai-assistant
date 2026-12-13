import { privateApi } from "../../../lib/server";
import { store as workspace } from "../../../lib/store";
import { createHmac, randomBytes } from "node:crypto";
import {
  modelStore,
  complete,
  modelFailure,
  ModelError,
} from "../../../lib/model";
export const dynamic = "force-dynamic";
// Bind a successful probe to one candidate without caching any API keys.
// Restarting this single-instance server invalidates unsaved probes.
const signingKey = randomBytes(32);
function verification(
  version: string,
  connection: Parameters<typeof complete>[0],
) {
  return createHmac("sha256", signingKey)
    .update(
      JSON.stringify([
        version,
        connection.baseUrl,
        connection.model,
        connection.key,
      ]),
    )
    .digest("hex");
}
const json = (body: unknown) =>
  Response.json(body, { headers: { "Cache-Control": "no-store" } });
export function GET(r: Request) {
  const denied = privateApi(r);
  if (denied) return denied;
  return json(modelStore().info());
}
export async function POST(r: Request) {
  const denied = privateApi(r);
  if (denied) return denied;
  try {
    const data = await r.json().catch(() => null);
    if (!data || typeof data !== "object")
      throw new ModelError("配置格式有误。");
    const store = modelStore();
    if (data.action === "test") {
      const contact = store.candidate(data);
      const start = Date.now();
      await complete(contact, [{ role: "user", content: "请只回复 OK。" }]);
      return json({
        ok: true,
        elapsedMs: Date.now() - start,
        verification: verification(data.version, contact),
      });
    }
    if (data.action === "save") {
      const contact = store.candidate(data);
      if (data.verification !== verification(data.version, contact))
        throw new ModelError("请重新测试当前配置，连接成功后再保存。");
    }
    const next = store.update(data);
    workspace().growth.disconnect();
    return json(next);
  } catch (e) {
    return modelFailure(e);
  }
}

import { valid } from "../../../lib/state";
import { store } from "../../../lib/store";
import { modelStore } from "../../../lib/model";
import { privateApi } from "../../../lib/server";
export const dynamic = "force-dynamic";
export function GET(r: Request) {
  const denied = privateApi(r);
  if (denied) return denied;
  const modelConfig = modelStore().info();
  return Response.json(
    { state: store().read(), online: modelConfig.enabled, modelConfig },
    { headers: { "Cache-Control": "no-store" } },
  );
}
export async function PUT(r: Request) {
  const denied = privateApi(r);
  if (denied) return denied;
  const s = await r.json().catch(() => null);
  if (!valid(s)) return new Response(null, { status: 400 });
  return new Response(null, { status: store().write(s) ? 204 : 409 });
}

import { valid } from "../../../lib/state";
import { store } from "../../../lib/store";
import { modelStore } from "../../../lib/model";
import { allowed } from "../../../lib/server";
export const dynamic = "force-dynamic";
export function GET(r: Request) {
  if (!allowed(r)) return new Response(null, { status: 403 });
  const modelConfig = modelStore().info();
  return Response.json(
    { state: store().read(), online: modelConfig.enabled, modelConfig },
    { headers: { "Cache-Control": "no-store" } },
  );
}
export async function PUT(r: Request) {
  if (!allowed(r)) return new Response(null, { status: 403 });
  const s = await r.json().catch(() => null);
  if (!valid(s)) return new Response(null, { status: 400 });
  return new Response(null, { status: store().write(s) ? 204 : 409 });
}

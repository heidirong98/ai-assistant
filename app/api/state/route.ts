import { after } from "next/server";
import { valid } from "../../../lib/state";
import { newFeedback } from "../../../lib/growth";
import { updateGrowth } from "../../../lib/growth-worker";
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
  const db = store();
  const review = newFeedback(db.read().notes, s.notes);
  if (!db.write(s)) return new Response(null, { status: 409 });
  if (review) after(updateGrowth);
  return new Response(null, { status: 204 });
}

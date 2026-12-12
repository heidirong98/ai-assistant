import { publicProfile } from "../../../lib/state";
import { store } from "../../../lib/store";
import { allowed } from "../../../lib/server";

export const dynamic = "force-dynamic";

export function GET(r: Request) {
  if (!allowed(r)) return new Response(null, { status: 403 });
  return Response.json(publicProfile(store().read()), {
    headers: { "Cache-Control": "no-store" },
  });
}

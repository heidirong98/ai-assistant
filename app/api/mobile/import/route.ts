import { privateApi } from "../../../../lib/server";
import { store } from "../../../../lib/store";
import { reflectionNote } from "../../../../lib/reflection-import";

export async function POST(r: Request) {
  const denied = privateApi(r);
  if (denied) return denied;
  const data = await r.json().catch(() => null);
  if (!Array.isArray(data?.rows) || !data.rows.length || data.rows.length > 50)
    return new Response(null, { status: 400 });
  const rows = data.rows.map((row: unknown) => reflectionNote(row));
  if (rows.some((n: unknown) => !n)) return new Response(null, { status: 400 });
  const results = store().inbox.importRows(rows);
  if (!results) return new Response(null, { status: 409 });
  return Response.json(results, {
    headers: { "Cache-Control": "private, no-store" },
  });
}

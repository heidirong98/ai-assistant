import { privateApi } from "../../../lib/server";
import { store } from "../../../lib/store";

export async function GET(request: Request) {
  const denied = privateApi(request);
  if (denied) return denied;
  const data = await store().readings.feed(
    new URL(request.url).searchParams.get("retry") === "1",
    process.env.ZHIXING_READING_FEEDS !== "off",
  );
  return (
    privateApi(request) ??
    Response.json(data, { headers: { "Cache-Control": "private, no-store" } })
  );
}

export async function POST(request: Request) {
  const denied = privateApi(request);
  if (denied) return denied;
  const titles = await request.json().catch(() => null);
  return new Response(null, {
    status: store().readings.seen(titles) ? 204 : 400,
  });
}

import { privateApi, sessionToken } from "../../../../lib/server";
import { store } from "../../../../lib/store";
import { subscription } from "../../../../lib/reminders";
import { keys } from "../../../../lib/push";

export function GET(r: Request) {
  const denied = privateApi(r);
  if (denied) return denied;
  return Response.json(
    {
      key: process.env.ZHIXING_ORIGIN ? keys().publicKey : null,
      at: store().reminders.setting(sessionToken(r)) ?? null,
    },
    { headers: { "Cache-Control": "private, no-store" } },
  );
}
export async function POST(r: Request) {
  const denied = privateApi(r);
  if (denied) return denied;
  const data = await r.json().catch(() => null);
  const token = sessionToken(r);
  if (data?.action === "disable") store().reminders.disable(token);
  else {
    const sub = subscription(data?.subscription);
    if (
      !process.env.ZHIXING_ORIGIN ||
      !sub ||
      typeof data.at !== "string" ||
      !/^([01]\d|2[0-3]):[0-5]\d$/.test(data.at)
    )
      return new Response(null, { status: 400 });
    store().reminders.enable(token, sub, data.at);
  }
  return new Response(null, { status: 204 });
}

import { after } from "next/server";
import { privateApi } from "../../../lib/server";
import { store } from "../../../lib/store";
import { modelFailure, modelStore, ModelError } from "../../../lib/model";
import { updateGrowth } from "../../../lib/growth-worker";

function view(todayOnly = false, before = "", includeRecaps = !todayOnly) {
  return Response.json(
    store().growth.view(modelStore(), todayOnly, before, includeRecaps),
    {
      headers: { "Cache-Control": "private, no-store" },
    },
  );
}

export function GET(r: Request) {
  const denied = privateApi(r);
  if (denied) return denied;
  const params = new URL(r.url).searchParams;
  const before = params.get("before") || "";
  if (before && !/^\d{4}-\d{2}-\d{2}$/.test(before))
    return modelFailure(new ModelError("请检查查询日期。"));
  const todayOnly = params.get("today") === "1";
  return view(todayOnly, before, !todayOnly || params.get("recaps") === "1");
}

export async function POST(r: Request) {
  const denied = privateApi(r);
  if (denied) return denied;
  try {
    const data = await r.json().catch(() => null);
    if (!data || typeof data !== "object")
      throw new ModelError("请检查成长设置。");
    store().growth.configure(data, modelStore());
    if (data.action === "enable" || data.action === "retry")
      after(updateGrowth);
    return view();
  } catch (error) {
    return modelFailure(error);
  }
}

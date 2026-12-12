import { store } from "./store";
export function allowed(r: Request, origin = process.env.ZHIXING_ORIGIN || "") {
  const host = r.headers.get("host");
  if (!host) return false;
  if (
    origin
      ? origin !== "https://" + host
      : !/^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host)
  )
    return false;
  const source = r.headers.get("origin");
  if (source !== null && source !== (origin || "http://" + host)) return false;
  return (
    r.method === "GET" ||
    (!!source && r.headers.get("content-type") === "application/json")
  );
}

export const cookieName = () =>
  process.env.ZHIXING_ORIGIN ? "__Host-zhixing" : "zhixing_session";
export function sessionToken(r: Request) {
  const prefix = cookieName() + "=";
  return (
    r.headers
      .get("cookie")
      ?.split(";")
      .map((x) => x.trim())
      .find((x) => x.startsWith(prefix))
      ?.slice(prefix.length) ?? ""
  );
}
export function privateApi(r: Request) {
  if (!allowed(r)) return new Response(null, { status: 403 });
  if (!store().auth.user(sessionToken(r)))
    return Response.json(
      { error: "请先登录知行。" },
      { status: 401, headers: { "Cache-Control": "no-store" } },
    );
  return null;
}

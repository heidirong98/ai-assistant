import { NextResponse } from "next/server";
import { allowed, cookieName, sessionToken } from "../../../lib/server";
import { AuthError, SESSION_SECONDS } from "../../../lib/auth";
import { store } from "../../../lib/store";

export const dynamic = "force-dynamic";
const reply = (data: object, status = 200) =>
  NextResponse.json(data, {
    status,
    headers: { "Cache-Control": "private, no-store" },
  });
function session(token: string) {
  const r = reply({ ok: true });
  r.cookies.set(cookieName(), token, {
    httpOnly: true,
    sameSite: "strict",
    secure: !!process.env.ZHIXING_ORIGIN,
    path: "/",
    maxAge: token ? SESSION_SECONDS : 0,
  });
  return r;
}
export function GET(r: Request) {
  if (!allowed(r)) return new Response(null, { status: 403 });
  const { auth } = store();
  const username = auth.user(sessionToken(r));
  if (username) return reply({ mode: "ready", username });
  return reply({
    mode: auth.configured()
      ? "login"
      : process.env.ZHIXING_ORIGIN
        ? "locked"
        : "setup",
  });
}
export async function POST(r: Request) {
  if (!allowed(r)) return new Response(null, { status: 403 });
  try {
    const { auth } = store();
    const token = sessionToken(r);
    const { action, username, password, currentPassword } =
      (await r.json().catch(() => null)) ?? {};
    if (action === "logout") {
      auth.logout(token);
      return session("");
    }
    if (action === "setup" && process.env.ZHIXING_ORIGIN)
      return reply({ error: "请先在本机初始化账号。" }, 403);
    if (typeof password !== "string" || password.length > 256)
      throw new AuthError("请检查密码长度。");
    if (
      action === "password" &&
      typeof currentPassword === "string" &&
      currentPassword.length <= 256
    )
      return session(await auth.change(token, currentPassword, password));
    if (typeof username === "string" && username.length <= 40) {
      if (action === "setup")
        return session(await auth.setup(username, password));
      if (action === "login")
        return session(await auth.login(username, password));
    }
    throw new AuthError("请检查输入信息。");
  } catch (e) {
    if (e instanceof AuthError) return reply({ error: e.message }, e.status);
    return reply({ error: "账号服务暂时不可用，请稍后再试。" }, 500);
  }
}

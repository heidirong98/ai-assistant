import test from "node:test";
import assert from "node:assert/strict";
import { GET, POST } from "../app/api/auth/route";
import {
  GET as pushInfo,
  POST as changePush,
} from "../app/api/mobile/push/route";
import { store } from "../lib/store";
test("域名模式关闭初始化，并只签发带 Secure 的主机 Cookie", async (t) => {
  process.env.ZHIXING_DB = ":memory:";
  process.env.ZHIXING_ORIGIN = "https://study.example";
  t.after(() => store().close());
  const url = "https://study.example/api/auth";
  const headers = {
    host: "study.example",
    origin: "https://study.example",
    "content-type": "application/json",
  };
  const password = "a private test passphrase";
  const send = (action: string) =>
    POST(
      new Request(url, {
        method: "POST",
        headers,
        body: JSON.stringify({ username: "study", password, action }),
      }),
    );
  assert.deepEqual(await GET(new Request(url, { headers })).json(), {
    mode: "locked",
  });
  assert.equal((await send("setup")).status, 403);
  await store().auth.setup("study", password);
  const login = await send("login");
  assert.equal(login.status, 200);
  const cookie = login.headers.get("set-cookie")!;
  assert.match(cookie, /^__Host-zhixing=/);
  assert.match(cookie, /; Secure/i);
  assert.doesNotMatch(cookie, /domain=/i);
  const signed = { ...headers, cookie: cookie.split(";")[0] };
  const path = "https://study.example/api/mobile/push";
  const status = async () =>
    pushInfo(new Request(path, { headers: signed })).json();
  const info = await status();
  assert.match(info.key, /^B[\w-]{86}$/);
  assert.deepEqual(Object.keys(info).sort(), ["at", "key"]);
  const change = (data: object) =>
    changePush(
      new Request(path, {
        method: "POST",
        headers: signed,
        body: JSON.stringify(data),
      }),
    );
  const subscription = {
    endpoint: "https://web.push.apple.com/device",
    keys: { p256dh: info.key, auth: "x".repeat(22) },
  };
  assert.equal((await change({ subscription, at: "25:59" })).status, 400);
  assert.equal((await change({ subscription, at: "21:15" })).status, 204);
  assert.deepEqual(await status(), { ...info, at: "21:15" });
  assert.equal((await change({ action: "disable" })).status, 204);
  assert.deepEqual(await status(), info);
});

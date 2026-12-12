import test from "node:test";
import assert from "node:assert/strict";
import { GET, POST } from "../app/api/auth/route";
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
});

import { createHash, randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import type { DatabaseSync } from "node:sqlite";

export const SESSION_SECONDS = 7 * 24 * 60 * 60;
export class AuthError extends Error {
  constructor(
    message: string,
    readonly status = 400,
  ) {
    super(message);
  }
}
type Owner = {
  username: string;
  salt: string;
  digest: string;
  attempts: number;
  until_ms: number;
};
const tokenHash = (token: string) =>
  createHash("sha256").update(token).digest("hex");
const derive = (password: string, salt: string) =>
  new Promise<Buffer>((resolve, reject) => {
    scrypt(
      password,
      salt,
      64,
      { N: 2 ** 17, r: 8, p: 1, maxmem: 192 * 1024 * 1024 },
      (error, value) => (error ? reject(error) : resolve(value)),
    );
  });
function validate(password: string) {
  if ([...password].length < 15 || password.length > 256 || !password.trim())
    throw new AuthError(
      "请设置至少 15 个字符的密码，建议使用容易记住的长短语。",
    );
}
export function accountStore(db: DatabaseSync, now: () => number) {
  db.exec(`
 CREATE TABLE IF NOT EXISTS owner (
   id INTEGER PRIMARY KEY CHECK(id=1), username TEXT NOT NULL,
   salt TEXT NOT NULL, digest TEXT NOT NULL, attempts INTEGER DEFAULT 0, until_ms INTEGER DEFAULT 0
 );
 CREATE TABLE IF NOT EXISTS sessions (
   token_hash TEXT PRIMARY KEY, expires_ms INTEGER NOT NULL
 );
 CREATE TRIGGER IF NOT EXISTS revoke_after_change AFTER UPDATE OF digest ON owner
 BEGIN DELETE FROM sessions; END;
 `);
  const owner = () =>
    db.prepare("SELECT * FROM owner WHERE id=1").get() as Owner | undefined;
  function user(token: string) {
    if (!/^[a-f0-9]{64}$/.test(token)) return null;
    const row = db
      .prepare(
        "SELECT username FROM owner JOIN sessions ON owner.id=1 WHERE token_hash=? AND expires_ms>?",
      )
      .get(tokenHash(token), now());
    return row ? String(row.username) : null;
  }
  function issue(digest: string) {
    db.prepare("DELETE FROM sessions WHERE expires_ms<=?").run(now());
    const token = randomBytes(32).toString("hex");
    const result = db
      .prepare(
        "INSERT INTO sessions SELECT ?,? FROM owner WHERE id=1 AND digest=?",
      )
      .run(tokenHash(token), now() + SESSION_SECONDS * 1000, digest);
    if (!result.changes) throw new AuthError("账号已更新，请重新登录。", 401);
    return token;
  }
  // Bound the memory used by concurrent scrypt jobs in this single-user service.
  let busy = false;
  async function serial(action: () => Promise<string>) {
    if (busy) throw new AuthError("正在验证账号，请稍后重试。", 429);
    busy = true;
    try {
      return await action();
    } finally {
      busy = false;
    }
  }
  async function verify(username: string, password: string) {
    const record = owner();
    if (!record) throw new AuthError("请先在本机设置账号。", 409);
    const time = now();
    const count = record.until_ms > time ? record.attempts : 0;
    if (count >= 5)
      throw new AuthError("尝试次数过多，请在一分钟后重试。", 429);
    const hash = await derive(password, record.salt);
    if (
      !timingSafeEqual(hash, Buffer.from(record.digest, "hex")) ||
      username !== record.username
    ) {
      db.prepare(
        "UPDATE owner SET attempts=?,until_ms=? WHERE id=1 AND digest=?",
      ).run(count + 1, count ? record.until_ms : time + 60000, record.digest);
      throw new AuthError("账号或密码不正确。", 401);
    }
    db.prepare(
      "UPDATE owner SET attempts=0,until_ms=0 WHERE id=1 AND digest=?",
    ).run(record.digest);
    return record;
  }
  return {
    configured: () => !!owner(),
    user,
    setup: (username: string, password: string) =>
      serial(async () => {
        if (owner()) throw new AuthError("账号已创建，请直接登录。", 409);
        if (
          !username.trim() ||
          username.trim().length > 40 ||
          /[\u0000-\u001f\u007f]/.test(username)
        )
          throw new AuthError("请填写 1 到 40 个字符的账号。");
        validate(password);
        const salt = randomBytes(16).toString("hex");
        const hash = (await derive(password, salt)).toString("hex");
        if (
          !db
            .prepare(
              "INSERT OR IGNORE INTO owner(id,username,salt,digest) VALUES(1,?,?,?)",
            )
            .run(username.trim(), salt, hash).changes
        )
          throw new AuthError("账号已创建，请直接登录。", 409);
        return issue(hash);
      }),
    login: (username: string, password: string) =>
      serial(async () => {
        const record = await verify(username.trim(), password);
        return issue(record.digest);
      }),
    logout(token: string) {
      db.prepare("DELETE FROM sessions WHERE token_hash=?").run(
        tokenHash(token),
      );
    },
    change: (token: string, current: string, password: string) =>
      serial(async () => {
        const username = user(token);
        if (!username) throw new AuthError("登录已失效，请重新登录。", 401);
        validate(password);
        const record = await verify(username, current);
        const salt = randomBytes(16).toString("hex");
        const hash = (await derive(password, salt)).toString("hex");
        if (
          !db
            .prepare(
              "UPDATE owner SET salt=?,digest=? WHERE id=1 AND digest=? AND EXISTS (SELECT 1 FROM sessions WHERE token_hash=? AND expires_ms>?)",
            )
            .run(salt, hash, record.digest, tokenHash(token), now()).changes
        )
          throw new AuthError("登录已失效，请重新登录。", 401);
        return issue(hash);
      }),
  };
}

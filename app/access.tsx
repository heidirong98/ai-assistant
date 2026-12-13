import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import {
  ArrowLeft,
  ArrowRight,
  ChevronDown,
  Eye,
  EyeOff,
  LockKeyhole,
  LogOut,
  UserRound,
} from "lucide-react";
import { Courtyard } from "./courtyard";
import { announceLogout, watchLogout } from "./logout";
import { confirmLogout } from "./use-draft-warning";
import "./access.css";

type Identity =
  | { mode: "loading" | "error" | "setup" | "login" | "locked" }
  | { mode: "ready"; username: string };
type Action = "login" | "setup" | "password" | "logout";
export async function submit(action: Action, form?: HTMLFormElement) {
  const fields = form ? Object.fromEntries(new FormData(form)) : {};
  if (fields.confirm !== undefined && fields.password !== fields.confirm)
    return "两次密码不一致，请重新确认。";
  delete fields.confirm;
  try {
    const response = await fetch("/api/auth", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action, ...fields }),
    });
    const result = await response.json();
    if (!response.ok) return result.error || "操作失败，请再试一次。";
    if (action === "logout") announceLogout();
    return "";
  } catch {
    return "暂时无法连接知行，请稍后再试。";
  }
}
function Password({
  title,
  name = "password",
  fresh = false,
}: {
  title: string;
  name?: string;
  fresh?: boolean;
}) {
  const [visible, toggle] = useState(false);
  const label = visible ? "隐藏" : "显示";
  return (
    <div className="auth-field">
      <label htmlFor={"auth-" + name}>{title}</label>
      <div className="auth-input">
        <LockKeyhole size={17} aria-hidden />
        <input
          name={name}
          id={"auth-" + name}
          autoComplete={fresh ? "new-password" : "current-password"}
          type={visible ? "text" : "password"}
          placeholder={
            fresh && name !== "confirm"
              ? "至少 15 个字符，可使用长短语"
              : "请" +
                (name === "confirm" ? "再次" : "") +
                "输入" +
                (name === "confirm" ? "新密码" : title)
          }
          maxLength={256}
          required
        />
        <button
          type="button"
          aria-label={label + title}
          onClick={() => toggle(!visible)}
        >
          {visible ? <EyeOff size={18} /> : <Eye size={18} />}
        </button>
      </div>
    </div>
  );
}
export function Credentials({
  action,
  done,
}: {
  action: Exclude<Action, "logout">;
  done: () => void;
}) {
  const [error, report] = useState("");
  const [busy, start] = useState(false);
  const setup = action === "setup",
    editing = action === "password";
  async function send(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    start(true);
    report("");
    const message = await submit(action, e.currentTarget);
    if (message) report(message);
    else done();
    start(false);
  }
  return (
    <form method="post" className="auth-form" onSubmit={send}>
      {editing ? (
        <Password title="当前密码" name="currentPassword" />
      ) : (
        <div className="auth-field">
          <label htmlFor="auth-username">账号</label>
          <div className="auth-input">
            <UserRound size={17} aria-hidden />
            <input
              id="auth-username"
              name="username"
              autoCapitalize="none"
              autoCorrect="off"
              autoComplete="username"
              placeholder={setup ? "设置你的登录账号" : "请输入账号"}
              spellCheck={false}
              maxLength={40}
              required
            />
          </div>
        </div>
      )}
      <Password
        title={editing ? "新密码" : "密码"}
        fresh={action !== "login"}
      />
      {action !== "login" && <Password title="确认密码" name="confirm" fresh />}
      {error && (
        <p role="alert" className="auth-error">
          {error}
        </p>
      )}
      <button type="submit" disabled={busy} className="primary">
        {busy
          ? "请稍候…"
          : editing
            ? "保存新密码"
            : setup
              ? "创建账号并进入"
              : "登录知行"}
        <ArrowRight size={17} />
      </button>
    </form>
  );
}
export function Access({
  brand,
  children,
}: {
  brand: ReactNode;
  children: (username: string) => ReactNode;
}) {
  const [identity, set] = useState<Identity>({ mode: "loading" });
  const [gate, showGate] = useState(false);
  useEffect(() => {
    let version = 0;
    async function check() {
      const seq = ++version;
      try {
        const response = await fetch("/api/auth", { cache: "no-store" });
        if (!response.ok) throw Error();
        const data = await response.json();
        if (version === seq) set(data);
      } catch {
        if (version === seq)
          set((previous) =>
            previous.mode === "ready" ? previous : { mode: "error" },
          );
      }
    }
    const stopWatching = watchLogout(() => {
      version++;
      showGate(false);
      set({ mode: "login" });
    });
    function visible() {
      if (!document.hidden) void check();
    }
    function expired() {
      version++;
      showGate(true);
      set({ mode: "login" });
    }
    check();
    window.addEventListener("zhixing-expired", expired);
    document.addEventListener("visibilitychange", visible);
    window.addEventListener("focus", check);
    window.addEventListener("pageshow", check);
    return () => {
      version++;
      window.removeEventListener("zhixing-expired", expired);
      stopWatching();
      document.removeEventListener("visibilitychange", visible);
      window.removeEventListener("focus", check);
      window.removeEventListener("pageshow", check);
    };
  }, []);
  if (identity.mode === "ready") return children(identity.username);
  if (identity.mode === "loading")
    return <div className="loading">{brand}</div>;
  const setup = identity.mode === "setup";
  if (identity.mode !== "error" && !gate)
    return (
      <Courtyard
        brand={brand}
        authMode={identity.mode}
        onEnterStudy={() => showGate(true)}
      />
    );
  return (
    <div className="access">
      <div className="access-card">
        <div className="ink-scroll">
          {brand}
          <div className="scroll-poem">
            纸上得来终觉浅
            <br />
            绝知此事要躬行<span>知行</span>
          </div>
        </div>
        <section className="access-body" aria-labelledby="access-title">
          {identity.mode !== "error" && (
            <button
              type="button"
              className="link access-back"
              onClick={() => showGate(false)}
            >
              <ArrowLeft size={15} />
              返回公开前庭
            </button>
          )}
          {identity.mode === "error" || identity.mode === "locked" ? (
            <>
              <h1 id="access-title">
                {identity.mode === "locked" ? "等待账号初始化" : "暂时无法连接"}
              </h1>
              <p>
                {identity.mode === "locked"
                  ? "请先在本机创建私人账号，再通过域名进入私密内院。"
                  : "请确认知行正在运行，并检查访问地址。"}
              </p>
              <button className="plain" onClick={() => location.reload()}>
                重新加载
              </button>
            </>
          ) : (
            <>
              <h1 id="access-title">{setup ? "创建私人账号" : "步入内院"}</h1>
              <p>
                {setup
                  ? "首次使用只需设置一次。外人访问仅见公开前庭，未公开的笔记、推演和模型配置仅你可见。"
                  : "登录你的个人书房，继续未决的问题、复盘与涵泳。"}
              </p>
              <Credentials
                key={identity.mode}
                action={setup ? "setup" : "login"}
                done={() => location.reload()}
              />
            </>
          )}
        </section>
      </div>
    </div>
  );
}
export function Account({ username }: { username: string }) {
  const [open, show] = useState(false);
  const [notice, say] = useState("");
  const [error, report] = useState("");
  return (
    <section className="box account-panel">
      <div className="row spread">
        <h2>
          <UserRound />
          我的账号
        </h2>
        <button
          className="plain"
          onClick={async () => {
            if (!confirmLogout()) return;
            const message = await submit("logout");
            if (message) report(message);
          }}
        >
          <LogOut size={16} />
          退出登录
        </button>
      </div>
      <div className="row spread">
        <strong>{username}</strong>
        <button
          className="link"
          aria-expanded={open}
          onClick={() => {
            say("");
            show(!open);
          }}
        >
          {open ? "取消修改" : "修改密码"}
          <ChevronDown size={16} />
        </button>
      </div>
      {open && (
        <>
          <p>保存后其他设备需要重新登录。</p>
          <Credentials
            action="password"
            done={() => {
              show(false);
              say("密码已更新，其他设备已退出登录。");
            }}
          />
        </>
      )}
      {notice && <p role="status">{notice}</p>}
      {error && (
        <p className="auth-error" role="alert">
          {error}
        </p>
      )}
    </section>
  );
}

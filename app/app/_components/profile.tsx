import { useEffect, useState } from "react";
import {
  ArrowUpRight,
  Bell,
  LogOut,
  Share,
  Smartphone,
  Monitor,
} from "lucide-react";
import { confirmLogout } from "../../use-draft-warning";
import { Credentials, submit } from "../../access";
import { privateFetch } from "../../session";
import { post, type Book } from "./use-book";
import css from "../mobile.module.css";

export function Login({ book }: { book: Book }) {
  const { mode } = book.auth;
  const setup = mode === "setup";
  const locked = mode === "locked" || mode === "error";
  return (
    <section className={css.card}>
      <h2>
        {mode === "error"
          ? "暂时无法连接"
          : mode === "locked"
            ? "等待初始化"
            : setup
              ? "创建私人账号"
              : "进入私人书房"}
      </h2>
      <p className={css.muted}>
        {locked
          ? mode === "locked"
            ? "请先在本机初始化私人账号。"
            : "请检查网络连接后再试。"
          : setup
            ? "首次使用仅需创建一次。"
            : "使用知行网页版的账号，继续阅读、快记与复盘。"}
      </p>
      {locked ? (
        <button className={css.primary} onClick={book.refresh}>
          重新加载
        </button>
      ) : (
        <Credentials
          key={mode}
          action={setup ? "setup" : "login"}
          done={book.refresh}
        />
      )}
    </section>
  );
}
function Reminders({ book }: { book: Book }) {
  const [status, load] = useState<{
    key: string | null;
    at: string | null;
  } | null>(null);
  const [time, select] = useState("20:30");
  const [busy, start] = useState(false);
  const [hint, show] = useState("");
  useEffect(() => {
    privateFetch("/api/mobile/push", { cache: "no-store" })
      .then(async (r) => {
        if (!r.ok) throw Error();
        const info = await r.json();
        load(info);
        if (info.at) select(info.at);
        if (!info.key) show("在正式 HTTPS 站点启用提醒。");
        else if (!(
          "Notification" in window &&
          "PushManager" in window &&
          "serviceWorker" in navigator
        ))
          show("请从 iPhone 主屏幕打开知行后再开启提醒。");
      })
      .catch(() => show("暂时无法读取订阅状态。"));
  }, []);
  async function change(disable: boolean) {
    if (!status?.key || busy) return;
    start(true);
    try {
      if (disable) {
        await post({ action: "disable" }, "/api/mobile/push");
        load({ ...status, at: null });
        book.say("本设备提醒已关闭");
        const reg = await navigator.serviceWorker?.getRegistration("/app");
        const old = await reg?.pushManager.getSubscription();
        await old?.unsubscribe().catch(() => false);
      } else {
        if ((await Notification.requestPermission()) !== "granted") {
          book.say("未获得权限，请在通知设置中允许知行发送提醒。");
          return;
        }
        const reg = await navigator.serviceWorker.getRegistration("/app");
        if (!reg?.active) {
          book.say("提醒服务尚未准备好，请刷新后重试。");
          return;
        }
        const key = Uint8Array.from(
          atob(status.key.replaceAll("-", "+").replaceAll("_", "/")),
          (c) => c.charCodeAt(0),
        );
        const subscription =
          (await reg.pushManager.getSubscription()) ??
          (await reg.pushManager.subscribe({
            userVisibleOnly: true,
            applicationServerKey: key,
          }));
        await post({ subscription, at: time }, "/api/mobile/push");
        load({ ...status, at: time });
        book.say("已保存每日提醒");
      }
    } catch {
      book.say("设置未完成，请检查通知权限和网络。");
    } finally {
      start(false);
    }
  }
  return (
    <details className={css.card}>
      <summary>
        <Bell size={18} />
        成长提醒{status?.at && " · " + status.at}
      </summary>
      <p className={css.muted}>
        {hint ||
          "每天一次（北京时间）。锁屏只显示通用提示，点开后再看自己的思考。退出或登录过期后停止。"}
      </p>
      {status?.key && !hint && (
        <div className={css.split}>
          <input
            type="time"
            aria-label="每日提醒时间"
            value={time}
            onChange={(e) => select(e.target.value)}
          />
          <button
            disabled={busy || !time || time === status.at}
            onClick={() => change(false)}
            className={css.primary}
          >
            {status.at ? "更新时间" : "开启提醒"}
          </button>
        </div>
      )}
      {status?.at && (
        <button
          className={css.link}
          disabled={busy}
          onClick={() => change(true)}
        >
          关闭 {status.at} 提醒
        </button>
      )}
    </details>
  );
}
function Pair({ book }: { book: Book }) {
  const [token, show] = useState("");
  async function pair(action: string) {
    if (
      action === "pair" &&
      book.paired &&
      !confirm("重新配对会使之前的令牌失效。继续吗？")
    )
      return;
    try {
      const { token } = await post({ action });
      show(token || "");
      await book.refresh();
      if (!token) book.say("已撤销 Mac 同步权限");
    } catch {
      book.say("操作失败，请检查连接。");
    }
  }
  return (
    <details className={css.card}>
      <summary>
        <Monitor size={18} />
        Mac 自选摘要 · {book.paired ? "已配对" : "未配对"}
      </summary>
      <p className={css.muted}>
        可在 Mac 选择一个文件或专用目录。同步脚本只发送带 [知行]
        标记的行，令牌只能追加私密记录。请勿分享令牌。
      </p>
      {token && (
        <div>
          <small>仅此次显示，请保存到本机安全位置</small>
          <code className={css.key}>{token}</code>
          <button className={css.link} onClick={() => show("")}>
            隐藏令牌
          </button>
        </div>
      )}
      <div className={css.split}>
        <button onClick={() => pair("pair")} className={css.link}>
          {book.paired ? "重新配对" : "生成配对令牌"}
        </button>
        {book.paired && (
          <button className={css.link} onClick={() => pair("revoke")}>
            撤销配对
          </button>
        )}
      </div>
    </details>
  );
}
export function Profile({ book }: { book: Book }) {
  const { state, auth } = book;
  const ready = auth.mode === "ready";
  return (
    <div className={css.stack}>
      {ready ? (
        <section className={css.identity}>
          <small>私人书房</small>
          <h2>{state.name}</h2>
          <div className={css.stats}>
            <div className={css.stat}>
              <strong>{state.notes.length}</strong>
              <span>条思考</span>
            </div>
            <div className={css.stat}>
              <strong>{state.read.length}</strong>
              <span>篇阅读</span>
            </div>
            <div className={css.stat}>
              <strong>{state.done.length}</strong>
              <span>次练习</span>
            </div>
          </div>
        </section>
      ) : (
        <Login book={book} />
      )}
      <details className={css.card}>
        <summary>
          <Smartphone size={18} />
          添加到 iPhone
        </summary>
        <p className={css.muted}>
          在 Safari 打开本页，轻点分享 <Share size={15} />
          ，选择「添加到主屏幕」，从主屏幕进入随身书房。
        </p>
      </details>
      {ready && (
        <>
          <a className={css.link} href="/#model">
            模型接入与自动成长 <ArrowUpRight size={17} />
          </a>
          <Reminders book={book} />
          <Pair book={book} />
        </>
      )}
      <a href="/" className={css.link}>
        打开知行网页版 <ArrowUpRight size={17} />
      </a>
      {ready && (
        <button
          className={css.link}
          onClick={async () => {
            if (!confirmLogout(!!book.queue.length, !!book.plans.current.size))
              return;
            const error = await submit("logout");
            if (error) book.say(error);
            else {
              window.history.replaceState(null, "", "/app");
              window.scrollTo(0, 0);
            }
          }}
        >
          <LogOut size={16} />
          退出登录
        </button>
      )}
    </div>
  );
}

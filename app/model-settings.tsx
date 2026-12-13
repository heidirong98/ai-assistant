import { useEffect, useRef, useState, type ReactNode } from "react";
import { privateFetch } from "./session";
import { AssistantError, requestAssistant } from "./assistant-stream";
import {
  ArrowUpRight,
  CheckCircle2,
  CircleAlert,
  Cloud,
  KeyRound,
  LoaderCircle,
  Orbit,
  PlugZap,
  Settings2,
  Waves,
} from "lucide-react";
import type { ModelInfo } from "../lib/model";
import "./model-settings.css";

function ToolCheck({
  version,
  disabled = false,
}: {
  version: string;
  disabled?: boolean;
}) {
  const controller = useRef<AbortController | null>(null);
  const [status, show] = useState("");
  const [waiting, setWaiting] = useState(false);
  useEffect(() => () => controller.current?.abort(), []);
  async function check() {
    if (controller.current) return;
    controller.current = new AbortController();
    setWaiting(true);
    show("");
    try {
      await requestAssistant(
        { action: "probe", modelVersion: version },
        controller.current.signal,
      );
      show("测试通过，当前模型能调用工具并读回结果。");
    } catch (e) {
      show(
        e instanceof AssistantError
          ? e.message
          : "测试中断，请检查连接后重试。",
      );
    } finally {
      controller.current = null;
      setWaiting(false);
    }
  }
  return (
    <div className="model-tools">
      <button
        type="button"
        disabled={disabled || waiting}
        className="link"
        onClick={check}
      >
        <PlugZap size={15} />
        {waiting ? "正在验证…" : "测试工具调用"}
      </button>
      <small>
        用随机标记验证多步助手，最多调用两次模型，可能计费。不发送书房内容。
      </small>
      {status && <p role="status">{status}</p>}
    </div>
  );
}

const providers = [
  { name: "自定义", icon: Settings2, baseUrl: "", model: "", link: "" },
  {
    name: "DeepSeek",
    icon: Waves,
    baseUrl: "https://api.deepseek.com",
    model: "deepseek-flash",
    link: "https://api-docs.deepseek.com/zh-cn/",
  },
  {
    name: "OpenAI",
    icon: Orbit,
    baseUrl: "https://api.openai.com/v1",
    model: "gpt-4.1-mini",
    link: "https://developers.openai.com/api/reference/resources/chat/subresources/completions/methods/create",
  },
  {
    name: "阿里云百炼",
    icon: Cloud,
    baseUrl: "",
    model: "",
    link: "https://help.aliyun.com/zh/model-studio/compatibility-of-openai-with-dashscope",
  },
];
function presetFor(baseUrl: string) {
  if (/\.maas\.aliyuncs\.com\/compatible-mode\/v1$/.test(baseUrl)) return 3;
  return Math.max(
    0,
    providers.findIndex((p) => p.baseUrl === baseUrl),
  );
}
type Job = "test" | "save" | "clear" | "disable";
type Result = {
  text: string;
  error?: boolean;
  verification?: string;
  connected?: boolean;
};
export function ModelSettings({
  info,
  changed,
  firstRun,
}: {
  info: ModelInfo;
  changed: (v: ModelInfo) => void;
  firstRun?: {
    rev: number;
    preview: ReactNode;
    enable: (version: string) => Promise<boolean>;
  };
}) {
  const [index, select] = useState(
    info.restricted && !info.baseUrl ? 1 : presetFor(info.baseUrl),
  );
  const [baseUrl, setBase] = useState(info.baseUrl || providers[index].baseUrl);
  const [model, setModel] = useState(info.model || providers[index].model);
  const [key, setKey] = useState("");
  const [job, start] = useState<Job | null>(null);
  const [result, report] = useState<Result | null>(null);
  const check = useRef<HTMLInputElement>(null);
  const [permission, grant] = useState<string>();
  // A connection test is never consent. The optional first run is bound to
  // the displayed recipient, model and saved goal, and lasts for this form only.
  const offer = baseUrl.trim() && model.trim() ? firstRun : undefined;
  const scope = offer && JSON.stringify([index, baseUrl, model, offer.rev]);
  const activation = permission && permission === scope ? offer : undefined;
  if (permission && !activation) grant(undefined);
  const provider = providers[index];
  const canReuse = info.hasKey && baseUrl.trim() === info.baseUrl;
  const active = info.enabled;
  const unchanged = active && model.trim() === info.model && canReuse && !key;
  const ready = !!(model.trim() && baseUrl.trim() && (key.trim() || canReuse));
  const verified = result?.verification;
  const connected = unchanged && result?.connected;
  const badge = connected
    ? "连接成功"
    : unchanged && result?.error
      ? "测试失败"
      : active
        ? "已配置"
        : info.hasKey
          ? "已停用"
          : "本地引导";
  function pick(i: number) {
    if (index === i) return;
    select(i);
    setKey("");
    report(null);
    const p = providers[i];
    const restore = !!info.baseUrl && presetFor(info.baseUrl) === i;
    setBase(restore ? info.baseUrl : p.baseUrl);
    setModel(restore ? info.model : p.model);
  }
  async function run(action: Job) {
    if (job) return;
    if (
      action === "clear" &&
      !confirm(
        info.envAvailable
          ? "清除网页保存的配置，并恢复环境变量中的模型？"
          : "清除服务端保存的模型地址、名称和密钥？",
      )
    )
      return;
    start(action);
    report(null);
    try {
      async function submit(operation: Job, verification?: string) {
        const fields =
          operation === "test" || operation === "save"
            ? { baseUrl, model, key }
            : {};
        const res = await privateFetch("/api/model", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: operation,
            version: info.version,
            ...fields,
            verification,
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          report({
            text: data.error || "无法更新配置，请稍后重试。",
            error: true,
          });
          return null;
        }
        return data;
      }
      let verification = verified;
      if (action === "test" || (action === "save" && !verified)) {
        const probe = await submit("test");
        if (!probe) return;
        verification = probe.verification;
        if (action === "test") {
          report({
            connected: true,
            verification,
            text:
              "连接成功 · " +
              probe.elapsedMs +
              " ms" +
              (unchanged
                ? "，已收到模型回复。"
                : "。保存后生效，无需重复测试。"),
          });
          return;
        }
      }
      const next: ModelInfo | null = await submit(action, verification);
      if (next) {
        changed(next);
        setBase(next.baseUrl);
        setModel(next.model);
        setKey("");
        select(presetFor(next.baseUrl));
        if (action === "save" && activation) {
          if (
            !check.current?.checked ||
            !(await activation.enable(next.version))
          )
            report({
              error: true,
              text: "模型已启用，自动成长未开启。请刷新后核对下方的目标和授权。",
            });
          return;
        }
        report({
          connected: action === "save",
          text:
            action === "save"
              ? "连接成功，已启用 " + next.model + "。"
              : action === "disable"
                ? "已切换到本地引导，配置已保留。"
                : next.enabled
                  ? "已恢复环境变量配置。"
                  : "已清除网页配置，当前使用本地引导。",
        });
      }
    } catch {
      report({
        text: "无法连接知行服务，请检查网络后重试。",
        error: true,
      });
    } finally {
      start(null);
    }
  }
  if (info.managed) {
    return (
      <section className="box model-panel" aria-labelledby="model-title">
        <h2 id="model-title">
          <PlugZap />
          模型接入
        </h2>
        <div className="model-current">
          {active
            ? "服务端已配置 " + info.model
            : "服务端未配置可用模型，当前使用本地引导。"}
        </div>
        <p className="model-help">
          此实例显式启用了只读模式（ZHIXING_MODEL_MODE=env）。如需在网页配置，请在服务端取消该设置后重启。
        </p>
        {active && <ToolCheck key={info.version} version={info.version} />}
      </section>
    );
  }
  return (
    <section className="box model-panel" aria-labelledby="model-title">
      <div className="row spread">
        <h2 id="model-title">
          <PlugZap />
          模型接入
        </h2>
        <span className={"model-state " + (connected ? "on" : "")}>
          {badge}
        </span>
      </div>
      <div className="model-current">
        {active ? (
          <span>
            当前使用 <strong>{info.model}</strong> ·{" "}
            {new URL(info.baseUrl).host}
            {info.source === "env" && " · 环境变量"}
          </span>
        ) : (
          <span>
            {info.source === "invalid"
              ? "无法读取模型配置。请检查地址权限或清除后重新填写。"
              : firstRun
                ? "长期目标已保存。测试连接不会发送书房内容。"
                : "先连接你的模型，再在下方设置长期目标。测试连接不会发送书房内容。"}
          </span>
        )}
        {active && (
          <button
            type="button"
            disabled={!!job}
            className="link"
            onClick={() => run("disable")}
          >
            切换到本地引导
          </button>
        )}
      </div>
      <fieldset className="provider-pick" disabled={!!job}>
        <legend>服务商</legend>
        <div>
          {providers.map((p, i) => (
            <button
              key={p.name}
              type="button"
              aria-pressed={i === index}
              onClick={() => pick(i)}
            >
              <p.icon size={17} />
              {p.name}
            </button>
          ))}
        </div>
      </fieldset>
      <div className="provider-info">
        <span>
          {index === 3
            ? "请从百炼控制台复制对应工作空间和地域的兼容地址。"
            : index === 0
              ? info.restricted
                ? "自定义地址需由服务端 ZHIXING_MODEL_BASE_URLS 许可。也可以直接选择预设服务商。"
                : "适用于兼容 OpenAI Chat Completions 的服务。"
              : "已填入官方地址和示例模型，请确认账号已开通该模型。"}
        </span>
        {provider.link && (
          <a href={provider.link} target="_blank" rel="noreferrer">
            官方文档
            <ArrowUpRight size={14} />
          </a>
        )}
        {provider.name === "DeepSeek" && (
          <a
            href="https://platform.deepseek.com/api_keys"
            target="_blank"
            rel="noreferrer"
          >
            管理 API Key
            <ArrowUpRight size={14} />
          </a>
        )}
      </div>
      <div className="model-fields">
        <label>
          API 地址<span className="field-caption">Base URL</span>
          <input
            type="url"
            autoCapitalize="off"
            autoCorrect="off"
            autoComplete="off"
            spellCheck={false}
            disabled={!!job}
            readOnly={!!provider.baseUrl}
            maxLength={500}
            value={baseUrl}
            onChange={(e) => {
              setBase(e.target.value);
              setKey("");
              report(null);
            }}
            placeholder={
              index === 3
                ? "粘贴百炼兼容地址，含 /compatible-mode/v1"
                : "https://api.example.com/v1"
            }
          />
        </label>
        <label>
          模型 ID
          <input
            value={model}
            autoComplete="off"
            spellCheck={false}
            autoCapitalize="off"
            maxLength={100}
            disabled={!!job}
            onChange={(e) => {
              setModel(e.target.value);
              report(null);
            }}
            placeholder="服务商提供的模型名称"
          />
        </label>
        <label className="key-field">
          API Key
          <span className="field-caption">
            {canReuse ? "已配置 · 留空沿用" : "个人密钥"}
          </span>
          <div>
            <KeyRound size={17} />
            <input
              type="password"
              autoComplete="new-password"
              spellCheck={false}
              maxLength={4096}
              disabled={!!job}
              value={key}
              onChange={(e) => {
                setKey(e.target.value);
                report(null);
              }}
              placeholder={
                canReuse
                  ? "需要更换时输入新密钥"
                  : "仅填写可信服务的密钥，无需 Bearer 前缀"
              }
            />
          </div>
        </label>
      </div>
      <p className="model-help">
        测试只发送一句话，可能产生费用。通过后才能保存。密钥以明文保存在服务端受限文件中，不随笔记导出。变更配置会暂停自动成长。
      </p>
      {offer && (
        <div className="model-enroll">
          <label>
            <input
              type="checkbox"
              ref={check}
              checked={!!activation}
              disabled={!!job}
              onChange={(e) => grant(e.target.checked ? scope : undefined)}
            />
            接通后，允许此模型使用已保存的目标与书房资料，立即生成今日行动并开启自动成长
          </label>
          {offer.preview}
        </div>
      )}
      {result && (
        <div
          className={"model-result " + (result.error ? "error" : "")}
          role={result.error ? "alert" : "status"}
        >
          {result.error ? (
            <CircleAlert size={17} />
          ) : (
            <CheckCircle2 size={17} />
          )}
          {result.text}
        </div>
      )}
      <div className="model-ops">
        <button
          type="button"
          className="plain"
          disabled={!ready || !!job}
          onClick={() => run("test")}
        >
          {job === "test" && <LoaderCircle size={15} />}
          {job === "test" ? "正在测试…" : "测试连接"}
        </button>
        <button
          type="button"
          className="primary"
          disabled={!!job || unchanged || !ready}
          onClick={() => run("save")}
        >
          {job === "save"
            ? "正在启用…"
            : activation
              ? verified
                ? "保存并开启自动成长"
                : "测试并开启自动成长"
              : verified
                ? "保存并启用"
                : "测试并启用"}
        </button>
        {(info.source === "file" || info.source === "invalid") && (
          <button
            type="button"
            className="link reset-model"
            disabled={!!job}
            onClick={() => run("clear")}
          >
            {info.envAvailable ? "恢复环境配置" : "清除配置"}
          </button>
        )}
      </div>
      {unchanged && (
        <ToolCheck key={info.version} version={info.version} disabled={!!job} />
      )}
    </section>
  );
}

// Server only. Never add the credential to State or to a client component.
import { randomUUID, createHmac } from "node:crypto";
import {
  readFileSync,
  mkdirSync,
  renameSync,
  writeFileSync,
  rmSync,
} from "node:fs";
import { dirname } from "node:path";

export type ModelInfo = {
  managed: boolean;
  restricted: boolean;
  source: "none" | "file" | "env" | "invalid";
  model: string;
  baseUrl: string;
  enabled: boolean;
  version: string;
  hasKey: boolean;
  envAvailable: boolean;
};
type Connection = { baseUrl: string; model: string; key: string };
type Snapshot = { info: ModelInfo; key: string; useEnvKey: boolean };
export class ModelError extends Error {
  constructor(
    message: string,
    readonly status = 400,
  ) {
    super(message);
  }
}
export function modelFailure(e: unknown) {
  const err =
    e instanceof ModelError
      ? e
      : new ModelError("无法读写模型配置，请检查服务端目录权限。", 500);
  return Response.json(
    { error: err.message },
    { status: err.status, headers: { "Cache-Control": "no-store" } },
  );
}
export function normalizeBase(input: unknown) {
  if (
    typeof input !== "string" ||
    !input.trim() ||
    input.length > 500 ||
    /[\s?#\\{}<>]/.test(input.trim())
  )
    throw new ModelError("请填写完整的 API 地址，不含参数、占位符或片段。");
  let url: URL;
  try {
    url = new URL(input.trim());
  } catch {
    throw new ModelError("地址格式有误，需包含 https://。");
  }
  const loopback = ["127.0.0.1", "localhost", "[::1]"].includes(url.hostname);
  if (
    (url.protocol !== "https:" && !(loopback && url.protocol === "http:")) ||
    url.username ||
    url.password
  )
    throw new ModelError(
      "云端地址必须使用 HTTPS，不能在网址中填写账号或密钥。",
    );
  const path = url.pathname
    .replace(/\/+$/, "")
    .replace(/\/chat\/completions$/, "");
  if (/\/(responses|messages|models|completions)$/.test(path))
    throw new ModelError("请使用 Chat Completions 兼容的根地址。");
  return url.origin + path;
}
function modelName(model: unknown) {
  if (
    typeof model !== "string" ||
    !model.trim() ||
    model.trim().length > 100 ||
    /[\s\u0000-\u001f]/.test(model.trim())
  )
    throw new ModelError("请填写服务商提供的模型 ID，不能含空格。");
  return model.trim();
}
function apiKey(key: unknown) {
  if (
    typeof key !== "string" ||
    !key.trim() ||
    key.length > 4096 ||
    !/^[!-~]+$/.test(key.trim())
  )
    throw new ModelError("请填写该地址对应的 API 密钥，不要带 Bearer 前缀。");
  return key.trim();
}
function envConnection(env: Partial<NodeJS.ProcessEnv>): Connection | null {
  if (!env.AI_BASE_URL || !env.AI_MODEL || !env.AI_KEY) return null;
  try {
    return {
      baseUrl: normalizeBase(env.AI_BASE_URL),
      model: modelName(env.AI_MODEL),
      key: apiKey(env.AI_KEY),
    };
  } catch {
    return null;
  }
}
type RequestData = Record<string, unknown>;
export function modelStore(
  file = process.env.ZHIXING_MODEL_FILE || ".zhixing/model.json",
  env: Partial<NodeJS.ProcessEnv> = process.env,
) {
  const managed = env.ZHIXING_MODEL_MODE === "env";
  const restricted = !!env.ZHIXING_ORIGIN;
  // A web form on a hosted instance must not turn the server into an arbitrary
  // HTTP client. Match the complete normalized base, also when loading a file.
  function webBase(value: unknown) {
    const url = normalizeBase(value);
    if (!restricted) return url;
    const trusted = [
      "https://api.deepseek.com",
      "https://api.deepseek.com/v1",
      "https://api.openai.com/v1",
      "https://dashscope.aliyuncs.com/compatible-mode/v1",
      "https://dashscope-intl.aliyuncs.com/compatible-mode/v1",
      "https://dashscope-us.aliyuncs.com/compatible-mode/v1",
      ...(env.ZHIXING_MODEL_BASE_URLS || "")
        .split(",")
        .map((s) => s.trim().replace(/\/+$/, "")),
      envConnection(env)?.baseUrl,
    ];
    if (
      url.startsWith("https://") &&
      (trusted.includes(url) ||
        /^https:\/\/[a-z0-9-]+\.[a-z0-9-]+\.maas\.aliyuncs\.com\/compatible-mode\/v1$/.test(
          url,
        ))
    )
      return url;
    throw new ModelError(
      "请选择支持的服务商，或将自定义 HTTPS 根地址加入服务端 ZHIXING_MODEL_BASE_URLS。",
    );
  }
  function requireEditable() {
    if (managed)
      throw new ModelError("模型由服务端管理，网页无法更改配置。", 403);
  }
  function read(): Snapshot {
    const defaults = envConnection(env);
    const empty: ModelInfo = {
      managed,
      restricted,
      source: "none",
      model: "",
      baseUrl: "",
      enabled: false,
      hasKey: false,
      version: "none",
      envAvailable: !!defaults,
    };
    function environment(): Snapshot {
      if (!defaults) return { info: empty, key: "", useEnvKey: false };
      const { baseUrl, model, key } = defaults;
      const version = createHmac("sha256", key)
        .update(JSON.stringify([baseUrl, model]))
        .digest("hex");
      return {
        info: {
          ...empty,
          source: "env",
          version,
          baseUrl,
          model,
          enabled: true,
          hasKey: true,
        },
        key,
        useEnvKey: true,
      };
    }
    if (managed) return environment();
    try {
      const entry = JSON.parse(readFileSync(file, "utf8"));
      const baseUrl = webBase(entry.baseUrl),
        model = modelName(entry.model);
      if (
        typeof entry.enabled !== "boolean" ||
        typeof entry.version !== "string"
      )
        throw new Error();
      const useEnvKey = entry.useEnvKey === true;
      const key = useEnvKey
        ? defaults?.baseUrl === baseUrl
          ? defaults.key
          : ""
        : apiKey(entry.key);
      return {
        info: {
          ...empty,
          source: "file",
          baseUrl,
          model,
          enabled: entry.enabled && !!key,
          version: createHmac("sha256", key)
            .update(
              JSON.stringify([entry.version, baseUrl, model, entry.enabled]),
            )
            .digest("hex"),
          hasKey: !!key,
        },
        key,
        useEnvKey,
      };
    } catch (error) {
      if ((error as NodeJS.ErrnoException)?.code !== "ENOENT")
        return {
          info: { ...empty, source: "invalid", version: "invalid" },
          key: "",
          useEnvKey: false,
        };
      return environment();
    }
  }
  function current(version: unknown) {
    const s = read();
    if (version !== s.info.version)
      throw new ModelError("模型设置已变更，请刷新页面后重试。", 409);
    return s;
  }
  function resolve(data: RequestData, s: Snapshot) {
    const baseUrl = webBase(data.baseUrl),
      model = modelName(data.model);
    const provided = typeof data.key === "string" && !!data.key.trim();
    if (!provided && baseUrl !== s.info.baseUrl)
      throw new ModelError("新增或更换地址后，请重新填写 API 密钥。");
    const key = apiKey(provided ? data.key : s.key);
    if (
      (baseUrl.includes(key) && key.length >= 8) ||
      (model.includes(key) && key.length >= 8)
    )
      throw new ModelError("密钥只能填在 API Key 一栏。");
    return { baseUrl, model, key, useEnvKey: !provided && s.useEnvKey };
  }
  function update(data: RequestData) {
    requireEditable();
    const s = current(data.version);
    if (data.action === "clear") {
      rmSync(file, { force: true });
      return read().info;
    }
    if (data.action !== "save" && data.action !== "disable")
      throw new ModelError("未知的设置操作。");
    const enabled = data.action === "save";
    const { baseUrl, model, key, useEnvKey } = resolve(
      enabled ? data : s.info,
      s,
    );
    const body = {
      baseUrl,
      model,
      enabled,
      useEnvKey,
      key: useEnvKey ? undefined : key,
      version: randomUUID(),
    };
    mkdirSync(dirname(file), { recursive: true, mode: 0o700 });
    const tmp = file + "." + randomUUID();
    try {
      writeFileSync(tmp, JSON.stringify(body), { mode: 0o600, flag: "wx" });
      renameSync(tmp, file);
    } finally {
      rmSync(tmp, { force: true });
    }
    return read().info;
  }
  return {
    info: () => read().info,
    active(version?: unknown): Connection | null {
      const { info, key } = version === undefined ? read() : current(version);
      return info.enabled
        ? { baseUrl: info.baseUrl, model: info.model, key }
        : null;
    },
    candidate(data: RequestData): Connection {
      requireEditable();
      const { baseUrl, model, key } = resolve(data, current(data.version));
      return { baseUrl, model, key };
    },
    update,
  };
}

const messagesByStatus: Record<number, string> = {
  400: "服务商拒绝了请求，请核对模型 ID 和 Chat Completions 兼容性。",
  401: "认证失败（401）。请从所选服务商复制完整的 API 密钥，核对服务地址后重试。",
  402: "账户余额不足（402）。请在服务商控制台检查可用余额。",
  403: "服务商拒绝访问，请检查密钥权限、地区和模型授权。",
  404: "未找到接口或模型，请确认 API 地址与模型 ID。",
  429: "请求频率过高或额度不足，请稍后重试并检查用量。",
};
export async function complete(
  connection: Connection,
  messages: { role: "user" | "system"; content: string }[],
  request: typeof fetch = fetch,
) {
  try {
    const res = await request(connection.baseUrl + "/chat/completions", {
      method: "POST",
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(45000),
      headers: {
        "Content-Type": "application/json",
        Authorization: "Bearer " + connection.key,
      },
      body: JSON.stringify({
        model: connection.model,
        messages,
        stream: false,
      }),
    });
    if (!res.ok) {
      await res.body?.cancel();
      throw new ModelError(
        messagesByStatus[res.status] || "模型服务暂时不可用，请稍后重试。",
        502,
      );
    }
    const json = await res.json().catch((error) => {
      if (error instanceof SyntaxError) return null;
      throw error;
    });
    const answer = json?.choices?.[0]?.message?.content;
    if (typeof answer !== "string" || !answer.trim())
      throw new ModelError(
        "服务没有返回有效的回答，请检查模型和接口格式。",
        502,
      );
    return answer.replaceAll(connection.key, "[已隐藏]").slice(0, 12000);
  } catch (e) {
    if (e instanceof ModelError) throw e;
    if (e instanceof Error && e.name === "TimeoutError")
      throw new ModelError("等待模型超过 45 秒，请稍后重试。", 504);
    throw new ModelError("未能连接模型服务，请检查网络和 API 地址。", 502);
  }
}

import { beijingDay } from "./reflections.mjs";
import {
  rankedMemories,
  skillEvidence,
  memorySource,
  validMemory,
  memoryKinds,
  type MemoryDraft,
} from "./discussion";
import { initial, type State, type Message } from "./state";
import { readEvidence, searchEvidence, type Evidence } from "./knowledge";
import {
  safeWebUrl,
  supportsWeb,
  validDraft,
  type AgentStep,
  type FollowupDraft,
} from "./followups";
import {
  ModelError,
  type Connection,
  type ToolCall,
  type ToolSpec,
} from "./model";
import type { GrowthView } from "./growth";
import { summary } from "./growth-prompt";
import { recapContext } from "./growth-recaps";

type Source =
  | Evidence
  | {
      id: string;
      kind: "网页";
      title: string;
      url: string;
      excerpt: string;
      content: string;
    };
type Params = Record<string, unknown>;
type Tool = {
  name: string;
  label: string;
  description: string;
  fields: Record<string, "string" | "number" | "integer">;
  required: string[];
  execute: (args: Params) => { detail: string; data: unknown } | undefined;
};

function comparison({ before, after, controlBefore, controlAfter }: Params) {
  const ok = (n: unknown): n is number =>
    typeof n === "number" && Number.isFinite(n) && Math.abs(n) <= 1e12;
  if (!ok(before) || !ok(after)) return;
  const round = (n: number) => Number(n.toFixed(6));
  const delta = round(after - before);
  const percent =
    before === 0 ? null : round(((after - before) / before) * 100);
  if (percent !== null && !Number.isFinite(percent)) return;
  const detail = before + " → " + after + "，变化量 " + delta;
  if (controlBefore === undefined && controlAfter === undefined)
    return {
      detail:
        detail +
        (percent === null ? "，基数为零" : "，变化率 " + percent + "%"),
      data: { delta, percent },
    };
  if (!ok(controlBefore) || !ok(controlAfter)) return;
  const controlDelta = round(controlAfter - controlBefore);
  const adjustedDelta = round(delta - controlDelta);
  return {
    detail:
      detail +
      "。" +
      controlBefore +
      " → " +
      controlAfter +
      "，对照变化 " +
      controlDelta +
      "，相差 " +
      adjustedDelta,
    data: { delta, percent, controlDelta, adjustedDelta },
  };
}

// Only the exact search phrase reviewed by the owner can leave for web search.
// This capability is never exposed as an arbitrary network tool to the model.
export async function searchWeb(
  connection: Connection,
  query: string,
  signal: AbortSignal,
  request: typeof fetch,
) {
  if (
    !supportsWeb(connection.baseUrl) ||
    !query.trim() ||
    [...query].length > 128
  )
    throw new ModelError("请核对搜索地址或公开搜索词。");
  try {
    signal.throwIfAborted();
    const res = await request("https://api.deepseek.com/v1/tools/search", {
      method: "POST",
      headers: {
        Authorization: "Bearer " + connection.key,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ query, count: 4, need_content: true }),
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.any([signal, AbortSignal.timeout(15000)]),
    });
    if (!res.ok) {
      await res.body?.cancel();
      throw Error();
    }
    const { results } = await res.json();
    if (!Array.isArray(results)) throw Error();
    const pages: Source[] = [];
    for (const item of results.slice(0, 4)) {
      if (
        !safeWebUrl(item?.url) ||
        item.url.includes(connection.key) ||
        typeof item?.title !== "string"
      )
        continue;
      const text = item.summary || item.snippet || item.content;
      if (typeof text !== "string" || !text.trim()) continue;
      pages.push({
        id: "web:" + pages.length,
        kind: "网页",
        url: item.url,
        title: item.title.replaceAll(connection.key, "[已隐藏]").slice(0, 120),
        excerpt: text.replaceAll(connection.key, "[已隐藏]").slice(0, 800),
        content:
          typeof item.content === "string"
            ? item.content
                .replaceAll(connection.key, "[已隐藏]")
                .slice(0, 18000)
            : "",
      });
    }
    return pages;
  } catch {
    signal.throwIfAborted();
    throw new ModelError(
      "网页搜索未完成，请检查 DeepSeek 搜索权限或关闭联网后重试。",
      502,
    );
  }
}

export function agentTools(
  scope: State,
  book: boolean,
  growth: GrowthView | undefined,
  emit: (step: AgentStep) => void,
) {
  const sources: Source[] = [];
  let memory: MemoryDraft | undefined;
  let proposal: FollowupDraft | undefined;
  const seen = new Set<string>();
  const steps: AgentStep[] = [];
  const record = (label: string, detail: string) => {
    const step = { label, detail };
    steps.push(step);
    emit(step);
  };
  function register(hits: Source[]) {
    return hits.flatMap((source) => {
      let index = sources.findIndex((s) => s.id === source.id);
      if (index < 0) {
        if (sources.length >= 16) return [];
        index = sources.push(source) - 1;
      }
      return [
        {
          ref: index + 1,
          kind: source.kind,
          title: source.title,
          excerpt: source.excerpt,
          ...(source.kind === "网页"
            ? { host: new URL(source.url).host, hasContent: !!source.content }
            : {}),
        },
      ];
    });
  }
  const found = (hits: Source[]) => {
    const matches = register(hits);
    return {
      detail: matches.length
        ? "找到 " + matches.length + " 条材料"
        : "没有符合条件的材料",
      data: matches,
    };
  };
  const tools: Tool[] = [
    {
      name: "propose_memory",
      label: "起草记忆",
      description:
        "用户明确要求时拟一条待确认的第一人称记忆，text 最多580字，kind 必须是" +
        memoryKinds.join("、") +
        "之一。不会写入长期记忆。",
      fields: { kind: "string", text: "string" },
      required: ["kind", "text"],
      execute(args) {
        if (memory || !validMemory(args)) return;
        memory = { kind: args.kind, text: args.text.trim() };
        return {
          detail: memory.kind + " · 待确认",
          data: { pending: true, ...memory },
        };
      },
    },
    {
      name: "search_study",
      label: book ? "检索书房" : "检索内置选读",
      description: book
        ? "用简短主题词查资料。可换不同关键词找反例，或用 kind 限定 思考、复盘、跟进、藏书、短读、练习、推演 中的一种。跟进是待验证的建议，历史推演包含未验证的助手发言。"
        : "用主题词查内置材料。kind 可选短读、练习。无权访问私密书房。",
      fields: { query: "string", kind: "string" },
      required: ["query"],
      execute({ query, kind }) {
        if (typeof query !== "string" || !query.trim() || query.length > 120)
          return;
        return found(
          searchEvidence(
            book ? scope : initial,
            query,
            [],
            typeof kind === "string" ? kind : undefined,
          ).slice(0, 5),
        );
      },
    },
    {
      name: "read_source",
      label: "查看原文与关联记录",
      description:
        "根据本次已返回的 ref 阅读原文和关联的假设、复盘或出处。offset 是可选起始位置，后续使用返回的 next。网页仅在 hasContent 为 true 时可分段查看搜索结果附带的正文。",
      fields: { ref: "integer", offset: "integer" },
      required: ["ref"],
      execute({ ref, offset = 0 }) {
        if (
          typeof ref !== "number" ||
          typeof offset !== "number" ||
          offset < 0 ||
          offset > 150000
        )
          return;
        const source = sources[ref - 1];
        if (!source) return;
        if (source.kind === "网页") {
          const end = offset + 1800;
          const section = source.content.slice(offset, end);
          if (!section) return;
          return {
            detail: "网页 [" + ref + "] · 正文片段",
            data: {
              ref,
              section,
              next: end < source.content.length ? end : undefined,
            },
          };
        }
        const result = readEvidence(scope, source, offset);
        if (!result?.section) return;
        const linked = register(result.linked);
        return {
          detail:
            source.kind + " [" + ref + "] · 关联 " + linked.length + " 条",
          data: { ...result, ref, linked },
        };
      },
    },
    {
      name: "compare_numbers",
      label: "核算变化",
      description:
        "计算同口径的前后变化量和百分比。若有对照组，同时传 controlBefore、controlAfter，返回两组变化量之差 adjustedDelta。禁止虚构数据。",
      fields: {
        before: "number",
        after: "number",
        controlBefore: "number",
        controlAfter: "number",
      },
      required: ["before", "after"],
      execute: comparison,
    },
    {
      name: "draft_followup",
      label: "拟定跟进",
      description:
        "拟一份待用户确认的验证计划。action 为一个可执行的动作，verify 为具体可观察的验证标准，各不超过 320 字。days 为几天后回看，1 到 30。此工具不会保存笔记或安排通知。",
      fields: { action: "string", verify: "string", days: "integer" },
      required: ["action", "verify", "days"],
      execute(args) {
        if (proposal || !validDraft(args)) return;
        proposal = {
          action: args.action.trim(),
          verify: args.verify.trim(),
          days: args.days,
        };
        return {
          detail: "建议 " + proposal.days + " 天后回看，等待确认",
          data: { pending: true, ...proposal },
        };
      },
    },
  ];
  if (book)
    tools.push(
      {
        name: "recall_memories",
        label: "回看记忆",
        description:
          "按可迁移的能力或问题查用户确认的记忆，query 如支付意愿、因果推理。无匹配时可换词。以本人新反馈修正旧假设。",
        fields: { query: "string" },
        required: ["query"],
        execute({ query }) {
          if (typeof query !== "string" || !query.trim() || query.length > 120)
            return;
          const rows = rankedMemories(query, scope.notes);
          const hits = rows
            .filter((r) => r.score)
            .sort(
              (a, b) =>
                Number(!!b.note.memoryCorrected) -
                Number(!!a.note.memoryCorrected),
            );
          return found(
            hits.slice(0, 5).map(({ note }) => ({
              id: "note:" + note.id,
              kind: "思考" as const,
              title:
                (note.memoryCorrected ? "本人已纠正 · " : "小橘记忆 · ") +
                note.body.slice(0, 24),
              excerpt: note.body.slice(0, 600),
            })),
          );
        },
      },
      {
        name: "review_capability",
        label: "对照能力练习",
        description:
          "query 填一项通用能力的具体机制，例如商业付费、因果验证。跨主题按时间对照记忆、本人思考与实践，检验迁移，留意反例。匹配只是线索，不是能力评级。",
        fields: { query: "string" },
        required: ["query"],
        execute({ query }) {
          if (typeof query !== "string" || !query.trim() || query.length > 120)
            return;
          return found(
            skillEvidence(query, scope.notes).map((n) => ({
              id: "note:" + n.id,
              kind: n.kind === "复盘" ? ("复盘" as const) : ("思考" as const),
              title:
                beijingDay(new Date(n.time)) +
                " · " +
                (n.source === memorySource ? "已确认记忆" : n.kind) +
                " · " +
                n.body.slice(0, 24),
              excerpt: [
                n.body.slice(0, 320),
                n.outcome && "结果：" + n.outcome.slice(0, 160),
                n.takeaway && "定见：" + n.takeaway.slice(0, 120),
              ]
                .filter(Boolean)
                .join("\n"),
            })),
          );
        },
      },
      {
        name: "find_results",
        label: "核对实践结果",
        description:
          "对照原假设找真实结果。可用关键词 query 限定范围，不传则看最近的复盘、纠正和有结果的记录。再用 read_source 查原始问题。",
        fields: { query: "string" },
        required: [],
        execute({ query }) {
          if (
            query !== undefined &&
            (typeof query !== "string" || query.length > 120)
          )
            return;
          const notes = scope.notes
            .filter(
              (n) =>
                n.kind === "复盘" ||
                n.outcome?.trim() ||
                n.takeaway?.trim() ||
                n.source.startsWith("判断纠正"),
            )
            .sort((a, b) => b.time - a.time);
          const filter = { ...initial, notes };
          const text = typeof query === "string" ? query.trim() : "";
          return found(
            searchEvidence(
              filter,
              text,
              text ? [] : notes.slice(0, 4).map((n) => "note:" + n.id),
            )
              .filter((s) => s.id.startsWith("note:"))
              .slice(0, 5),
          );
        },
      },
    );
  if (growth)
    tools.push({
      name: "review_progress",
      label: "回看目标与判断",
      description:
        "回看当前长期目标下近期的行动、验证标准、实践反馈及周月回顾。旧判断和回顾是待核实的线索，优先参考本人的最新结果。",
      fields: {},
      required: [],
      execute() {
        const days = [
          ...(growth.today ? [growth.today] : []),
          ...growth.history,
        ]
          .filter((item) => item.goal === growth.goal)
          .slice(0, 5);
        const data = days.map((item, index) => {
          const feedback = scope.notes
            .filter((n) => n.followUpId === item.id)
            .sort((a, b) => b.time - a.time)
            .slice(0, 2);
          const refs = feedback.map((note) => "note:" + note.id);
          // Resolve the latest judgment's sources against live records. Never
          // reintroduce an old excerpt for a deleted or edited document.
          const evidence =
            index === 0
              ? item.evidence.slice(0, 2).map((entry) => entry.id)
              : [];
          const ids = [...refs, ...evidence];
          const records = ids.length ? searchEvidence(scope, "", ids) : [];
          return {
            ...summary(item),
            feedback: register(
              records.filter((entry) => refs.includes(entry.id)),
            ),
            evidence: register(
              records.filter((entry) => evidence.includes(entry.id)),
            ),
          };
        });
        return {
          detail: "回看 " + data.length + " 次判断",
          data: {
            goal: growth.goal,
            days: data,
            recaps: recapContext(growth.recaps),
          },
        };
      },
    });
  const schemas: ToolSpec[] = tools.map((t) => ({
    type: "function",
    function: {
      name: t.name,
      description: t.description,
      parameters: {
        type: "object",
        properties: Object.fromEntries(
          Object.entries(t.fields).map(([key, type]) => [key, { type }]),
        ),
        required: t.required,
        additionalProperties: false,
      },
    },
  }));
  function execute(call: ToolCall, sensitive: (value: string) => boolean) {
    const tool = tools.find((t) => t.name === call.function.name);
    const deny = (why: string) => {
      record(tool?.label || "工具未开放", why);
      return { error: why };
    };
    if (!tool) return deny("不在本次授权范围");
    let args: Params;
    try {
      args = JSON.parse(call.function.arguments);
    } catch {
      return deny("参数无法识别");
    }
    if (
      !args ||
      typeof args !== "object" ||
      Array.isArray(args) ||
      tool.required.some((k) => !Object.hasOwn(args, k)) ||
      Object.entries(args).some(([k, v]) => {
        if (!Object.hasOwn(tool.fields, k)) return true;
        const type = tool.fields[k];
        return type === "integer"
          ? !Number.isSafeInteger(v)
          : typeof v !== type;
      })
    )
      return deny("参数不符合工具定义");
    // Check decoded values, not JSON spelling or schema field names.
    if (
      Object.values(args).some(
        (value) => typeof value === "string" && sensitive(value),
      )
    )
      throw new ModelError("工具参数无效，已取消本次推演。", 502);
    const key = tool.name + JSON.stringify(args, Object.keys(args).sort());
    if (seen.has(key)) return deny("重复操作已跳过，请根据已有材料作答");
    seen.add(key);
    const result = tool.execute(args);
    if (!result) return deny("没有可用的材料编号或参数超出范围");
    record(tool.label, result.detail);
    return result.data;
  }
  function cite(text: string) {
    const used = new Set<number>();
    const answer = text.replace(/\[(\d+)\]/g, (match, digits) => {
      const ref = Number(digits);
      if (!sources[ref - 1]) return "［来源未核实］";
      used.add(ref);
      return match;
    });
    const refs: NonNullable<Message["sources"]> = sources.flatMap((s, i) =>
      used.has(i + 1)
        ? [
            {
              ref: i + 1,
              id: s.id,
              title: s.title,
              kind: s.kind,
              ...(s.kind === "网页" ? { url: s.url } : {}),
            },
          ]
        : [],
    );
    return { answer, sources: refs };
  }
  return {
    schemas,
    steps,
    execute,
    cite,
    register,
    record,
    get memory() {
      return memory;
    },
    get proposal() {
      return proposal;
    },
    get count() {
      return seen.size;
    },
  };
}

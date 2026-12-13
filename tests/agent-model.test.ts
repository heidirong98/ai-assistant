import test from "node:test";
import assert from "node:assert/strict";
import {
  modelStep,
  testToolSupport,
  complete,
  ModelError,
  type ModelMessage,
} from "../lib/model";

const endpoint = {
  baseUrl: "https://mock.example/v1",
  model: "example",
  key: "only-for-tool-tests",
};
const tools = [
  {
    type: "function" as const,
    function: {
      name: "search_study",
      description: "查资料",
      parameters: { type: "object", properties: {} },
    },
  },
];
const messages: ModelMessage[] = [{ role: "user", content: "先找上次的实验" }];
const answer = (message: unknown, finish_reason = "stop") =>
  Response.json({ choices: [{ message, finish_reason }] });

test("工具连通性检查要求模型真正使用工具和读取返回值，最多请求两次", async () => {
  const call = {
    id: "probe",
    type: "function",
    function: { name: "read_marker", arguments: "{}" },
  };
  let count = 0;
  await testToolSupport(endpoint, () => true, {
    request: async (_, init) => {
      const body = JSON.parse(String(init?.body));
      count++;
      if (count === 1) {
        assert.deepEqual(
          body.tools.map(
            (t: { function: { name: string } }) => t.function.name,
          ),
          ["read_marker"],
        );
        return answer({
          tool_calls: [call],
          reasoning_content: "provider-field",
        });
      }
      assert.equal(body.messages.at(-2).reasoning_content, "provider-field");
      assert.equal(body.messages.at(-1).tool_call_id, "probe");
      return answer({ content: body.messages.at(-1).content });
    },
  });
  assert.equal(count, 2);
  for (const first of [
    { content: "OK" },
    { tool_calls: [call] },
    {
      tool_calls: [
        { ...call, function: { name: "search_study", arguments: "{}" } },
      ],
    },
  ]) {
    let done = false;
    await assert.rejects(
      testToolSupport(endpoint, () => true, {
        request: async () => {
          if (done) return answer({ content: "OK" });
          done = true;
          return answer(first);
        },
      }),
      ModelError,
    );
  }
});

test("多步模型适配器支持原生工具调用和同轮上下文，普通问答仍是单次请求", async () => {
  const call = {
    id: "call_1",
    type: "function",
    function: { name: "search_study", arguments: '{"query":"实验"}' },
  };
  const responses = [
    answer(
      {
        content: null,
        reasoning_content: "provider-only",
        tool_calls: [call],
        other: "unused",
      },
      "tool_calls",
    ),
    answer({ content: "结论。" }),
    answer({ content: "快速问答。" }),
  ];
  const frames: Record<string, unknown>[] = [];
  const request: typeof fetch = async (url, init) => {
    assert.equal(url, endpoint.baseUrl + "/chat/completions");
    assert.equal(init?.redirect, "error");
    assert.ok(init?.signal);
    frames.push(JSON.parse(String(init?.body)));
    return responses.shift()!;
  };
  const step = await modelStep(endpoint, messages, tools, { request });
  assert.deepEqual(step.tool_calls, [call]);
  assert.ok(!("other" in step));
  const finish = await modelStep(
    endpoint,
    [
      ...messages,
      step,
      { role: "tool", tool_call_id: call.id, content: "1 条实验" },
    ],
    [],
    { request },
  );
  assert.equal(finish.content, "结论。");
  assert.deepEqual(frames[0].tools, tools);
  assert.equal((frames[1].messages as ModelMessage[])[1].role, "assistant");
  assert.ok(JSON.stringify(frames[1]).includes("provider-only"));
  assert.equal(
    await complete(endpoint, [{ role: "user", content: "快速" }], request),
    "快速问答。",
  );
  assert.equal(frames[2].tools, undefined);
});
test("工具请求拒绝损坏的调用、重复标识和截断回复，取消后不再访问供应商", async () => {
  const call = {
    id: "a",
    type: "function",
    function: { name: "search_study", arguments: "{}" },
  };
  for (const raw of [
    { tool_calls: [call, call] },
    { tool_calls: [{ ...call, id: "" }] },
    { tool_calls: [{ ...call, function: null }] },
    { tool_calls: "malformed" },
  ]) {
    await assert.rejects(
      modelStep(endpoint, messages, tools, {
        request: async () => answer(raw, "tool_calls"),
      }),
      ModelError,
    );
  }
  await assert.rejects(
    modelStep(endpoint, messages, tools, {
      request: async () => answer({ content: "未完成" }, "length"),
    }),
    ModelError,
  );
  let count = 0;
  await assert.rejects(
    modelStep(endpoint, messages, tools, {
      signal: AbortSignal.abort(),
      request: async () => {
        count++;
        return answer({ content: "late" });
      },
    }),
  );
  assert.equal(count, 0);
});
test("工具不兼容时说明可选的问答方式，供应商原文、密钥不回传", async () => {
  const result = await modelStep(endpoint, messages, tools, {
    request: async () => answer({ content: endpoint.key + " 完成" }),
  });
  assert.equal(result.content, "[已隐藏] 完成");
  await assert.rejects(
    modelStep(endpoint, messages, tools, {
      request: async () => new Response(endpoint.key, { status: 400 }),
    }),
    (error: ModelError) => {
      assert.match(error.message, /工具.*快速问答/);
      assert.ok(!error.message.includes(endpoint.key));
      return true;
    },
  );
});

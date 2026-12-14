import test from "node:test";
import assert from "node:assert/strict";
import { relatedThought } from "../lib/discussion";
test("阅读和提问时提示相关思考，排除原条目和常用词", () => {
  const n = {
    id: "one",
    time: 1,
    source: "社区养老",
    kind: "问题",
    body: "我觉得托育服务以后会怎样？",
  };
  assert.equal(relatedThought("养老与托育如何结合？", [n])?.note.id, "one");
  assert.equal(relatedThought("养老与托育如何结合？", [n], "one"), undefined);
  assert.equal(relatedThought("我觉得以后可能需要讨论", [n]), undefined);
});

// Keep the stored answer readable as text, including in exports and previews.
export const answerStyle = [
  "先用一两句直接给出结论和关键条件，用 **粗体** 标出最值得记住的一句话。简单问题自然简答即可。长回答每段只讲一件事，段间空一行，必要时用简短的 Markdown 小标题或列表。",
  "根据内容选择表达方式。若有两三个并列观点，每个观点单独一段，以 **简短小标题** 加空格开头，接具体解释或例子。逐项比较可用带表头的 Markdown 表格。确有先后关系时可独立一行用短语和 → 串起步骤。不要为排版编造因果、数字或分类。",
  "不要输出 HTML，不要把整篇回复包在代码块里。保留事实依据、适用范围和不确定性。",
].join("\n");

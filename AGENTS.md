# 知行项目开发约定

每完成一个开发任务，默认按以下流程交付，除非用户对本次任务另有要求。

1. 运行与本次改动相关的测试和检查。常用命令为 `pnpm check`、`pnpm test`、`pnpm build` 和 `pnpm smoke`。运行接口测试前先完成构建。测试失败时先修复并复测，未通过前不提交、不推送。
2. 检查 `git status` 和差异，只暂存本次任务的文件或改动片段。排除无关修改、个人数据、密钥和构建产物。
3. 检查暂存区后执行 `git commit`，提交信息写清本次改动。随后执行 `git push`，推送到当前任务分支对应的远端分支。不得用强制推送覆盖远端改动。
4. 核对远端分支已包含本次提交，向用户简报测试结果、提交号和推送状态。如遇权限、网络或分支冲突，保留本地成果并明确说明尚未推送的内容。

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

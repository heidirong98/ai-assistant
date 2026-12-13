# 知行项目开发约定

## 界面与交互设计（默认执行）

凡是会改变用户所见或操作方式的任务，都先走以下流程，再按下方流程交付。小修复按影响范围缩小检查，纯后端任务可略过设计步骤。用户已选的方向直接沿用，无需反复确认。

1. **先走一遍，再写代码。** 先读 [产品方向](docs/product.md)、[知行设计规范](DESIGN.md) 和涉及的平台说明。用脱敏数据跑通原流程，写清谁在什么情境下要完成什么、当前要点几次、切几页、哪里容易中断，以及改完怎样验收。
2. **让重要方案可以试。** 新的核心流程或明显改版，先用同一场景做 2–3 个可操作的方案，比较任务路径、首屏重点、操作后的反馈和出错后的恢复。允许改变原有信息结构。已有用户选定的原型就按该原型落实。其余情况给出推荐和取舍，在已授权范围内继续，涉及隐私、发布或不可逆操作时沿用原有确认边界。
3. **按任务使用设计技能。** 默认用 `personal-ui-design` 核对个人使用情境，用 `interface-design` 推敲层级、控件与状态，用 `impeccable` 评审、精简并打磨成品。需要查平台惯例、配色或无障碍规范时用 `ui-ux-pro-max`。先读相应技能，选用与任务有关的部分。技能或自动检查不可用时，按本节和设计规范逐项人工验证。
4. **让知行有连续的体验。** 每屏有清楚的下一步，优先原地完成，保留来源、草稿和返回位置。区分本机暂存、已同步、等待复核和实际结果。模型接收范围清晰，发送前可核对，保留无模型用法。今日只突出一件值得做的事。让疲惫的人愿意主动点开，能立即得到回应，也能歇一下、直接写或随时停下。趣味互动不替用户填结果，不靠倒计时、连续打卡或扣分催促。延续东方书房、松绿纸墨和克制的动效。复用现有组件与语义变量，稳定的新规则同步到 `DESIGN.md`，避免多份规范互相矛盾。
5. **在真实页面上强制评审。** 用临时库在浏览器操作主要路径，按改动范围覆盖桌面和手机（含 320px 窄屏）。同尺寸、同内容截图比较，检查首屏、中文断行、触控、键盘焦点、减弱动态效果、加载、空态、长内容、失败和重试。涉及私密数据时检查未登录、退出与跨端冲突。发现问题修正后重走路径并复看截图。截图不含真实私人内容，不随源码提交。
6. **用体验验收。** 除工程检查外，交付时说明改前改后的操作成本、是否看得懂下一步、关键时刻的反馈与知行独有的细节。注明实际验证过的设备或模拟环境及未验证项。自动扫描和构建通过不能替代操作验收。

## 代码交付

每完成一个开发任务，默认按以下流程交付，除非用户对本次任务另有要求。

1. 运行与本次改动相关的测试和检查。常用命令为 `pnpm check`、`pnpm test`、`pnpm build` 和 `pnpm smoke`。运行接口和浏览器测试前先完成构建。界面任务默认再跑 `pnpm test:ui`，移动端再用 `ZHIXING_UI_ENGINE=webkit pnpm test:ui` 复核，环境准备见 [运行与开发](README.md#运行与开发)。测试失败时先修复并复测，未通过前不提交、不推送。
2. 检查 `git status` 和差异，只暂存本次任务的文件或改动片段。排除无关修改、个人数据、密钥和构建产物。
3. 检查暂存区后执行 `git commit`，提交信息写清本次改动。随后执行 `git push`，推送到当前任务分支对应的远端分支。不得用强制推送覆盖远端改动。
4. 核对远端分支已包含本次提交，向用户简报测试结果、提交号和推送状态。如遇权限、网络或分支冲突，保留本地成果并明确说明尚未推送的内容。

## 阿里云版本发布

用户确认某个版本可以上线后，由 Agent 按 [知行阿里云发布手册](docs/aliyun-release.md) 继续执行发布、验收和必要的回退。已有明确授权时无需重复确认。绑定用户确认的提交，不随分支移动。仅完成开发、提交、推送或修改文档时不触发生产部署。

分别报告 GitHub 推送状态和阿里云上线状态。缺少已授权的服务器访问方式时，说明阻塞点和待发布的提交。日常更新必须保留云端数据库与配置，禁止用本机书房覆盖线上数据。

## iPhone 移动端

- 先读 [移动端开发与验收](docs/mobile/README.md)。同一仓库、单 Next.js 工程、单容器和同一份 SQLite。保留桌面端 `/`，移动端使用 `/app`，复用现有同源 API 和账号，不新增工作区、跨域放行或独立服务。
- 移动界面和私有组件放在 `app/app/`，用 CSS Modules 隔离样式。移动专属资源放在 `public/mobile/`。Service Worker 从 `/sw.js` 注册，作用域限定为 `/app`。不缓存私密页面、API、账号或推送内容。
- 快记只增量提交，默认私密。Mac 仅允许同步用户明确选出的摘要。移动端变更须验证桌面端兼容、离线重试、未登录隔离和上传包清单。

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

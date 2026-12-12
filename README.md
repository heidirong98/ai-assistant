# 知行 · 个人书房

一个在本机运行的 TypeScript 学习工作台，支持专题阅读、练习、问题记录和复盘。默认使用本地引导，可选接入大模型。

[产品方向与路线图](docs/product.md) · [技术架构与 API](docs/architecture.md) · [首版规格](docs/superpowers/specs/2026-12-12-zhixing-design.md) · [开发与验收清单](docs/superpowers/plans/2026-12-12-zhixing.md) · [视觉素材](docs/art.md)

![知行山水图](public/mountain.png)

## 启动

需要 Node.js 22.17 或更高版本和 pnpm 10。Mac 上从 GitHub 下载或克隆后，在项目根目录运行以下命令。第一行让脚本可以双击，第二行启动本机服务并打开 [知行](http://127.0.0.1:3210)。

```sh
chmod u+x ./启动知行.command
./启动知行.command
```

以后可直接双击「启动知行.command」。运行期间保留终端窗口，按 Control + C 退出。也可以跳过脚本，按下方「运行与开发」使用 pnpm 启动。

## 第一次使用

1. 在「设置」里把默认称呼「行者」改成喜欢的名字。
2. 回到「今日」，选择轻松、专注或探索。选择只在当天生效，影响专题排序和助手的时间建议。诗句按星期轮换。
3. 打开一篇短文，用「写下思考」保存问题。在「思考」中可修改和删除。按 ⌘ K 可以检索笔记、原文和课程。
4. 在「学习」里选一个方向。每个方向有三次入门练习，点「完成练习」后下次会打开尚未完成的第一项。「成长」统计已打开文章、完成的练习、笔记和收藏，支持周复盘。

## 运行与开发

推荐 Node 22.17 以上和 pnpm 10。当前为单用户 Next.js 应用，TypeScript、React、CSS、Lucide 和 Node 内置 SQLite。只绑定 127.0.0.1，手机布局可在电脑的响应式模式预览。不要直接映射公网或局域网。新副本在本目录依次运行

```sh
pnpm install --frozen-lockfile --registry=https://registry.npmjs.org
pnpm build
pnpm start
```

更改源码后重新构建。开发时停掉原实例后用 `pnpm dev` 热更新。默认轮询文件，降低对系统文件监听器的依赖。执行 `pnpm check` 检查类型，`pnpm test` 测试存储、分流和模型配置，`pnpm build && pnpm smoke` 使用临时数据库和本机模拟模型校验生产接口。Node 可能提示 SQLite 实验性警告。

## 接入个人模型

默认的本地引导按关键词选择角色和内置练习。需要生成式问答时，打开「设置 → 模型接入」，也可以从「知行助手」点「接入模型」。

1. 选择「自定义」可使用兼容 OpenAI Chat Completions、支持 Bearer 密钥的服务。也可以选择 [DeepSeek](https://api-docs.deepseek.com/zh-cn/)、[OpenAI](https://developers.openai.com/api/reference/resources/chat/subresources/completions/methods/create) 或 [阿里云百炼](https://help.aliyun.com/zh/model-studio/compatibility-of-openai-with-dashscope)。
2. 核对 API 地址和账号可用的模型 ID，再填个人 API Key。云端地址须使用 HTTPS，保留服务商要求的路径前缀（如 `/v1`）。百炼用户请从控制台复制对应工作空间和地域的兼容地址。只向受信任的地址发送密钥。
3. 点「测试连接」会发送一条简短请求，请模型回复 OK。测试可能产生费用，不会保存配置，也不附带个人资料。若提示密钥无效，请先确认地址、密钥和账号是否匹配。
4. 点「保存并启用」，下一次提问立即使用所选模型。保存本身不调用模型。「已启用」表示选中了该配置，连通性请用「测试连接」确认。
5. 想暂停调用时点「切换到本地引导」，保留配置。再次启用相同地址可留空密钥。更换地址必须重填。点「清除配置」会删除网页保存的配置。

网页填写的密钥以明文存放在本机 `.zhixing/model.json`，文件权限为 `0600`。该目录已被 Git 忽略，工作区导出也不包含配置。不要分享这个文件。也可复制 `.env.example` 为 `.env.local`，填入 `AI_BASE_URL`、`AI_MODEL` 和 `AI_KEY` 后重启。网页配置优先。存在有效的环境配置时，「恢复环境配置」会删除网页配置并重新启用环境变量指定的模型。

## 资料与隐私

- 文章和练习来自 lib/content.ts 的内置选编，没有实时抓取。可在此处添加专题。首版用文章标题、课程和练习的序号标识进度，改动原有标题或重排课程前请先备份。
- 启用模型后，知行只将本次问题、精力档位对应的时间建议和当前关联文章交给服务商。不自动附带姓名、笔记或历史对话。当前为单轮问答，没有联网检索功能。请勿向云端发送公司内部资料或个人敏感信息。
- 个人数据保存在 data/zhixing.db，存储为单工作区快照，未单独加密。请勿录入公司内部数据或敏感信息。多窗口写入发生冲突时，请先复制草稿，再刷新旧页面。设置页支持 JSON 导出。完整备份时停止服务并复制 data 目录，恢复时停止服务并还原该目录。对话保留最近 80 次。
- 视觉素材与生成说明见 [素材记录](docs/art.md)。开发设计与验收清单位于 docs/superpowers。

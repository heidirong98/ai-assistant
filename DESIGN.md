---
name: 知行
description: 在松绿纸墨的书房里，拆一封信，原地写下今天的发现。
colors:
  pine: "#215b4c"
  pine-mobile: "#195448"
  ink: "#212e29"
  ink-deep: "#183e33"
  quiet: "#58695e"
  vermilion: "#a34527"
  paper: "#faf9f5"
  ground: "#f7f6f2"
  rice: "#fffdf7"
  surface: "#ffffff"
  soft: "#e5eee8"
  pale: "#eff3ea"
  line: "#e9e8e0"
  rule: "#e1e5d9"
typography:
  letter:
    fontFamily: '"Songti SC", "STSong", "Source Han Serif SC", "Noto Serif CJK SC", serif'
    fontSize: "23px"
    fontWeight: 650
    lineHeight: 1.48
    letterSpacing: "0.015em"
  letter-wide:
    fontFamily: '"Songti SC", "STSong", "Source Han Serif SC", "Noto Serif CJK SC", serif'
    fontSize: "32px"
    fontWeight: 650
    lineHeight: 1.42
    letterSpacing: "0.015em"
  jot-title:
    fontFamily: '"Songti SC", "STSong", "Source Han Serif SC", "Noto Serif CJK SC", serif'
    fontSize: "19px"
    fontWeight: 600
    lineHeight: 1.5
  body:
    fontFamily: '-apple-system, BlinkMacSystemFont, "PingFang SC", "Microsoft YaHei", sans-serif'
    fontSize: "15px"
    lineHeight: 1.6
  body-mobile:
    fontFamily: '-apple-system, BlinkMacSystemFont, "SF Pro Text", "PingFang SC", "Hiragino Sans GB", sans-serif'
    fontSize: "15.5px"
    lineHeight: 1.65
  reader-mobile:
    fontFamily: '"Songti SC", "STSong", "Source Han Serif SC", "Noto Serif CJK SC", serif'
    fontSize: "17px"
    lineHeight: 2
    letterSpacing: "0.03em"
  date-mobile:
    fontFamily: 'ui-monospace, "SF Mono", "SFMono-Regular", Menlo, monospace'
    fontSize: "12.5px"
    fontWeight: 500
    lineHeight: 1
rounded:
  field: "10px"
  control: "12px"
  choice: "13px"
  prompt: "14px"
  sheet: "18px"
  letter: "22px"
spacing:
  options: "8px"
  editor: "10px"
  stack-mobile: "16px"
  sheet: "20px"
  columns: "22px"
components:
  letter-paper:
    backgroundColor: "{colors.rice}"
    textColor: "{colors.ink-deep}"
    rounded: "{rounded.letter}"
    padding: "18px 20px 14px"
  letter-primary:
    backgroundColor: "{colors.pine}"
    textColor: "{colors.surface}"
    rounded: "{rounded.control}"
    padding: "11px 18px"
  letter-secondary:
    textColor: "{colors.pine}"
    rounded: "{rounded.control}"
    padding: "8px"
  letter-choice:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink-deep}"
    rounded: "{rounded.choice}"
    padding: "10px 14px"
  reply-prompt:
    backgroundColor: "{colors.pale}"
    textColor: "{colors.pine}"
    rounded: "{rounded.prompt}"
    padding: "12px 14px"
  jot-field:
    textColor: "{colors.ink}"
    rounded: "{rounded.field}"
    padding: "12px 14px"
  today-mode:
    textColor: "{colors.pine-mobile}"
  trail-period:
    backgroundColor: "{colors.soft}"
    textColor: "{colors.pine}"
    rounded: "{rounded.control}"
  find:
    rounded: "{rounded.choice}"
    padding: "0 8px 0 14px"
---

# Design System: 知行

## Overview

**Creative North Star** 「小橘来信」

下班后打开书房，小橘正坐在船头，递来一封与自己有关的信。先读一句，愿意就拆开，累了也可以陪它捞星星。随时能停下来。

江面和绢灯留在来信里。读文章、写复盘时，把最清楚的位置留给原话和正在写的字。沿用[产品方向](docs/product.md)，插画构图与来源见[知行插画](docs/art.md)。

**Key Characteristics**

- 今日只突出一件事，题目和拆信按钮同屏。
- 原地复盘，选完就有下一问，也能直接写。
- 保留出处、草稿与返回位置，用文字说清保存到了哪里。

## Colors

### Primary

松绿标出可做的事和当前位置。[全局样式](app/globals.css)的 `--pine` 在[手机书房](app/app/mobile.module.css)内加深为 `pine-mobile`。共享组件继承所在页面的 `--pine`。浅松绿 `soft` 用在选中的足迹时段，`pale` 衬托追问。

### Secondary

朱砂 `vermilion` 点在当前一步的爪印和信内状态上。灯火的暖色留给画面。保存失败时在编辑框旁说明原因和重试办法。

### Neutral

桌面铺 `paper`，手机铺 `ground`。米色信纸 `rice` 承接深松墨 `ink-deep` 的题目，`quiet` 标出处和次要操作。桌面正文用 `ink`，手机白色纸面用 `surface`。列表用 `--line` 分行，信内用 `--rule` 隔开底部操作。

## Typography

- 宋体留给来信、诗文和需要细读的原话。题目随信笺宽度从 20、23、26、28 到 32px 逐级变化。按意群断行，长文可展开，保留原换行。
- 「小橘陪你学」中超过 36 字或有换行的题目按 16px 常规字重排版，保留全文，短题沿用标题样式。
- 操作文字沿用系统无衬线字体。快记标题用 19px 宋体，输入区用 16px。日期用等宽数字，避免切换记录时跳动。
- 手机阅读正文用 17px 宋体、两倍行高。桌面文章段落用 16px、2.05 倍行高。列表摘要可以收短，打开后须能读全。

## Layout

先让人读到今天的问题，能拆信、直接写或歇一歇。选读、研习和旧记录放在下一层。

- 桌面 `/` 的内容区最宽 1510px。视口宽度不超过 900px 时侧栏收为抽屉，不超过 800px 时首页下方改为单列。[藏书列表](app/desk.module.css)从 1240px 起排两列。
- 手机 `/app` 最宽 540px，左右留白用 `--gutter`。底部五项导航避开安全区，输入框、按钮和状态文字都要能滚动到底栏上方。用 320px 窄屏检查换行和触控。
- [来信](app/letter.module.css)按容器宽度排版。窄时上图下文，宽度不超过 318px 时缩小内边距并保留操作文字。从 520px 起加宽留白，760px 起左文右图，封面按 43∶57 分栏，拆开和写信时各占一半。1060px 起用大号题目。

## Elevation & Depth

普通列表靠纸色、间距和 1px 细线分层。信笺用两层淡影（`0 3px 10px #382e1706, 0 10px 32px #302c1608`）。手机底栏用 `--shadow-dock` 和半透明底，阅读工具栏贴顶。弹出的教练菜单进入浏览器顶层，避免被纸面裁切。

## Shapes

来信外角 22px，随手记与判断足迹 18px。追问底色收至 14px，回答选项 13px，回信按钮和回信框 12px。圆角裁在插画边缘，正文、焦点框和展开菜单要看得全。

## Components

### 小橘陪你学

[学习信笺](app/tutor.tsx)保留小橘爪印、米纸和松绿按钮，长回答用单栏。首页接住原话，允许修改、只存问题或点选内置文章。目标、基础和时间放在可展开的设置里，不要求先选分类或填写问卷。

回答在前。[学习路径](app/study-path.tsx)用浅松绿承接一个下一步，完整路径可展开。反馈要有来自作答的依据，标明是小橘的判断，允许换个讲法或直接挑一步。自测先展示题干，交卷前不预填答案。保存入口紧跟路径，区分未保存、暂存本机和已存入私密思考。歇一歇保留草稿。

发送前标清服务商、模型和附带材料。普通追问可移除上轮和学习背景，换题清空关联，往轮问答只供回看。学习进度与实际行动复盘分开。已保存的路径到期时从今日进入复习，不用倒计时或成绩催促。

### 小橘来信

[信笺](app/letter.tsx)用「收信、出发、靠岸」标位置，爪印跟着当前一步走。点画面或「拆开来信」都能出发。点「歇一歇」直接捞星，暂时收起行程。画面、题字、星星和按钮分开排，图片加载失败仍可操作。星星有 48px 见方的点击区和独立的无障碍名称。开启减弱动态效果时停用入场、漂移和闪光，保留静态画面、选择和文字回应。

松绿实心按钮承接当前主操作，默认最小高度 46px。歇一歇、换个回答等轻操作用文字按钮，最小高度 44px。悬停时主按钮加深，回答行铺浅绿。键盘焦点用 2px 轮廓。提交中更新按钮文字并禁用重复提交。

### 回信与快记

选择回答后，原地显示选中的原话和对应追问。补充文字可留空。直接写结果时聚焦输入框。今日和成长共用[同一封信的草稿](app/use-mailbox.ts)，换题时允许另存为私密随想。页内草稿在刷新或退出后会清空。

确认回信后，小橘举起星灯。回信下方写明体验未保存、已暂存到本机或已存入私密思考。离线提交每日行动反馈时，提前说明同步后才会用于复核。自动成长的复核进度另行显示。保存失败保留原文，就地重试。

[随手记](app/jot.tsx)聚焦后展开分类和保存操作，允许修改建议分类。随文思考和研习笔记随原文保留出处。手动问模型时先让人核对接收方和所附文字，自动成长另行授权，保留本地练习。

### 阅读、检索与回看

- [记忆中心](app/memory-center.tsx)按「你已确认」「你已纠正」「尚未记住」区分来源。模型判断与本人的说法分开，依据就地展开，记忆可原地纠正。查看不调用模型，发送核对前由本人逐条勾选，忘记和忽略都提供取消。

- 在「最近思考」点普通私密笔记，直接进入[讨论](app/discussion.tsx)。「编辑笔记」和「按主题学习」单列。讨论先展示原话和可取消的文章材料，点发送才交给模型。追问时保留相邻的问答，旧记录折叠，返回后回到原位置。核对区展示本次前文摘录，查私密书房按次选择。回答旁显示实际请求次数和操作记录。记忆草稿就地修改确认，跟进另行采纳，两者都不算已掌握。
- [回答排版](app/rich-answer.tsx)用浅松绿衬托开头的判断，细线标出强调语。并列观点可以并排，明确的箭头顺序才画成流程。容器窄时卡片和步骤竖排，表格逐行显示列名。「只看重点」从原回答摘取，可随时查看全文。「追问这点」只带到草稿，不自动发送。
- [今日选读](app/readings.tsx)电脑每组最多三篇，手机一次呈现一篇。标题下直接露出思考角度，不需要点开。松绿短句说明匹配依据，来源与日期用次要文字。可对照的篇目在阅读页提供「对照读」，区分知行导读和专栏自动筛选的摘要。点标题在书房内看导读或摘要，英文材料优先显示已有的中文摘译。区分站内摘译、站外译页和原文，保留英文对照入口。封面使用本地插画。
- 「近 7 天」「近 30 天」「经典与藏书」可直接切换。近期按原文发表日期限制，材料不足时显示空态，保留切换入口。打开或收藏后保留当前组，换题时重新选文。订阅状态可展开核对，失败时就地重试。无匹配时讲清原因，内置短读和私人藏书不标成新发布的文章。

- 来信、夜航、阅读用松绿短线标出当前项。[检索与筛选](app/find.tsx)组合关键词、分类和状态，显示匹配条数。清空搜索后焦点留在输入框。文章读到一半去提问，返回后能接着读。
- [判断足迹](app/trail.tsx)按 7、30、90 天切换，默认 30 天，先展开最近一条。用「当时」「后来」对照，有出处但缺原话时标「出处」。容器从 560px 起并排。空态提供「去看今日来信」。
- [教练选择器](app/app/_components/coach-picker.tsx)打开时聚焦已选项，空间不足时向上展开。支持方向键、Home、End 和 Escape。长列表在菜单内滚动，给视口两侧各留 12px。

## Do's and Don'ts

### Do:

- **Do** 让每一步有立即可见的回应，也给人一个停下来的出口。
- **Do** 把验证标准、个人回答和模型判断分开呈现，让人能回看依据。
- **Do** 用文字和选中标记一起表达状态，检查断网、重试和跨端冲突时还能否找回原文。

### Don't:

- **Don't** 把拆信、点选、捞星或放灯记作实践，或用倒计时、连续天数和扣分催促。
- **Don't** 替用户填写结果，把纠正判断当成复盘，或把旧草稿挂到新题目下。
- **Don't** 让访客看到私人材料，或把未确认的文字带入提问。

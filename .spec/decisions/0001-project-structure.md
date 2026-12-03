# 0001 · 项目结构与技术路线

- 日期：2026-12-03
- 状态：生效

## 背景

「末日旅行」：一款类幸存者的肉鸽游戏。

用 LumioTemplate 初始化这个项目时，要先定下有哪些模块、发布到哪、客户端用什么引擎；后面的目录、规范和红线都按这个生成。

## 决策

- **模块**：`Client/`、`Config/`、`Art/`、`Tools/`、`Builds/`，每个模块一份 README，依赖方向见 `.spec/knowledge/standards/project-structure.md`。

- **没有 `Server/`**：本次初始化按用户授权，不自建服务端（Agent 代定，可以改）；后续若需要云存档、排行榜，优先使用 Lumio 平台提供的能力，具体需求待完善（定玩法时）。以后要自己写服务端，再新写一条 ADR 加上 `Server/`。

- **发布目标**：Lumio（Agent 代定，可以改）。`Builds/` 按这些目标分子目录。
- **技术路线**：网页（Agent 代定，可以改）。理由：可以在浏览器里试玩并快速调整，完成后可生成 Lumio 使用的网页包。界面用 LGUI（Agent 代定，可以改）。工程在初始化之后再建，见 `Client/README.md`。

- **发布到 Lumio**：用 `.spec/tools/lumio-pack.mjs` 打包，`.spec/rules/project.md` 加上 Lumio 平台红线。

- **协作**：一个人做（Agent 代定，可以改）；文档和注释的语言见 `.spec/knowledge/standards/code-style.md`（默认跟用户说话的语言一致），分支与合并方式见 `.spec/knowledge/standards/workflow.md`。

- **英文工程名**：`testlumiotemplate`，按现有项目英文名规范化（Agent 代定，可以改）。

## 后果

- 模块之间的依赖受 `.spec/rules/project.md` 约束，跨模块的新东西放哪先查 `project-structure.md`。
- 加减模块、换技术路线、改发布目标，都要新写一条 ADR 取代本条，并同步改模块 README 和规范。

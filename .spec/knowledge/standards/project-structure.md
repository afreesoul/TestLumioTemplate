---
name: project-structure
description: 项目结构——有哪些模块、依赖方向、命名规则、新东西放哪;建目录、加文件、跨模块引用前查
metadata:
  type: doc
  status: 已交付
---

# 项目结构

仓库根目录放顶层模块、`.spec/`（规范）和入口文件（`AGENTS.md`、`CLAUDE.md`、`README.md`）。顶层模块目录用大写开头，每个模块一份 `README.md`，写明职责、放什么、依赖谁、不准做什么。模块内部的规则写在该模块的 README 里；跨模块的规则写在本文和 `.spec/rules/project.md`，同一条规则只写一处。

## 模块

| 模块 | 放什么 | 说明 |
| --- | --- | --- |
| `Client/` | 客户端，网页 + LGUI 工程 | [README](../../../Client/README.md) |
| `Config/` | 游戏配表和通用配置 | [README](../../../Config/README.md) |
| `Art/` | 美术源文件 | [README](../../../Art/README.md) |
| `Tools/` | 开发工具 | [README](../../../Tools/README.md) |
| `Builds/` | 按发布目标保存的构建产物 | [README](../../../Builds/README.md) |

可选的模块：

| 模块 | 放什么 | 什么时候有 |
| --- | --- | --- |
| `Client/` | 客户端工程，里面建什么由技术路线决定 | 一直有 |
| `Config/` | 通用配表（策划数值、道具、关卡）、通用配置；有 `Server/` 时还放客户端和服务端之间的协议、存档格式、错误码。各个工程自己的工具配置（vite、tsconfig 等）不放这里 | 一直有 |
| `Server/` | 项目自己写的服务端代码：联机对战逻辑、自建后台。只用平台的存档、排行榜不算 | 只在有自己的服务端代码时有 |
| `Art/` | 美术源文件：风格探索、参考图、出图提示词、可编辑源文件、资产清单 | 一直有 |
| `Tools/` | 开发工具：打包、检查、数据转换 | 一直有 |
| `Builds/` | 构建产物，按发布目标分子目录，全小写（如 `web/`、`lumio-platform/`、`windows/`、`steam/`、`wegame/`、`wechat/`、`android/`、`ios/`）；只有 `README.md` 进 git | 一直有 |

## 依赖方向

```
Config  ←  Client
Tools   →  （读写各模块的文件，但产品代码不引用它）
```

- `Config` 不依赖任何模块。
- `Client` 可以读 `Config`，反过来不行。
- 产品代码（`Client`）不引用 `Tools`。
- 对应的红线见 `.spec/rules/project.md`。

## 工程内部按模块组织

上面的顶层模块之外，每个工程（`Client/` 里的工程，有 `Server/` 时它也一样）内部的代码也按模块管理：

- 代码按功能模块分目录（例如战斗、背包、商店）；界面组件、计时器、数学、日志这类公共能力放进一个公共模块，不另写一套、不复制粘贴。
- 功能模块可以依赖公共模块，公共模块不依赖任何功能模块；功能模块之间只用对方公开的入口。
- 第二处要用的时候，再把代码抽进公共模块，不复制第二份；计时器、数学、日志这类一眼就是通用的能力例外，第一次写就放进公共模块。
- 日志、异步、协程这类基础能力，可以自己写，也可以用成熟的开源方案；引入这类影响全项目的库要记 ADR（见 `.spec/rules/system.md`「工作方式」）。
- 具体目录名不在这里定：建工程时按引擎惯例（网页路线还要看 LGUI 工程自带的 `AGENTS.md`）定下来，写进 `Client/README.md`；`Server/` 写进 `Server/README.md`。

## 命名规则

- 顶层模块目录大写开头（`Client/`、`Config/`……）；模块下的子目录和文件按该模块所用引擎或语言的惯例命名，写在模块 README 里。
- `.spec/` 下的命名见 [`code-style.md`](./code-style.md)。

## 新东西放哪

| 要放的东西 | 去哪 |
| --- | --- |
| 客户端代码、界面、客户端资源 | `Client/` 下的工程里 |
| 数值表、道具表、关卡表 | `Config/` |
| 美术源文件、参考图、出图提示词 | `Art/` |
| 打包脚本、检查脚本、数据转换脚本 | `Tools/` |
| 构建出来的东西 | `Builds/<目标>/`，不进 git |
| 玩法和功能设计 | `.spec/knowledge/features/` |
| 规范、约定 | `.spec/knowledge/standards/` |
| 为什么这样定 | `.spec/decisions/`（ADR） |

不确定时先问用户，定下来后补进本表。

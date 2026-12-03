# 项目中心文档

状态：已初始化

本文件只写本项目独有的东西：项目是什么、模块、收口门槛。工作方式和通用红线在 [`rules/system.md`](rules/system.md)，本项目的红线在 [`rules/project.md`](rules/project.md)，这里不复述。框架文件清单见 [`skills/lumio-update/SKILL.md`](skills/lumio-update/SKILL.md)。

## 项目是什么

- 一句话：《末日旅行》，以满屏割草和装备组合为核心，逐个击败星球最终 Boss、拯救星球的类幸存者肉鸽游戏。
- 发布目标：Lumio（Agent 代定，可以改）。
- 引擎和界面：网页 + LGUI（Agent 代定，可以改）。
- 服务端：没有自己的服务端代码（Agent 代定，可以改）。

以 `knowledge/project.md` 为准。

## 模块

- [`Client/README.md`](../Client/README.md)：客户端，网页 + LGUI 工程。
- [`Config/README.md`](../Config/README.md)：游戏配表和通用配置。
- [`Art/README.md`](../Art/README.md)：美术源文件。
- [`Tools/README.md`](../Tools/README.md)：开发工具。
- [`Builds/README.md`](../Builds/README.md)：按发布目标保存的构建产物。

## 收口门槛

收口门槛命令。何时跑见 `knowledge/standards/testing.md`「什么时候跑」；spec-lint 只提示、不挡交付，见 `rules/system.md`「工程红线」。下面 npm 命令在 Client/app 执行。

```bash
node .spec/tools/spec-lint.mjs
npm run check
npm test
npm run lgui -- test tests/layout.test.ts --browser
npm run verify
npm run build
npm run pack
```

## 项目专属约定

暂无额外约定。

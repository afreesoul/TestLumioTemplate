# Client（客户端）

《末日旅行》首个试玩，网页 + LGUI 0.6.0，SDK 2.11.2。

## 启动与构建

先安装 LGUI 插件（见 `.spec/knowledge/lumio-platform/lgui.md`），在 `Client/app/` 执行：

```powershell
npm ci
npm run dev
```

打开 http://127.0.0.1:4173/ 。需要 Node 24 或以上；本机已使用 Node 26.14.0。Node 刚安装尚未刷新 PATH 时，可临时将 `C:/Program Files/nodejs` 加入当前终端 PATH。

```powershell
npm run check
npm test
npm run verify
npm run build
npm run pack
```

正式网页输出 `Builds/lumio-platform/web/`，ZIP 输出 `Builds/lumio-platform/testlumiotemplate.zip`。正式版需要 Lumio 启动上下文；在本机试玩使用开发服务器。没有向外上传或发布。

当前 `npm test` 包含 52 条逻辑测试与 3 条真实浏览器布局测试。`npm run check` 仍会因 LumioService 的 SDK import 返回非零，这是 [LGUI 接入说明](../.spec/knowledge/lumio-platform/lgui.md) 记载的限定文件例外；其他错误已修正，变量传入的文案会有静态未使用警告。

## 怎么玩

开始救援后，用 WASD 或方向键移动，武器自动攻击。靠近掉落经验升级，在三选一界面选武器或芯片；P 或 Esc 暂停。第 10 分钟出现最终 Boss，躲开预警、击败 Boss 拯救星球。失败可重试；重玩重置装备。首版仅开放一个星球。

先试连射枪 + 贯穿芯片，或电弧发生器 + 过载芯片。对比清怪方式，再试环绕刃保护近身、爆破弹处理密集敌群。完整试玩后重点反馈：前期是否过慢、升级选择是否清楚、组合是否有明显差异、Boss 预警能否看懂。

本机试玩进度保存在当前浏览器；清理浏览器数据会清除它。正式版使用 Lumio 云存档；游客可玩，云存档失败或冲突会明确提示，不自动覆盖。

## 文件与边界

- `app/src/modules/common/GameModel.ts`：纯数据契约。
- `app/src/modules/battle/BattleModel.ts`：确定性战斗内核。
- `app/src/modules/main/`：LGUI Model、Controller、View。
- `app/src/modules/progress/LumioService.ts`：进度服务和 SDK 唯一入口。
- `app/host/`：Canvas 2D 绘制、框架分流后的输入与帧。
- `app/ui/`：界面 XML；`app/i18n/`：文案；`app/tests/`：行为测试。
- `../Config/game.ts`：唯一游戏数值表，初始平衡推断待验证。

模块遵循 LGUI 文件后缀命名；纯战斗规则放 Model，网页画布代码只放 host。可读 Config，不引用 Tools。`.lgui/framework/` 由 LGUI 管理，不手改；`.lgui/build/` 为工具缓存，不搬动、不提交；正式构建只放 Builds。

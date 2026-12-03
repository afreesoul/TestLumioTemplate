---
status: completed
---

# 末日旅行首个可玩版本

**模式**：TDD——伤害、经验连升、暂停终态和存档冲突存在组合边界；规则先测试，画面用实际截图验收。
**目标**：一个星球完整跑通移动、自动清怪、装备构筑、Boss、获救存档与重玩。
**约束**：电脑优先，WASD，自动攻击；一星球一局，Boss 约第 10 分钟出现，目标 10～15 分钟。
局内装备重置，救援进度持久化；首版仅一个星球，重复挑战它。
LGUI 0.6.0 管理 UI、画布、输入、生命周期；host 中用浏览器 Canvas 2D 绘制战场，src 保持纯逻辑和 MVC。
所有游戏数值在 Config；初始平衡值标推断待验证。SDK 2.11.2 只在 LumioService 引入。
正式构建连接 Lumio，错误可见，无模拟器降级；本地开发明确标为本机试玩并保存至浏览器。
不发布、不推送；不手改 .lgui/framework 或缓存；实现 worker 使用继承模型，不再派生 Agent。

## 依据与取舍

【解构与检索】：project.md、planet-journey.md 和用户 2026-12-03 对首版提案的“可以”；目前没有战斗实现；LGUI MVC 规范第 17 节提供 host 画布、帧与输入。
【资产复用评估】：复用 LGUI 的宿主、MVC、测试和 UI；使用成熟的浏览器 Canvas 2D 画简单占位图，无需再引入游戏引擎；云端复用 Lumio SDK。
【最终最优解】：纯数据战斗内核、LGUI 叠层 UI 和 Canvas 战场；确定性规则测试、真实浏览器交互与截图、正式包检查验证。平衡和手感仍交由实际试玩。

## 文件结构和共享写入物

- Config/game.ts：唯一玩法配置、初始数值与验证。
- Client/app/src/modules/common/GameModel.ts：战斗、升级、输入和进度类型。
- Client/app/src/modules/battle/BattleModel.ts：确定性战斗规则。
- Client/app/src/modules/progress/LumioService.ts：进度服务与云存档适配。
- Client/app/src/modules/main/{MainModel,MainController,MainView}.ts：菜单、HUD、三选一、暂停和结算流程。
- Client/app/host/{main,BattleRenderer}.ts：输入、帧和 Canvas 2D 战场。
- Client/app/tests/{config,battle,progress,main,layout}.test.ts：规则、存档、流程和可测布局。
- Client/app/ui/assets/Main/MainView.xml、MainView@portrait.xml、Common/Button.xml：临时 UI。
- 主 Agent 独占：package.json/锁、project.json、src/main.ts、i18n/*.json、package.xml、lumio.json、Builds、.lgui/build、4173 端口。worker 所需新增词条回报主 Agent；不运行改变这些文件的工具。
- .spec/knowledge/features/first-playable.md、project.md、标准和导航：主 Agent 沉淀。

### Task 1（wave 0，契约）：配置与公共接口

**Files**：新增 Config/game.ts、Client/app/src/modules/common/GameModel.ts、Client/app/tests/config.test.ts。
**共享写入物**：无。
**Interfaces**：定义 WeaponId = gun/arc/blade/bomb，ChipId = pierce/overload/magnet/repair；UpgradeChoice 包含 id、kind、target、level、titleKey、descriptionKey；RunState 包含 phase（ready/running/upgrade/paused/victory/defeat）、elapsedMs、player（位置/生命/无敌计时）、enemies、projectiles、gems、effects、weapons、chips、choices、level、xp、xpToNext、kills、bossSpawned、seed 及内核计时器。所有渲染所需字段在契约中明确。
导出 RunInput {x:number,y:number}、ProgressData {version:1,rescuedPlanets:string[]}、ProgressResult {status:'ready'|'saved'|'guest'|'conflict'|'error',data:ProgressData,messageKey:string,code?:string,cloud?:ProgressData}、ProgressPort {load():Promise<ProgressResult>,rescue(planetId:string):Promise<ProgressResult>,resolveConflict(choice:'local'|'cloud'):Promise<ProgressResult>}、LocalStore {getItem(key:string):string|null,setItem(key:string,value:string):void}。
规定下游 BattleModel 导出 createRun(seed?:number):RunState、stepRun(run:RunState,deltaMs:number,input:RunInput):void、chooseUpgrade(run:RunState,id:string):boolean、setPaused(run:RunState,paused:boolean):void。LumioService 导出 createProgressService(local:LocalStore|null):ProgressPort。
**复用**：类型为纯 TypeScript；配置集中在仓库 Config，测试用 LGUI node:test。禁止为了测试向生产增加后门。
**边界与验收**：先测非法配表（负生命、缺武器、引用错误）失败；配置验证列出有意义的错误；所有武器/芯片引用存在；Boss 时间为 600000ms；数值注明推断待验证；补齐 run 中所有内核计时字段，wave 1 不再自行改公共接口。

### Task 2（wave 1）：战斗、装备和 Boss

**Files**：新增 Client/app/src/modules/battle/BattleModel.ts、Client/app/tests/battle.test.ts。
**共享写入物**：无。
**Interfaces**：使用 Task 1 GameModel 和 Config/game；实现 createRun、stepRun、chooseUpgrade、setPaused（签名见 Task 1）。内核只变更传入状态，无 LGUI/宿主依赖；随机性来自种子。
**复用**：LGUI 测试的 node:test/断言；简单圆形碰撞无需额外物理引擎。
**边界与验收**：先写测试并证明规则尚未实现导致失败，再实现；只跑本卡新增测试。固定种子可复现；斜向归一化、地图边界；无敌间隔；单敌死亡仅结算一次；弹丸寿命/穿透同敌去重；四武器有不同命中模式；电弧过载端点爆发；经验连升逐次三选一且候选不重复、满级不出现；选择非法 id 不消耗；暂停/升级/终态时间不推进；Boss 600000ms 仅出生一次、预警后冲刺、有可见预警状态；胜负同帧以玩家死亡优先；死亡不救援；重开清装备；没有目标不产无效弹；对象有数量和寿命上限，完整 15 分钟模拟无无限增长。

### Task 3（wave 1）：本地与云端救援进度

**Files**：新增 Client/app/src/modules/progress/LumioService.ts、Client/app/tests/progress.test.ts。共享 ProgressPort 可选 dispose?():void 由主 Agent 统一补入，宿主卸载时释放 SDK。
**共享写入物**：lumio.json 声明 progress 槽，由主 Agent 写；不修改 package/锁。
**Interfaces**：使用 Task 1 的 ProgressPort、ProgressData、ProgressResult、LocalStore，导出 createProgressService(local:LocalStore|null):ProgressPort。local 非 null 是显式本机持久化服务，null 是真实 Lumio 云端服务；host 只在 LGUI_DEV 为真时提供 local。可导出接受 SDK 最低必要结构的云服务类用于测试真实业务路径。
**复用**：SDK 2.11.2 connectLumioFromLaunch、save API，无模拟器依赖。
**边界与验收**：先写失败测试再实现，只跑新增测试。空槽、有效版本、损坏/未知版本显式报错不覆盖；获救去重；重新创建服务后本机记录仍存在；本地存储失败不伪成功；云游客可玩且不写；read/write 每个 ok 检查；expectedRevision；冲突保留本局救援并重读云端，选择 local 才重写、选择 cloud 才放弃本局未同步进度；失败显示 code，不自动重试覆盖。无装备字段入存档。

### Task 4（wave 1）：画布、菜单和完整交互

**Files**：修改 Client/app/src/modules/main/{MainModel,MainController,MainView}.ts、Client/app/ui/assets/Main/MainView.xml、MainView@portrait.xml、Common/Button.xml、Client/app/tests/main.test.ts；新增 Client/app/host/{main,BattleRenderer}.ts、Client/app/tests/layout.test.ts。
**共享写入物**：词条 key/value 回报主 Agent（或 .sdd 中交接）；package.xml 只有已有资源无需新增登记；4173 和构建缓存仅主 Agent 操作。
**Interfaces**：只使用 Task 1 类型和 Task 2 的 BattleModel 公共 API、Task 3 createProgressService(local)；二者 wave 1 尚未落地，测试可用接口替代服务但不得写另一套战斗逻辑。导出 mainModel、mainController、MainView；host 定义 services.progress，src/main.ts 主 Agent 打开 MainView。Controller 提供 init、startRun、tick(deltaMs,input)、choose(id)、togglePause、retry、resolveSave(choice)。Model 通过新外层状态发布内核更新，避免原地变更导致绑定不刷新。
**复用**：LGUI View 绑定表、pick、Controller、Model、现有 Button；host stage.canvas/onFrame/input/onResize。所有面板一个根组件，opaque=false；菜单和暂停时内核拒绝推进；避免透明全屏图阻断输入。
**边界与验收**：先测菜单开局、暂停、三选一后继续、失败重试和胜利仅存一次；迟到存档结果不得改变新局。测试不删除初始化主界面用例，改成真实菜单和按钮断言。先列并测按钮可点击/安全区/缩放，1280×720、1920×1080、1024×768。UI 显示生命/经验/时间/击杀/装备等级、组合提示、Boss 生命与预警、暂停和结算；明确本机存档提示与存档失败/冲突选择。Canvas 清晰呈现角色、至少三种敌人、四种攻击与掉落，地面装饰不会遮挡敌人；WASD/方向键移动，P/Esc 暂停，失焦清输入，暂停不累计帧时间。主菜单为星球选择与开始、暂停继续、结算重试；一个星球明确标记其余航线尚未开放。无需 AI 美术。

### Task 5（wave 2，主 Agent 集成）：工程收口和试玩

**Files**：共享写入物；Client/README.md、Config/README.md、.spec/AGENTS.md、.spec/knowledge/project.md、.spec/knowledge/features/first-playable.md、standards/testing.md、standards/code-style.md、knowledge/README.md、decisions 新决定与索引。
**共享写入物**：主 Agent 独占全部共享文件与开发端口。
**Interfaces**：src/main.ts 注册 app 并打开 MainView；package scripts 包装 LGUI；使用现有 lgui-build-web.mjs 支持 host，正式输出到 Builds/lumio-platform/web，再 lumio-pack。
**复用**：原有打包与检查工具，不自建替代框架。
**验收**：全卡合入后一次完整 check/test/browser layout/verify/build/pack；SDK import 若触发唯一已知 MVC-001 例外需逐条核实；正式包无 simulated_friend；实际启动浏览器走菜单、移动、升级选择、暂停、重试，截图实际查看；完整局时长以确定性内核模拟验证 Boss/胜负，手感/性能不能据此称已验证。交付本机可玩 URL、包、按键说明和试什么。随后独立 reviewer 快审基线完整改动，修正一次、重新跑受影响检查，不二次审查。

## 收口证据（2026-12-03）

- npm test：52 条逻辑与 3 条真实浏览器布局全部通过，0 失败。
- npm run check：1 错误、25 警告；唯一错误为限定 LumioService.ts 的已记录 SDK import 例外，不声称零错误。
- npm run verify：6 张横竖截图已实际查看，电脑三尺寸可读，竖向沿用居中横版布局。浏览器开局、D 移动、自动火力、P/Esc 暂停与继续无 pageerror；升级和重试由真实浏览器测试数据验证。
- 补充真实浏览器自然游玩：约49秒清除48敌，收集经验升至2级，三选一选择引力芯片后继续，无 pageerror；升级及恢复截图已实际查看。此次未自然触发失败，重试证据来自布局测试。
- npm run build / npm run pack：exit 0，ZIP 7 文件、0.20 MB，根目录入口与声明齐全，无 lumio-bootstrap.js；正式网页 simulated_friend 零匹配。
- node .spec/tools/spec-lint.mjs：spec-lint: OK。
- 独立 reviewer 对基线 36901a1 至 85a2a04 完整差异快审：通过，无 findings；抽查战斗 20 测试全部通过，并核验生产模拟器标记与存档冲突流程。
- 试玩 http://127.0.0.1:4173/；本地包 Builds/lumio-platform/testlumiotemplate.zip。未发布；自然局平衡与最低设备性能、线上平台连接仍待验证。


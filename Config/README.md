# Config（配表与通用配置）

末日旅行的通用配表和配置。这里是数值和格式的唯一来源，`Client/` 从这里读。

## 放什么

- 策划数值、道具、关卡、敌人、掉落等配表。
- 多个模块都要用的通用配置。

- 不放各个工程自己的工具配置（vite、tsconfig、引擎工程设置等），那些留在各自的工程里。

## 有哪些表

`game.ts` 导出 `gameConfig`：planet（星球 id）、world、simulation、player、experience、spawning、enemies（敌人 id）、boss、weapons（武器 id）、chips（芯片 id）、save、presentation。

所有初始平衡为推断待验证，Boss 出场时间引用已批准的约 10 分钟目标。验证方式是完整局试玩，观察升级、受伤、组合成型和 Boss 击杀耗时。

## 格式

当前用无依赖 TypeScript 数据表，客户端通过相对路径直接导入。`validateGameConfig` 只校验数据与交叉引用，不含战斗规则。时间单位毫秒，速度单位世界像素/秒，距离为世界像素。

客户端工程读不到仓根的 `Config/` 时（例如 Unity 只打包 `Assets/` 下的文件），默认由 `Tools/` 里的导出脚本把 `Config/` 复制进工程。复制出来的是生成物，不手改，改 `Config/` 再重新导出。

## 命名

文件名小写，字段名 camelCase，武器/芯片/敌人用稳定的英文 id。

## 依赖

- 不依赖任何模块。`Client/` 可以读这里，这里不引用它们。

## 不准做什么

- 只放数据、格式定义与数据校验，不放战斗或存档业务逻辑。
- 改了字段要同步改读它的代码和测试，不留两套格式并存。

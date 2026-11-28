# 零号战区 Cocos 工程结构说明

版本：2.2.8 · Cocos Creator 3.8.8  
更新时间：2026-11-28

本文记录 `ZeroFrontier_Cocos/assets/scripts` 的单脚本拆分结果。拆分原则是：先按“数据 → 纯绘制 → 状态 → 联机 → 视图 → 主控制器”建立稳定依赖方向，再逐步把原 `ZeroFrontierMain.ts` 中的职责迁出，避免一次性重写造成玩法回归。

## 1. 当前目录结构

```text
assets/scripts/
├─ ZeroFrontierMain.ts        # 主控制器：玩法循环、敌人 AI、输入、存档、音频、生命周期
├─ config/
│  ├─ GameConstants.ts        # 画布/时间/平衡/联机包体等常量
│  ├─ GameData.ts             # 武器、升级、角色、地图、皮肤、词条等静态数据
│  └─ Palette.ts              # 全局颜色与 C() 颜色构造
├─ core/
│  ├─ GameTypes.ts            # 全部接口与运行时实体类型
│  └─ GameStateBase.ts        # 组件状态基类：运行字段、启动诊断、通用文本/节点访问
├─ online/
│  └─ GameOnlineBase.ts       # TapTap 联机、房间生命周期、快照、1v1 权威、排行榜
├─ render/
│  ├─ GraphicsPainter.ts      # Graphics 基础图元
│  ├─ CharacterArt.ts         # 角色模型与头饰绘制
│  ├─ UpgradeIcon.ts          # 升级图标绘制
│  └─ WeaponArt.ts            # 武器模型与图标绘制
├─ ui/
│  └─ GameViewBase.ts         # 全部 UI/世界绘制、HUD、菜单、军械库、结果页
└─ utils/
   └─ MathUtils.ts            # 角度、距离、缓动、时间格式化、线段距离
```

组件继承链：

```text
ZeroFrontierMain
  └─ GameViewBase        （绘制层）
       └─ GameOnlineBase（联机与排行榜层）
            └─ GameStateBase（状态与通用访问层）
                 └─ Component
```

依赖只能自上而下：`config/core/utils` 不依赖组件；`render` 不访问组件实例；`GameStateBase` 不绘制；`GameOnlineBase` 不绘制；`GameViewBase` 只绘制并通过抽象宿主方法读取玩法数据；`ZeroFrontierMain` 负责组合与玩法推进。

## 2. 各模块职责

| 文件 | 约行数 | 职责 | 不应包含 |
|---|---:|---|---|
| `ZeroFrontierMain.ts` | 4,828 | 启动/场景装配、模式切换、战斗循环、敌人 AI、子弹与碰撞、掉落、输入、音频、存档、结算 | 静态数据表、纯绘制分支、联机包协议细节 |
| `core/GameStateBase.ts` | 440 | 组件运行字段、启动内存/耗时诊断、`label/put/text` 等通用节点访问 | 玩法更新、`draw*`、网络收发 |
| `online/GameOnlineBase.ts` | 1,933 | 联机管理器连接、匹配/好友房、快照编解码、1v1 伤害权威、排行榜加载与提交 | UI 绘制、具体玩法生成逻辑 |
| `ui/GameViewBase.ts` | 1,443 | 菜单、军械库、联机大厅、HUD、世界特效、升级、暂停、结算、设置页绘制 | 修改玩法状态、网络请求、存档写入 |
| `config/GameData.ts` | 228 | 武器/升级/角色/地图/皮肤/词条/联机敌人配置 | 运行时状态、`this` 访问 |
| `render/WeaponArt.ts` | 267 | 武器轮廓、枪口、弹匣、皮肤色与图标 | 组件字段、音频、输入 |
| `render/CharacterArt.ts` | 363 | 角色身体、头饰、皮肤轮廓 | 组件字段、UI 布局 |
| `render/UpgradeIcon.ts` | 105 | 升级图标各图形分支 | 组件字段、升级逻辑 |
| `render/GraphicsPainter.ts` | 35 | `fill/round/circle/ring/line/poly/cross` 与颜色解析 | 业务语义 |
| `core/GameTypes.ts` | 97 | 所有跨模块接口与实体类型 | 运行逻辑 |
| `config/GameConstants.ts` | 35 | 尺寸、时间、平衡、包体、榜单 ID | 可变状态 |
| `config/Palette.ts` | 13 | 全局调色板 | 绘制逻辑 |
| `utils/MathUtils.ts` | 23 | 数学与格式化纯函数 | 组件状态 |

## 3. 拆分后的工程约束

1. **数据与逻辑分离**：新增武器、角色、地图、皮肤、升级项时，只改 `config/GameData.ts` 与对应类型；不要在主控制器里追加常量表。
2. **绘制与状态分离**：新增图形只改 `render/*` 或 `ui/GameViewBase.ts`；绘制函数接收参数，不直接读取组件字段。
3. **联机与表现分离**：新增消息类型、快照字段、排行榜逻辑放入 `online/GameOnlineBase.ts`；联机层通过抽象宿主方法调用开局、重建世界、结算等玩法入口。
4. **主控制器只做编排**：`ZeroFrontierMain` 保留生命周期、输入、音频、存档和战斗推进；新增菜单/军械库页面优先放视图层或独立控制器，不再回填主类。
5. **兼容旧调用点**：迁移期允许主类保留轻薄包装方法（如同名 `drawWeaponModel`），但包装方法只能转发，不能重新承载实现。

## 4. 构建与验证

类型检查：

```powershell
cd D:\GameProject\1\ZeroFrontier_Batch01\ZeroFrontier_Cocos
node C:\ProgramData\cocos\editors\Creator\3.8.8\resources\app.asar.unpacked\node_modules\typescript\lib\tsc.js --noEmit -p tsconfig.json
```

过滤 `assets/scripts` 后应无项目源码错误。Cocos 自带 `cc.d.ts` 会输出引擎声明错误，`tsc` 总退出码可能为 2，不能据此判断项目源码失败。

Web 构建：

```powershell
$cocos = 'C:\ProgramData\cocos\editors\Creator\3.8.8\CocosCreator.exe'
$project = 'D:\GameProject\1\ZeroFrontier_Batch01\ZeroFrontier_Cocos'
$out = 'D:\GameProject\1\ZeroFrontier_Batch01\ZeroFrontier_Cocos\build\web-refactor-final'
$p = Start-Process -FilePath $cocos -ArgumentList @('--project', $project, '--build', "platform=web-mobile;debug=false;buildPath=$out") -PassThru -NoNewWindow
$p.WaitForExit()
"EXIT=$($p.ExitCode)"
```

本次结果：`EXIT=36`，构建目录 91 个文件，耗时约 29 秒。

浏览器冒烟验证：

- 本地静态服务：`python -m http.server 8100 --bind 127.0.0.1`，工作目录 `build/web-refactor-final/web-mobile`。
- 菜单、军械库、联机大厅、实战均能正常渲染；实战中武器模型、敌人、HUD、摇杆正常。
- 控制台仅 `favicon.ico` 404，无脚本异常。
- 证据截图：`docs/images/refactor/refactor-final-menu.png`、`refactor-final-gameplay.png`、`refactor-online-armory.png`、`refactor-online-lobby.png`。

## 5. 已知限制与下一步

1. `ZeroFrontierMain.ts` 仍有约 4,828 行，主要剩玩法循环、敌人 AI、输入/音频/存档和部分菜单状态机。它已不再是“单脚本承载全部代码”，但仍偏大。
2. `GameOnlineBase` 的宿主边界目前使用 `protected abstract xxx(...args: any[]): any` 过渡声明，类型约束偏弱。下一阶段应改为显式 `OnlineHost` 接口，按字段/方法逐项收窄。
3. 尚未做真实双设备联机回归；本次只验证了联机大厅渲染与本地实战，未验证 TapTap 匹配、好友房跨端快照和断线重连。
4. 拆分后的源码已同步到 `jiahze/Zero-frontier` 的 `main` 分支。
5. 场景节点名 `MilkTeaShopMain` 是历史命名，当前组件仍挂在该节点；只影响可读性，不影响运行。
6. 下一轮可按优先级继续拆：`meta/ArmoryController`（军械库/皮肤/升级购买）、`save/SaveService`（本地与云存档）、`audio/AudioSystem`（BGM/音效池）、`gameplay/CombatSystem`（子弹/命中/敌人推进）。

## 6. 验证截图

![拆分后菜单](images/refactor/refactor-final-menu.png)

![拆分后实战](images/refactor/refactor-final-gameplay.png)

![拆分后军械库](images/refactor/refactor-online-armory.png)

![拆分后联机大厅](images/refactor/refactor-online-lobby.png)

# 零号战区 Zero Frontier

竖屏俯视角 roguelite 生存射击游戏，使用 **Cocos Creator 3.8.8 + TypeScript** 开发，当前版本 **2.2.8**。

- 竖屏 9:16，触屏双摇杆操作
- 单人生存、双人合作、1v1 对战、无尽模式
- 6 名角色、人物/武器皮肤、随机 Buff、核弹装置
- TapTap 小游戏联机：房主权威模拟，5 Hz 快照同步
- 2.2.8 已修复：1v1 双方可见对方子弹；双人/1v1 各自独立相机

## 2.2.8 重点

- 1v1 房主子弹随 `snap.pb` 下发，客机子弹随 `input.pb` 上传；对端独立渲染，不参与本地命中。
- 远端子弹只做视觉显示，命中仍由开枪方判定。
- 删除合作模式“双方中点相机”，联机时相机始终跟随本地玩家。

![独立相机](docs/images/camera_independent_v228.png)

![1v1 远端子弹](docs/images/pvp_remote_bullet_v228.png)

## 工程结构

```
assets/                         Cocos 场景、脚本、美术与音频资源
  scripts/
    ZeroFrontierMain.ts         主控制器：玩法循环、敌人 AI、输入、音频、存档
    config/                     常量、静态数据、调色板
    core/                       类型定义、组件状态基类
    online/                     TapTap 联机、快照、1v1 权威、排行榜
    render/                     Graphics、角色、武器、升级图标纯绘制
    ui/                         菜单、军械库、联机大厅、HUD、结算绘制
    utils/                      数学与格式化工具
settings/                       Cocos 项目设置
profiles/                       Cocos 编辑器配置
extensions/
  taptap-minigame-tools/        TapTap 小游戏转换器源码（node_modules 未提交）
tools/                          Web 构建验证、联机快照、出生点与相机测试脚本
docs/                           开发日志、测试清单、版本说明、代码结构说明
```

代码层级为 `ZeroFrontierMain → GameViewBase → GameOnlineBase → GameStateBase → Component`。详细职责与依赖规则见 `docs/CODE_ARCHITECTURE.md`。

## 代码拆分

2.2.8 源码已按工程职责拆分，不再由单个 `ZeroFrontierMain.ts` 承载全部实现：

- 主控制器从约 10,000 行降到 4,828 行。
- 数据/类型/常量、纯绘制、联机、视图、状态分别独立为 12 个 TypeScript 模块。
- Web 构建与菜单、实战、军械库、联机大厅浏览器冒烟验证通过。

## 本地打开

1. 使用 Cocos Creator **3.8.8** 打开本仓库根目录。
2. 等待资源导入完成，打开 `assets/scenes` 下的主场景。
3. 预览运行。

## 构建

Web Mobile：

```powershell
CocosCreator.exe --project <repo> --build "platform=web-mobile;debug=true;buildPath=build/web-mobile"
```

TapTap 小游戏：

```powershell
CocosCreator.exe --project <repo> --build "platform=wechatgame;debug=false;buildPath=build/taptap"
node tools/convert-tap-v2.2.8.js
```

TapTap 转换器依赖未提交；首次使用需在 `extensions/taptap-minigame-tools` 下安装其 npm 依赖。

## 验证

`tools/test_pvp_bullets_camera_v228.py` 覆盖：

- 1v1 远端子弹快照/输入双向同步
- 远端子弹不扣本地血
- 合作快照不携带 `pb`
- 双人/1v1 相机只跟随本地坐标

测试使用 Playwright + 本地 HTTP 服务，脚本内 `BASE` 指向测试构建地址；运行前先启动对应 Web 构建。

## 版本说明

- `docs/releases/2.2.8_pvp_bullets_camera.md`
- `docs/releases/1v1_spawn_random_v227.md`
- `docs/DEVELOPMENT_LOG.md`

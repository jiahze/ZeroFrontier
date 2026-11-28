# 零号战区 — 打包说明

## 当前可用构建（无需 export templates）

工程里的 `export_presets.cfg` 已包含 Windows 预设。执行：

```powershell
cd D:\GameProject\1\ZeroFrontier_Batch01
$godot = "D:\Tools\Godot\Godot_v4.7.2-stable_win64_console.exe"

& $godot --headless --path . --export-pack "Windows" build\ZeroFrontier_Windows\ZeroFrontier.pck
Copy-Item "D:\Tools\Godot\Godot_v4.7.2-stable_win64.exe" build\ZeroFrontier_Windows\ZeroFrontier.exe -Force
```

产物：

```
build/ZeroFrontier_Windows/
├── ZeroFrontier.exe   # Godot 4.7.2 运行时（约 180 MB）
└── ZeroFrontier.pck   # 游戏资源包（约 21 MB）
```

Godot 运行时启动时会自动加载**与 exe 同名**的 pck，因此双击 `ZeroFrontier.exe` 即可直接进入游戏，不需要命令行参数。两个文件必须位于同一目录且不要改名。

### 为什么不用标准导出

官方 export templates 大小为 1.2 GB，当前网络对 GitHub Release 限速且多次中断，未能在合理时间内下载完整。标准 `--export-release` 需要模板，因此采用 PCK + 运行时的等价可玩方案。

模板下载地址（网络恢复后可重试）：

```
https://github.com/godotengine/godot/releases/download/4.7.2-stable/Godot_v4.7.2-stable_export_templates.tpz
```

下载完成后解压到：

```
%APPDATA%\Godot\export_templates\4.7.2\
```

再执行：

```powershell
& $godot --headless --path . --export-release "Windows" build\ZeroFrontier_Windows\ZeroFrontier.exe
```

即可得到单个标准 exe（约 80 MB），不再需要外置 pck。

## Web 导出

模板安装后，新增 Web 预设并执行：

```powershell
& $godot --headless --path . --export-release "Web" build\web\index.html
```

注意：

- Web 版需要浏览器支持 WebGL 2 / WebAssembly。
- 触屏摇杆在移动浏览器可直接使用；桌面浏览器用鼠标拖动。
- 音频需要用户首次点击后才会播放（浏览器自动播放限制）。

## Android / iOS

工程按 540×960 竖屏、`canvas_items` 拉伸设计，可直接添加 Android/iOS 导出预设。需要：

- Android：JDK 17、Android SDK、debug keystore。
- iOS：macOS + Xcode。

触屏输入已使用 `InputEventScreenTouch` / `InputEventScreenDrag`，多点触控索引隔离。

## 版本与存档

- 版本：1.1.0
- 存档：`user://zero_frontier_save.json`
- Windows 实际路径：`%APPDATA%\Godot\app_userdata\零号战区 Zero Frontier\zero_frontier_save.json`
- 损坏存档自动备份为 `zero_frontier_save.broken.json`

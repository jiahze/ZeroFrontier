# 1v1 出生点随机化 · 2.2.7

日期：2026-11-28
版本：2.2.7
改动文件：`ZeroFrontier_Cocos/assets/scripts/ZeroFrontierMain.ts`

## 行为

- 1v1 每局开始时，房主在场地中心周围随机选一对对称出生点：半径 500–620，随机角度，双方到中心距离相同。
- 两个出生点都会检查场地边界和 7 个实体障碍物，命中则重新抽取，最多 24 次；仍无合适点时退回中心两侧 ±80 的安全点。
- 房主通过 `start` 消息把 `hx/hy/gx/gy` 四个坐标发给客机；客机用同一组坐标落位，保证双端画面一致。
- 双方 `aimAngle` 按对方实际位置计算，随机到上下方向时也会面对面，不会出现背对。
- 双人合作模式保持原来的 ±90 固定出生点，不受影响。

## 验证

Web-mobile 构建：`build/web-pvp/web-mobile`（Cocos Creator 3.8.8，debug=true）

自动化测试：`tools/test_pvp_spawn_v227.py`、`tools/test_pvp_spawn_maps_v227.py`

结果：
- 5 张地图（wasteland / industrial / ruins / metro / core）各跑 6 局，全部 `clearSelf=true`、`clearRemote=true`。
- 每张地图 6 局产生 6 组不同的出生坐标。
- 客机收到的坐标与房主 `start` 包完全一致：`px=gx, py=gy, rx=hx, ry=hy`。
- `start` 包 148–152 字节，远低于 1980 字节的自定义消息上限。
- 双人合作回归：host `(-90,0)` / remote `(90,0)`，未改变。

## 交付包

- `build/ZeroFrontier_TapTap_2.2.7_game.zip`
- 大小：5,229,428 B
- SHA-256：`524F98002229DB67F0C47343D601CB4B30AE0BF2FA59ED9CAC1FAF22059E9A35`
- MD5：`7AC561938B8AFC8151A29D6243ACCAC9`
- 包内 `game.json`：`productVersion: "2.2.7"`

## 已知限制

- 已用 Web 构建验证出生点抽取、障碍检查、双端坐标同步；未在真实 TapTap 双设备房间中跑完整对局。
- 云测试未重跑；2.2.7 包尚未上传平台。
- 平台当前记录版本为 2.5.0，本地包为 2.2.7，上传前需要统一版本口径。

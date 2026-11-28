import { _decorator, AudioClip, Color, Label, Node } from 'cc';
import { C, COL_GOLD, COL_MUTED, COL_GREEN, COL_RED } from '../config/Palette';
import { W, H, PLAY, TOTAL_TIME, PVP_MAX_HP, PVP_DAMAGE_SCALE, PVP_HIT_CAP, ONLINE_PACKET_LIMIT, ONLINE_SNAPSHOT_BUDGET, TAPTAP_LEADERBOARD_IDS, TAPTAP_ONLINE_MODE_IDS, TAPTAP_COOP_BOARD_ID } from '../config/GameConstants';
import { WEAPONS, CHARS, MAPS, KINDS, ONLINE_ENEMY_KINDS, ONLINE_ENEMY_KIND_INDEX } from '../config/GameData';
import type {
    WeaponDef, CharLook, MapDef, SkinDef, Enemy, Bullet, EBullet, Pickup, OnlineScoreRow,
    Mode, SaveData,
} from '../core/GameTypes';
import { GameStateBase } from '../core/GameStateBase';
import { clamp, fmtClock, fmtTime, len, dist, segDist } from '../utils/MathUtils';

const { ccclass } = _decorator;

/**
 * Online transport, room lifecycle, snapshots, 1v1 authority and leaderboards.
 * Gameplay entry points are abstract here and implemented by the main controller.
 */
@ccclass('ZFOnlineBase')
export abstract class GameOnlineBase extends GameStateBase {
    protected lbIdFor(mapId: string): string {
        const injected = (globalThis as any).__ZF_LB_IDS;
        const fromInjected = injected && typeof injected[mapId] === 'string' ? injected[mapId] : '';
        return fromInjected || TAPTAP_LEADERBOARD_IDS[mapId] || '';
    }
    protected modeLbId(kind: string, mapId: string): string {
        const key = kind + ':' + mapId;
        const injected = (globalThis as any).__ZF_MODE_LB_IDS;
        const fromInjected = injected && typeof injected[key] === 'string' ? injected[key] : '';
        if (kind === 'coop') return fromInjected || TAPTAP_COOP_BOARD_ID;
        return fromInjected || TAPTAP_ONLINE_MODE_IDS[key] || '';
    }
    protected submitModeScore(kind: string, mapId: string, score: number, onDone: (msg: string) => void) {
        const id = this.modeLbId(kind, mapId);
        if (!id) { onDone('联机榜未配置 · 已记录本机最佳'); return; }
        const manager = this.tapLeaderboardManager();
        if (!manager) { onDone('未检测到 TapTap 环境 · 已记录本机最佳'); return; }
        if (!this.tapLoginReady && !this.tapLoginFailed && this.ensureTapLogin(() => this.submitModeScore(kind, mapId, score, onDone))) {
            onDone('正在登录 TapTap · 随后提交联机榜…');
            return;
        }
        try {
            manager.submitScores({
                scores: [{ leaderboardId: id, score: Math.max(0, Math.floor(score)) }],
                callback: {
                    onSuccess: () => {
                        if (kind === 'coop') this.coopLbCache = null;
                        onDone('联机榜已提交');
                    },
                    onFailure: (code: number) => onDone('联机榜提交失败（' + code + '）· 本机最佳已保留'),
                },
            });
        } catch (e) { onDone('联机榜提交异常 · 本机最佳已保留'); }
    }
    protected tapLeaderboardManager(): any {
        if (this.lbManager) return this.lbManager;
        try {
            const tap = (globalThis as any).tap;
            if (tap && typeof tap.getLeaderboardManager === 'function') {
                this.lbManager = tap.getLeaderboardManager();
            }
        } catch (e) { this.lbManager = null; }
        return this.lbManager;
    }
    protected renderLocalBoard() {
        const board = this.endlessBoard(this.endlessMap);
        const md = this.mapDef(this.endlessMap);
        this.text('eBoardHead', md.name + ' · 生存榜 TOP5 · 本机');
        for (let i = 0; i < 5; i++) {
            const t = board[i];
            this.text('eBoard' + i, i === 0 && !t ? '暂无记录 · 先跑一局留下成绩' : (t ? '#' + (i + 1) + '   ' + t.name + '   [' + t.id + ']   ' + fmtTime(t.t) : ''));
        }
    }
    protected renderOnlineBoard(rows: OnlineScoreRow[]) {
        const md = this.mapDef(this.endlessMap);
        this.text('eBoardHead', md.name + ' · TapTap 生存榜 TOP5');
        for (let i = 0; i < 5; i++) {
            const r = rows[i];
            this.text('eBoard' + i, i === 0 && !r ? 'TapTap 榜上暂无成绩' : (r ? '#' + r.rank + '   ' + r.name + '   ' + fmtTime(r.score) : ''));
        }
    }
    protected updateOnlineLabels() {
        const id = this.lbIdFor(this.endlessMap);
        const tapReady = !!this.tapLeaderboardManager();
        this.text('eOnline', this.lbMessage || (id ? 'TapTap 联网榜 · 等待同步' : 'TapTap 联网榜未配置 · 当前为本机记录'));
        const color = this.lbStatus === 'ready' ? C(139, 211, 180)
            : this.lbStatus === 'loading' ? C(171, 219, 255)
            : this.lbStatus === 'error' ? C(236, 132, 112) : C(137, 152, 149);
        const lab = this.label('eOnline'); if (lab) lab.color = color;
        const open = this.label('eOpen');
        if (open) open.color = (id && tapReady) ? C(171, 219, 255) : C(98, 112, 111);
    }
    protected loadOnlineBoard(force: boolean) {
        const mapId = this.endlessMap;
        this.lbRowsMap = mapId;
        const id = this.lbIdFor(mapId);
        if (!id) {
            this.lbStatus = 'disabled';
            this.lbMessage = 'TapTap 联网榜未配置 · 当前为本机记录';
            this.lbRows = [];
            this.renderLocalBoard();
            this.updateOnlineLabels();
            return;
        }
        const manager = this.tapLeaderboardManager();
        if (!manager) {
            this.lbStatus = 'offline';
            this.lbMessage = '未检测到 TapTap 小游戏环境 · 当前为本机记录';
            this.lbRows = [];
            this.renderLocalBoard();
            this.updateOnlineLabels();
            return;
        }
        if (!this.tapLoginReady && !this.tapLoginFailed && this.ensureTapLogin(() => this.loadOnlineBoard(true))) {
            this.lbStatus = 'loading';
            this.lbMessage = '正在登录 TapTap · 随后同步榜单…';
            this.renderLocalBoard();
            this.updateOnlineLabels();
            return;
        }
        const cached = this.lbCache[mapId];
        if (!force && cached && Date.now() - cached.at < 60000) {
            this.lbStatus = 'ready';
            this.lbRows = cached.rows;
            this.lbMessage = 'TapTap 联网榜 · 已同步 · 每张地图独立榜';
            this.renderOnlineBoard(cached.rows);
            this.updateOnlineLabels();
            return;
        }
        this.lbStatus = 'loading';
        this.lbRows = [];
        this.lbMessage = 'TapTap 联网榜 · 同步中…';
        this.renderLocalBoard();
        this.updateOnlineLabels();
        const seq = ++this.lbRequestSeq;
        try {
            manager.loadLeaderboardScores({
                leaderboardId: id,
                maxSize: 10,
                nextPage: undefined,
                periodToken: undefined,
                callback: {
                    onSuccess: (res: any) => {
                        if (seq !== this.lbRequestSeq || mapId !== this.endlessMap) return;
                        const raw = (res && res.scores) || [];
                        const rows: OnlineScoreRow[] = raw.slice(0, 5).map((s: any, i: number) => ({
                            rank: Number(s.rank ?? s.ranking ?? i + 1) || (i + 1),
                            name: String((s.user && s.user.name) || s.userName || s.name || (s.player && s.player.name) || 'TapTap玩家').slice(0, 12),
                            score: Number(s.score ?? s.value ?? 0) || 0,
                        }));
                        this.lbCache[mapId] = { at: Date.now(), rows };
                        this.lbStatus = 'ready';
                        this.lbRows = rows;
                        this.lbMessage = rows.length ? 'TapTap 联网榜 · 已同步 · 每张地图独立榜' : 'TapTap 联网榜 · 榜上暂无成绩';
                        this.renderOnlineBoard(rows);
                        this.updateOnlineLabels();
                    },
                    onFailure: (code: number, message: string) => {
                        if (seq !== this.lbRequestSeq || mapId !== this.endlessMap) return;
                        this.lbStatus = 'error';
                        this.lbMessage = '联网榜暂不可用（' + code + '）· 当前为本机记录';
                        this.lbRows = [];
                        this.renderLocalBoard();
                        this.updateOnlineLabels();
                    },
                },
            });
        } catch (e) {
            this.lbStatus = 'error';
            this.lbMessage = '排行榜接口异常 · 当前为本机记录';
            this.renderLocalBoard();
            this.updateOnlineLabels();
        }
    }
    protected openTapLeaderboard() {
        const id = this.lbIdFor(this.endlessMap);
        if (!id) {
            this.showToast('先在 TapTap 开发者中心创建榜单并填入排行榜 ID', COL_GOLD);
            return;
        }
        const manager = this.tapLeaderboardManager();
        if (!manager) {
            this.showToast('当前不是 TapTap 小游戏环境 · 无法打开联网榜', COL_GOLD);
            return;
        }
        if (!this.tapLoginReady && !this.tapLoginFailed && this.ensureTapLogin(() => this.openTapLeaderboard())) {
            this.showToast('正在登录 TapTap · 请稍候', C(171, 219, 255));
            return;
        }
        try {
            manager.openLeaderboard({
                leaderboardId: id,
                collection: 'public',
                callback: {
                    onSuccess: () => { },
                    onFailure: (code: number, message: string) => this.showToast('打开排行榜失败（' + code + '）', COL_RED),
                },
            });
        } catch (e) { this.showToast('打开排行榜失败 · 请检查登录状态', COL_RED); }
    }
    protected submitOnlineScore(seconds: number): 'submitting' | 'disabled' | 'offline' | 'error' {
        const id = this.lbIdFor(this.mapId);
        if (!id) return 'disabled';
        const manager = this.tapLeaderboardManager();
        if (!manager) return 'offline';
        if (!this.tapLoginReady && !this.tapLoginFailed && this.ensureTapLogin(() => { this.submitOnlineScore(seconds); })) {
            return 'submitting';
        }
        const score = Math.max(0, Math.floor(seconds));
        try {
            manager.submitScores({
                scores: [{ leaderboardId: id, score }],
                callback: {
                    onSuccess: () => {
                        this.lbSubmitText = 'TapTap 联网榜已提交';
                        delete this.lbCache[this.mapId];
                        if (this.mode === 'result' && this.runEndless) {
                            const md = this.mapDef(this.mapId);
                            this.text('rSub', md.name + ' · TapTap 联网榜已提交');
                        }
                    },
                    onFailure: (code: number, message: string) => {
                        this.lbSubmitText = '联网榜提交失败（' + code + '）';
                        if (this.mode === 'result' && this.runEndless) {
                            const md = this.mapDef(this.mapId);
                            this.text('rSub', md.name + ' · 本地榜已记录 · 联网榜提交失败（' + code + '）');
                        }
                    },
                },
            });
            return 'submitting';
        } catch (e) { return 'error'; }
    }
    protected refreshOnlineBoard() {
        const ready = this.coopLbStatus === 'ready';
        const loading = this.coopLbStatus === 'loading';
        const rows: string[] = [];
        if (ready) {
            this.text('oBoardHead', '双 人 合 作 · TapTap 排 行 榜 TOP5');
            if (this.coopLbRows.length) {
                for (let i = 0; i < this.coopLbRows.length && i < 5; i++) {
                    const r = this.coopLbRows[i];
                    rows.push('#' + r.rank + '   ' + r.name + '    ' + fmtTime(r.score));
                }
            } else {
                rows.push('榜上暂无成绩 · 先合作一局留下记录');
            }
        } else {
            const coop = this.save.onlineCoopBest || 0;
            const pvp = this.save.onlinePvpBest || 0;
            this.text('oBoardHead', loading ? '双 人 合 作 · 排 行 榜 同 步 中' : '双 人 合 作 · 本 机 纪 录');
            rows.push('本机合作最佳    ' + fmtTime(coop));
            rows.push('1v1 对战最佳    ' + String(pvp) + ' 分');
            rows.push('联机场次        ' + String(this.save.onlineRuns || 0) + ' 场');
            rows.push('当前状态        ' + (this.onlineConnected ? '房间已连接' : '未连接'));
            rows.push(this.coopLbMessage || ('房间号          ' + (this.onlineRoomId || '—')));
        }
        for (let i = 0; i < 5; i++) {
            this.text('oBoard' + i, rows[i] || '');
            this.put('oBoard' + i, 0, -78 - i * 27);
        }
        this.text('oBoardOpen', ready ? '查 看 完 整 排 行 榜' : '刷 新 双 人 排 行 榜');
        this.text('oHint', this.coopLbMessage || (ready
            ? 'TapTap 双人合作榜 · 点下方按钮打开完整排行'
            : '双人合作榜未同步 · 当前显示本机合作记录'));
        const head = this.label('oBoardHead');
        if (head) head.color = ready ? C(139, 211, 180) : C(215, 181, 112);
        const open = this.label('oBoardOpen');
        if (open) open.color = ready ? C(171, 219, 255) : C(255, 210, 94);
    }
    protected loadCoopBoard(force: boolean) {
        if (this.coopLbStatus === 'loading' && !force) return;
        const id = this.modeLbId('coop', this.mapId);
        if (!id) {
            this.coopLbStatus = 'disabled';
            this.coopLbMessage = '双人合作榜未配置 · 显示本机合作记录';
            this.coopLbRows = [];
            this.refreshOnlineBoard();
            return;
        }
        const manager = this.tapLeaderboardManager();
        if (!manager) {
            this.coopLbStatus = 'offline';
            this.coopLbMessage = '未检测到 TapTap 环境 · 显示本机合作记录';
            this.coopLbRows = [];
            this.refreshOnlineBoard();
            return;
        }
        if (!this.tapLoginReady && !this.tapLoginFailed && this.ensureTapLogin(() => this.loadCoopBoard(true))) {
            this.coopLbStatus = 'loading';
            this.coopLbMessage = '正在登录 TapTap · 随后同步双人合作榜…';
            this.refreshOnlineBoard();
            return;
        }
        if (!force && this.coopLbCache && Date.now() - this.coopLbCache.at < 60000) {
            this.coopLbStatus = 'ready';
            this.coopLbRows = this.coopLbCache.rows;
            this.coopLbMessage = this.coopLbRows.length ? 'TapTap 双人合作榜 · 已同步' : 'TapTap 双人合作榜 · 榜上暂无成绩';
            this.refreshOnlineBoard();
            return;
        }
        this.coopLbStatus = 'loading';
        this.coopLbRows = [];
        this.coopLbMessage = 'TapTap 双人合作榜 · 同步中…';
        this.refreshOnlineBoard();
        const seq = ++this.coopLbRequestSeq;
        try {
            manager.loadLeaderboardScores({
                leaderboardId: id,
                maxSize: 10,
                nextPage: undefined,
                periodToken: undefined,
                callback: {
                    onSuccess: (res: any) => {
                        if (seq !== this.coopLbRequestSeq) return;
                        const raw = (res && res.scores) || [];
                        const rows: OnlineScoreRow[] = raw.slice(0, 5).map((s: any, i: number) => ({
                            rank: Number(s.rank ?? s.ranking ?? i + 1) || (i + 1),
                            name: String((s.user && s.user.name) || s.userName || s.name || (s.player && s.player.name) || 'TapTap玩家').slice(0, 12),
                            score: Number(s.score ?? s.value ?? 0) || 0,
                        }));
                        this.coopLbCache = { at: Date.now(), rows };
                        this.coopLbRows = rows;
                        this.coopLbStatus = 'ready';
                        this.coopLbMessage = rows.length ? 'TapTap 双人合作榜 · 已同步' : 'TapTap 双人合作榜 · 榜上暂无成绩';
                        this.refreshOnlineBoard();
                    },
                    onFailure: (code: number, message: string) => {
                        if (seq !== this.coopLbRequestSeq) return;
                        this.coopLbStatus = 'error';
                        this.coopLbRows = [];
                        this.coopLbMessage = '双人合作榜暂不可用（' + code + '）· 显示本机合作记录';
                        this.refreshOnlineBoard();
                    },
                },
            });
        } catch (e) {
            this.coopLbStatus = 'error';
            this.coopLbRows = [];
            this.coopLbMessage = '双人合作榜接口异常 · 显示本机合作记录';
            this.refreshOnlineBoard();
        }
    }
    protected openCoopLeaderboard() {
        const id = this.modeLbId('coop', this.mapId);
        if (!id) {
            this.showOnlineToast('双人合作榜未配置', COL_GOLD);
            return;
        }
        const manager = this.tapLeaderboardManager();
        if (!manager) {
            this.showOnlineToast('当前不是 TapTap 小游戏环境 · 无法打开完整榜', COL_GOLD);
            return;
        }
        if (!this.tapLoginReady && !this.tapLoginFailed && this.ensureTapLogin(() => this.openCoopLeaderboard())) {
            this.showOnlineToast('正在登录 TapTap · 请稍候', C(171, 219, 255));
            return;
        }
        try {
            manager.openLeaderboard({
                leaderboardId: id,
                collection: 'public',
                callback: {
                    onSuccess: () => { },
                    onFailure: (code: number) => this.showOnlineToast('打开双人合作榜失败（' + code + '）', COL_RED),
                },
            });
        } catch (e) { this.showOnlineToast('打开双人合作榜失败 · 请检查登录状态', COL_RED); }
    }
    protected onCoopBoardAction() {
        if (this.coopLbStatus === 'ready') {
            this.openCoopLeaderboard();
            return;
        }
        if (!this.tapLeaderboardManager()) {
            this.showOnlineToast('当前不是 TapTap 小游戏环境 · 无法同步排行榜', COL_GOLD);
            this.loadCoopBoard(true);
            return;
        }
        this.loadCoopBoard(true);
        this.showOnlineToast('正在同步 TapTap 双人合作榜…', C(171, 219, 255));
    }
    protected setFriendLabelActive(key: string, active: boolean) {
        const l = this.labels[key];
        if (l) l.node.active = active;
    }
    protected friendCodeText(code: string) {
        return code ? code.split('').join(' ') : '_ _ _ _ _ _';
    }
    protected onlineTap(x: number, y: number) {
        if (this.adTimer > 0) return;
        if (this.inRect({ x, y }, 0, -413, 190, 40)) { this.closeOnline(); return; }
        if (this.inRect({ x, y }, 0, -224, 190, 32)) { this.onCoopBoardAction(); return; }
        if (this.onlineMatchPending) {
            this.showOnlineToast('正在匹配房间 · 请稍候', C(139, 211, 180));
            return;
        }
        if (this.inRect({ x, y }, -125, 164, 164, 36)) { this.openFriendRoom('coop'); return; }
        if (this.inRect({ x, y }, 125, 164, 164, 36)) { this.openFriendRoom('pvp'); return; }
        if (this.inRect({ x, y }, -233, 150, 216, 250)) { this.startOnlineMatch('coop'); return; }
        if (this.inRect({ x, y }, 17, 150, 216, 250)) { this.startOnlineMatch('pvp'); return; }
    }
    protected showOnlineToast(message: string, color: Color = COL_GOLD) {
        this.onlineToast = message;
        this.toastText = message;
        this.toastTimer = 2.2;
        this.showToast(message, color);
    }
    protected onlineManagerRef(): any {
        const api: any = (globalThis as any).tap;
        if (!api || typeof api.getOnlineBattleManager !== 'function') return null;
        if (!this.onlineManager) this.onlineManager = api.getOnlineBattleManager();
        return this.onlineManager;
    }
    protected onlineErrText(err: any) {
        if (!err) return '未知错误';
        const parts: string[] = [];
        const code = (err.errno !== undefined && err.errno !== null && String(err.errno) !== '')
            ? String(err.errno)
            : ((err.code !== undefined && err.code !== null && String(err.code) !== '') ? String(err.code) : '');
        if (code) parts.push('[' + code + ']');
        const msg = err.errMsg || err.message || err.msg || err.detail || err.errorMessage;
        if (msg) parts.push(String(msg));
        if (!parts.length) {
            try { parts.push(JSON.stringify(err)); } catch (e) { parts.push(String(err)); }
        }
        return parts.join(' · ').slice(0, 160);
    }
    protected waitForTapLogin(timeoutMs = 12000): Promise<boolean> {
        if (this.tapLoginReady) return Promise.resolve(true);
        const api = this.tapApi();
        if (!api || typeof api.login !== 'function') return Promise.resolve(false);
        if (this.tapLoginFailed) {
            this.tapLoginFailed = false;
            this.tapLoginPending = false;
        }
        return new Promise<boolean>((resolve) => {
            let settled = false;
            const finish = (ok: boolean) => {
                if (settled) return;
                settled = true;
                resolve(ok);
            };
            const started = this.ensureTapLogin(() => finish(true));
            if (!started) finish(false);
            setTimeout(() => finish(this.tapLoginReady), timeoutMs);
        });
    }
    protected connectOnlineManager(manager: any): Promise<any> {
        if (this.onlineConnected && this.onlinePlayerId) return Promise.resolve({ playerId: this.onlinePlayerId, errMsg: 'already connected' });
        if (this.onlineConnectPromise) return this.onlineConnectPromise;
        const task = new Promise<any>((resolve, reject) => {
            let settled = false;
            let timer: any = null;
            const ok = (res: any) => {
                if (settled) return;
                settled = true;
                if (timer) clearTimeout(timer);
                this.onlineConnected = true;
                this.onlinePlayerId = (res && (res.playerId || res.id)) || this.onlinePlayerId || '';
                resolve(res || { playerId: this.onlinePlayerId, errMsg: 'connect:ok' });
            };
            const bad = (err: any) => {
                if (settled) return;
                settled = true;
                if (timer) clearTimeout(timer);
                this.onlineConnected = false;
                this.onlineInRoom = false;
                reject(err instanceof Error ? err : { errMsg: this.onlineErrText(err) });
            };
            timer = setTimeout(() => bad({ errMsg: '连接超时（12 秒）', errno: 'TIMEOUT' }), 12000);
            try {
                const ret = manager.connect({ success: ok, fail: bad });
                if (ret && typeof ret.then === 'function') ret.then(ok, bad);
            } catch (e) {
                bad(e);
            }
        });
        this.onlineConnectPromise = task;
        task.then(
            () => { if (this.onlineConnectPromise === task) this.onlineConnectPromise = null; },
            () => { if (this.onlineConnectPromise === task) this.onlineConnectPromise = null; },
        );
        return task;
    }
    protected leaveOnlineRoom(): Promise<void> {
        const manager = this.onlineManager;
        if (!manager || typeof manager.leaveRoom !== 'function' || !this.onlineInRoom) {
            this.onlineInRoom = false;
            return Promise.resolve();
        }
        if (this.onlineLeavePromise) return this.onlineLeavePromise;
        const task = new Promise<void>((resolve) => {
            let settled = false;
            let timer: any = null;
            const finish = () => {
                if (settled) return;
                settled = true;
                if (timer) clearTimeout(timer);
                this.onlineInRoom = false;
                // 不假设 leaveRoom 一定断开了底层连接：保留 playerId，下一次
                // connect 若返回 [14] already connected，就直接复用这条连接。
                this.onlineConnected = false;
                resolve();
            };
            timer = setTimeout(() => finish(), 1500);
            try {
                const ret = manager.leaveRoom({
                    data: { roomId: this.onlineRoomId },
                    success: () => finish(),
                    fail: () => finish(),
                });
                if (ret && typeof ret.then === 'function') ret.then(() => finish(), () => finish());
            } catch (e) {
                finish();
            }
        });
        this.onlineLeavePromise = task;
        task.then(() => { if (this.onlineLeavePromise === task) this.onlineLeavePromise = null; });
        return task;
    }
    protected isOnlineAuthError(err: any) {
        const text = this.onlineErrText(err);
        return /4105|SESSION_REQUIRED|unauthor|authorization|login|登录|认证/i.test(text);
    }
    protected isAlreadyConnectedError(err: any) {
        return /\[14\]|already connected|already_connected|ALREADY_CONNECTED/i.test(this.onlineErrText(err));
    }
    protected disconnectOnlineManager(manager: any): Promise<void> {
        if (!manager || typeof manager.disconnect !== 'function') return Promise.resolve();
        return new Promise<void>((resolve) => {
            let settled = false;
            let timer: any = null;
            const finish = () => {
                if (settled) return;
                settled = true;
                if (timer) clearTimeout(timer);
                this.onlineConnected = false;
                resolve();
            };
            timer = setTimeout(() => finish(), 1500);
            try {
                const ret = manager.disconnect({ success: finish, fail: finish });
                if (ret && typeof ret.then === 'function') ret.then(finish, finish);
            } catch (e) {
                finish();
            }
        });
    }
    protected ensureOnlineReady(manager: any): Promise<any> {
        return this.waitForTapLogin().then(() => {
            const connect = () => this.connectOnlineManager(manager).catch((err: any) => {
                if (this.isAlreadyConnectedError(err)) {
                    // [14] already connected：若当前不在房间且已有 playerId，
                    // 直接复用这条连接；否则断开重连拿一个新的 playerId。
                    if (this.onlinePlayerId && !this.onlineInRoom) {
                        this.onlineConnected = true;
                        return { playerId: this.onlinePlayerId, errMsg: 'already connected' };
                    }
                    this.onlineConnected = false;
                    this.onlinePlayerId = '';
                    const leave = this.onlineInRoom ? this.leaveOnlineRoom() : Promise.resolve();
                    return leave
                        .then(() => this.disconnectOnlineManager(manager))
                        .then(() => new Promise((r) => setTimeout(r, 300)))
                        .then(() => this.connectOnlineManager(manager));
                }
                if (this.isOnlineAuthError(err)) {
                    this.tapLoginReady = false;
                    this.tapLoginFailed = false;
                    this.tapLoginPending = false;
                    return this.waitForTapLogin().then(() => this.connectOnlineManager(manager));
                }
                throw err;
            });
            const afterLeave = () => {
                if (this.onlineConnected && this.onlinePlayerId) return Promise.resolve({ playerId: this.onlinePlayerId });
                return connect();
            };
            if (this.onlineInRoom || this.onlineLeavePromise) return this.leaveOnlineRoom().then(afterLeave);
            return afterLeave();
        });
    }
    protected bindOnlineEvents(manager: any) {
        if (this.onlineListenerReady || !manager) return;
        const entered = (info: any) => {
            const p = info && (info.playerInfo || info.player || info);
            const id = p && p.id;
            if (!id || id === this.onlinePlayerId) return;
            this.onlinePeerId = id;
            this.onlineStatus = '对手已加入 · 房间 ' + (this.onlineRoomId || '');
            this.showOnlineToast('对手已加入，正在准备战场', C(139, 211, 180));
            if (this.onlineRole === 'host' && !this.onlineStarted) {
                this.scheduleOnce(() => { if (!this.onlineStarted && this.onlineKind) this.beginOnlineRun('host'); }, 0.45);
            }
        };
        const left = (info: any) => {
            const p = info && (info.playerInfo || info.player || info);
            const id = p && (p.id || info.playerId);
            if (!id || id === this.onlinePeerId) {
                this.onlineStatus = '对手已离开 · 返回大厅';
                this.showOnlineToast('对手已离开房间', COL_RED);
                if (this.mode === 'playing') this.finishOnline(false, '对手离开房间');
                this.onlineStarted = false;
                if (this.mode === 'friendRoom') {
                    this.friendWaiting = false;
                    this.friendRoomCode = '';
                    this.onlineRoomId = '';
                    this.onlineStatus = '好友已离开 · 请返回大厅重新建房';
                }
            }
        };
        const message = (info: any) => this.onOnlineMessage(info);
        const disconnected = (info: any) => {
            this.onlineConnected = false;
            this.onlineInRoom = false;
            this.onlineStatus = '连接已断开' + (info && info.reason ? ' · ' + info.reason : '');
            if (this.mode === 'playing') this.finishOnline(false, '连接断开');
            else this.showOnlineToast('TapTap 联机连接已断开', COL_RED);
        };
        const serviceError = (info: any) => {
            this.onlineStatus = '联机服务不可用 · ' + ((info && (info.errorMessage || info.errMsg)) || '未知错误')
                + (info && info.errorCode !== undefined ? ' · code=' + info.errorCode : '');
            this.showOnlineToast(this.onlineStatus, COL_RED);
        };
        try {
            manager.registerListener({
                onPlayerEntered: entered,
                playerEnterRoom: entered,
                onPlayerLeft: left,
                playerLeaveRoom: left,
                playerOffline: left,
                onCustomMessageReceived: message,
                onCustomMessage: message,
                onDisconnected: disconnected,
                onBattleServiceError: serviceError,
            });
            this.onlineListenerReady = true;
        } catch (e) {
            this.onlineListenerReady = false;
        }
    }
    protected startOnlineMatch(kind: 'coop' | 'pvp') {
        const manager = this.onlineManagerRef();
        if (!manager) {
            this.onlineStatus = '当前环境没有 TapTap 联机服务';
            this.showOnlineToast('请在 TapTap 小游戏中运行 · Web 预览不支持联机', COL_RED);
            return;
        }
        this.onlineKind = kind;
        this.onlineStarted = false;
        this.onlineResultSent = false;
        this.onlineMatchPending = true;
        this.onlinePeerId = '';
        this.onlineRoomId = '';
        this.onlineStatus = '正在连接 TapTap 联机服务器…';
        this.bindOnlineEvents(manager);
        const doMatch = () => {
            this.onlineStatus = '正在匹配 ' + (kind === 'coop' ? '双人合作' : '1v1 对战') + '…';
            this.refreshOnlineBoard();
            const data = {
                roomCfg: {
                    maxPlayerCount: 2,
                    type: 'ZF_' + kind.toUpperCase(),
                    matchParams: { level: String(Math.max(1, this.save.meta.power || 1)), score: String(Math.floor(this.save.bestTime || 0)) },
                },
                playerCfg: { customStatus: 0, customProperties: JSON.stringify({ name: this.tapName || this.save.profileName || '幸存者', char: this.charId }) },
            };
            try {
                manager.matchRoom({
                    data,
                    success: (res: any) => this.onOnlineMatched(res, kind),
                    fail: (err: any) => {
                        this.onlineMatchPending = false;
                        this.onlineInRoom = false;
                        this.onlineStatus = '匹配失败 · ' + this.onlineErrText(err);
                        this.showOnlineToast(this.onlineStatus, COL_RED);
                    },
                });
            } catch (e: any) {
                this.onlineMatchPending = false;
                this.onlineStatus = '匹配调用失败 · ' + (e && e.message ? e.message : '未知错误');
                this.showOnlineToast(this.onlineStatus, COL_RED);
            }
        };
        if (this.onlineConnected && this.onlinePlayerId && !this.onlineInRoom) { doMatch(); return; }
        this.ensureOnlineReady(manager).then(
            () => { doMatch(); },
            (err: any) => {
                this.onlineMatchPending = false;
                this.onlineStatus = '联机连接失败 · ' + this.onlineErrText(err);
                this.showOnlineToast(this.onlineStatus, COL_RED);
                console.warn('[TapTap online] connect failed:', err);
            },
        );
    }
    protected onOnlineMatched(res: any, kind: 'coop' | 'pvp') {
        this.onlineMatchPending = false;
        const room = (res && res.roomInfo) || res || {};
        this.onlineRoomId = room.id || room.roomId || '';
        this.onlineInRoom = true;
        const players = Array.isArray(room.players) ? room.players : [];
        const selfId = this.onlinePlayerId || '';
        this.onlineRole = room.ownerId && selfId && room.ownerId !== selfId ? 'guest' : 'host';
        this.onlinePeerId = (players.find((p: any) => p && p.id !== selfId) || {}).id || '';
        this.onlineRemoteReady = false;
        this.onlineConnected = true;
        this.onlineStatus = '房间已创建 · ' + (this.onlineRoomId || '等待同步') + ' · ' + (this.onlineRole === 'host' ? '房主' : '加入者');
        this.refreshOnlineBoard();
        if (this.onlineRole === 'host') {
            if (players.length >= 2) this.scheduleOnce(() => { if (!this.onlineStarted) this.beginOnlineRun('host'); }, 0.35);
            else this.showOnlineToast('等待对手加入 · 分享房间 ' + (this.onlineRoomId || ''), C(139, 211, 180));
        } else {
            this.sendOnline({ t: 'ready', name: this.tapName || this.save.profileName || '幸存者', char: this.charId, hp: Math.round(this.maxHp) });
            this.showOnlineToast('已加入房间 · 等待房主开始', C(139, 211, 180));
        }
    }
    protected openFriendRoom(kind: 'coop' | 'pvp') {
        if (this.onlineMatchPending) {
            this.showOnlineToast('正在联机 · 请稍候', COL_GOLD);
            return;
        }
        this.friendRoomKind = kind;
        this.friendRoomCode = '';
        this.friendJoinCode = '';
        this.friendWaiting = false;
        this.friendCreatePending = false;
        this.friendJoinPending = false;
        this.toastTimer = 0;
        this.setMode('friendRoom');
        this.playSfx('ui_click', 0.8);
    }
    protected friendTap(x: number, y: number) {
        if (this.adTimer > 0) return;
        if (this.inRect({ x, y }, 0, -393, 190, 40)) { this.backToOnlineLobby(); return; }
        if (this.friendWaiting) {
            if (this.inRect({ x, y }, 0, 116, 210, 48)) { this.copyFriendCode(); return; }
            if (this.inRect({ x, y }, 0, 50, 210, 44)) { this.backToOnlineLobby(true); return; }
            return;
        }
        if (this.friendCreatePending || this.friendJoinPending) return;
        if (this.inRect({ x, y }, 0, 194, 280, 58)) { this.createFriendRoom(); return; }
        if (this.inRect({ x, y }, 0, 110, 280, 50)) {
            this.friendJoinCode = '';
            this.toastTimer = 0;
            this.setMode('friendJoin');
            this.playSfx('ui_click', 0.7);
        }
    }
    protected friendJoinTap(x: number, y: number) {
        if (this.adTimer > 0) return;
        if (this.inRect({ x, y }, 0, -393, 160, 40)) {
            this.friendJoinCode = '';
            this.toastTimer = 0;
            this.setMode('friendRoom');
            return;
        }
        if (this.friendJoinPending) return;
        const cols = [-120, 0, 120];
        const rows = [150, 60, -30, -120];
        for (let i = 0; i < 10; i++) {
            const row = i < 9 ? Math.floor(i / 3) : 3;
            const col = i < 9 ? i % 3 : 1;
            if (Math.abs(x - cols[col]) <= 46 && Math.abs(y - rows[row]) <= 30) {
                if (this.friendJoinCode.length < 6) {
                    this.friendJoinCode += String((i + 1) % 10);
                    this.playSfx('ui_click', 0.5);
                }
                return;
            }
        }
        if (this.inRect({ x, y }, -120, -122, 90, 56)) {
            this.friendJoinCode = this.friendJoinCode.slice(0, -1);
            this.playSfx('ui_click', 0.5);
            return;
        }
        if (this.inRect({ x, y }, 120, -122, 90, 56)) this.submitFriendJoin();
    }
    protected backToOnlineLobby(leaveRoom = true) {
        if (leaveRoom) this.leaveOnlineRoom();
        this.onlineMatchPending = false;
        this.onlineStarted = false;
        this.onlineKind = '';
        this.onlinePvpSpawn = null;
        this.onlineRemoteBullets.length = 0;
        this.onlineRoomId = '';
        this.onlinePeerId = '';
        this.friendWaiting = false;
        this.friendRoomCode = '';
        this.friendJoinCode = '';
        this.friendCreatePending = false;
        this.friendJoinPending = false;
        if (this.remotePlayerNode) this.remotePlayerNode.active = false;
        this.setMode('onlineMenu');
        this.refreshOnlineBoard();
        this.playSfx('ui_click', 0.7);
    }
    protected copyFriendCode() {
        const code = this.friendRoomCode;
        if (!code) return;
        const api = this.tapApi();
        if (api && typeof api.setClipboardData === 'function') {
            try {
                api.setClipboardData({
                    data: code,
                    success: () => this.showOnlineToast('房号已复制：' + code, C(139, 211, 180)),
                    fail: () => this.showOnlineToast('房号：' + code + ' · 请手动发给好友', COL_GOLD),
                });
                return;
            } catch (e) { /* fall through */ }
        }
        this.showOnlineToast('房号：' + code + ' · 请手动发给好友', COL_GOLD);
    }
    protected friendPlayerCfg() {
        return {
            customStatus: 0,
            customProperties: JSON.stringify({
                name: this.tapName || this.save.profileName || '幸存者',
                char: this.charId,
                friend: true,
            }),
        };
    }
    protected prepareFriendSession(kind: 'coop' | 'pvp', done: (manager: any) => void) {
        const manager = this.onlineManagerRef();
        if (!manager) {
            this.friendCreatePending = false;
            this.friendJoinPending = false;
            this.onlineStatus = '当前环境没有 TapTap 联机服务';
            this.showOnlineToast('请在 TapTap 小游戏中运行 · Web 预览不支持好友房', COL_RED);
            return;
        }
        this.onlineKind = kind;
        this.onlineStarted = false;
        this.onlineResultSent = false;
        this.onlineMatchPending = true;
        this.onlinePeerId = '';
        this.onlineRoomId = '';
        this.onlineStatus = '正在连接 TapTap 联机服务器…';
        this.bindOnlineEvents(manager);
        const fail = (err: any) => {
            this.onlineMatchPending = false;
            this.friendCreatePending = false;
            this.friendJoinPending = false;
            this.onlineStatus = '联机连接失败 · ' + this.onlineErrText(err);
            this.showOnlineToast(this.onlineStatus, COL_RED);
            console.warn('[TapTap online] friend connect failed:', err);
        };
        this.ensureOnlineReady(manager).then(() => done(manager), fail);
    }
    protected createFriendRoom() {
        if (this.friendCreatePending || this.friendJoinPending) return;
        this.friendCreatePending = true;
        this.toastTimer = 0;
        this.prepareFriendSession(this.friendRoomKind, (manager) => {
            const code = String(100000 + Math.floor(Math.random() * 900000));
            const kind = this.friendRoomKind;
            const data = {
                roomCfg: {
                    maxPlayerCount: 2,
                    type: 'ZF_' + kind.toUpperCase() + '_FRIEND',
                    name: code,
                    customProperties: JSON.stringify({ code, friend: true, kind, name: '好友房 · ' + code }),
                },
                playerCfg: this.friendPlayerCfg(),
            };
            const ok = (res: any) => this.onFriendRoomReady(res, code);
            const bad = (err: any) => {
                this.onlineMatchPending = false;
                this.friendCreatePending = false;
                this.onlineInRoom = false;
                this.onlineStatus = '创建好友房失败 · ' + this.onlineErrText(err);
                this.showOnlineToast(this.onlineStatus, COL_RED);
            };
            try {
                if (typeof manager.createRoom === 'function') manager.createRoom({ data, success: ok, fail: bad });
                else manager.matchRoom({ data, success: ok, fail: bad });
            } catch (e: any) {
                this.onlineMatchPending = false;
                this.friendCreatePending = false;
                this.onlineStatus = '创建好友房异常 · ' + (e && e.message ? e.message : '未知错误');
                this.showOnlineToast(this.onlineStatus, COL_RED);
            }
        });
    }
    protected onFriendRoomReady(res: any, code: string) {
        this.onlineMatchPending = false;
        this.friendCreatePending = false;
        this.friendWaiting = true;
        this.friendRoomCode = code;
        this.onOnlineMatched(res, this.friendRoomKind);
        this.friendWaiting = true;
        this.friendRoomCode = code;
        this.onlineStatus = '好友房已创建 · 房号 ' + code;
        if (this.mode !== 'playing') {
            this.setMode('friendRoom');
            this.showOnlineToast('好友房已创建 · 把房号 ' + code + ' 发给好友', C(139, 211, 180));
        }
        this.refreshOnlineBoard();
    }
    protected submitFriendJoin() {
        if (this.friendJoinPending) return;
        const code = this.friendJoinCode;
        if (code.length !== 6) {
            this.showOnlineToast('请输入完整的 6 位房号', COL_RED);
            return;
        }
        this.friendJoinPending = true;
        this.toastTimer = 0;
        this.prepareFriendSession(this.friendRoomKind, (manager) => {
            const kind = this.friendRoomKind;
            const roomType = 'ZF_' + kind.toUpperCase() + '_FRIEND';
            const join = (roomId: string) => {
                try {
                    manager.joinRoom({
                        data: { roomId, playerCfg: this.friendPlayerCfg() },
                        success: (res: any) => this.onFriendJoined(res, code),
                        fail: (err: any) => {
                            this.onlineMatchPending = false;
                            this.friendJoinPending = false;
                            this.onlineStatus = '加入好友房失败 · ' + ((err && (err.errMsg || err.message)) || '房间可能已满或已开始');
                            this.showOnlineToast(this.onlineStatus, COL_RED);
                        },
                    });
                } catch (e: any) {
                    this.onlineMatchPending = false;
                    this.friendJoinPending = false;
                    this.onlineStatus = '加入好友房异常 · ' + (e && e.message ? e.message : '未知错误');
                    this.showOnlineToast(this.onlineStatus, COL_RED);
                }
            };
            const bad = (err: any) => {
                this.onlineMatchPending = false;
                this.friendJoinPending = false;
                this.onlineStatus = '获取好友房列表失败 · ' + ((err && (err.errMsg || err.message)) || '请稍后重试');
                this.showOnlineToast(this.onlineStatus, COL_RED);
            };
            try {
                if (typeof manager.getRoomList !== 'function') {
                    bad({ errMsg: '当前 TapTap 版本不支持好友房列表' });
                    return;
                }
                manager.getRoomList({
                    data: { type: roomType },
                    success: (res: any) => {
                        const list = (res && (res.roomList || res.rooms || res.list)) || [];
                        const target = list.find((r: any) => {
                            if (!r) return false;
                            let props: any = {};
                            try { props = typeof r.customProperties === 'string' ? JSON.parse(r.customProperties || '{}') : (r.customProperties || {}); } catch (e) { props = {}; }
                            return String(r.name || '').trim() === code || String(props.code || '') === code;
                        });
                        if (!target) {
                            bad({ errMsg: '没有找到房号 ' + code + ' · 请确认房号或让房主重开' });
                            return;
                        }
                        join(target.id || target.roomId);
                    },
                    fail: bad,
                });
            } catch (e: any) {
                bad(e);
            }
        });
    }
    protected onFriendJoined(res: any, code: string) {
        this.onlineMatchPending = false;
        this.friendJoinPending = false;
        this.friendWaiting = true;
        this.friendRoomCode = code;
        this.onOnlineMatched(res, this.friendRoomKind);
        this.friendWaiting = true;
        this.friendRoomCode = code;
        this.onlineStatus = '已加入好友房 · 房号 ' + code;
        if (this.mode !== 'playing') {
            this.setMode('friendRoom');
            this.showOnlineToast('已加入好友房 · 等房主开始', C(139, 211, 180));
        }
        this.refreshOnlineBoard();
    }
    protected sendOnline(data: any) {
        if (!this.onlineManager || !this.onlineConnected) return;
        let msg = '';
        try { msg = JSON.stringify(data); } catch (e) { return; }
        this.onlineLastPacketBytes = msg.length;
        if (msg.length > ONLINE_PACKET_LIMIT) { this.onlineDroppedPackets++; return; }
        try {
            this.onlineManager.sendCustomMessage({ data: { msg, type: 0 }, fail: () => { } });
        } catch (e) { /* ignore */ }
    }
    protected onOnlineMessage(info: any) {
        let data: any = info && (info.message !== undefined ? info.message : (info.msg !== undefined ? info.msg : (info.content !== undefined ? info.content : info.data)));
        if (data && typeof data === 'object' && typeof data.msg === 'string') data = data.msg;
        if (data === undefined) data = info;
        if (typeof data === 'string') {
            try { data = JSON.parse(data); } catch (e) { return; }
        }
        if (!data || typeof data !== 'object') return;
        const from = info && (info.playerId || info.fromPlayerId || info.fromUserId || info.from);
        if (from && from !== this.onlinePlayerId) this.onlinePeerId = from;
        if (data.t === 'start' && this.onlineRole === 'guest' && !this.onlineStarted) {
            if (data.kind === 'coop' || data.kind === 'pvp') {
                if (typeof data.map === 'string' && MAPS.some(m => m.id === data.map)) this.mapId = data.map;
                const hx = Number(data.hx), hy = Number(data.hy), gx = Number(data.gx), gy = Number(data.gy);
                this.onlinePvpSpawn = [hx, hy, gx, gy].every(v => isFinite(v))
                    ? { hx, hy, gx, gy }
                    : null;
                this.onlineKind = data.kind;
                this.scheduleOnce(() => this.beginOnlineRun('guest'), 0.05);
            }
            return;
        }
        if (data.t === 'ready' && this.onlineRole === 'host') {
            const ch = CHARS.find(c => c.id === String(data.char || ''));
            const readyHp = this.onlineKind === 'pvp' ? PVP_MAX_HP : (Number(data.hp) || (ch ? ch.hp : 0));
            if (readyHp > 0) {
                this.onlineRemoteReady = true;
                this.onlineRemoteMaxHp = readyHp;
                this.onlineRemoteHp = readyHp;
                this.onlineRemoteHpVisual = readyHp;
                this.onlineRemoteDown = false;
            }
            return;
        }
        if (data.t === 'input' && this.onlineRole === 'host') {
            // Guest input is movement/aim only. HP is owned by the host simulation.
            this.setOnlineRemoteTarget(Number(data.x) || 0, Number(data.y) || 0, Number(data.aim) || 0);
            this.onlineGuestUi = !!data.ui;
            if (this.onlineKind === 'pvp' && (typeof data.pb === 'string' || Array.isArray(data.pb))) {
                this.syncOnlinePlayerBullets(data.pb);
            }
            if (Array.isArray(data.h)) {
                // Hits ride the input packet so they cannot be starved by the
                // room's custom-message rate limit.
                for (const h of data.h) {
                    const e = this.enemies.find(x => x.id === Number(h.id) && x.used);
                    if (e) this.hitEnemy(e, Number(h.d) || 1, false, e.x, e.y, 'online');
                }
            }
            return;
        }
        if (data.t === 'pause') {
            if (!this.onlineStarted) return;
            if (data.on) {
                this.onlinePaused = true;
                this.onlinePauseOwner = String(data.who || '');
                if (this.mode === 'playing' || this.mode === 'upgrade') this.openPauseOverlay(true);
            } else if (this.onlinePaused) {
                this.resumeFromPause(false);
            }
            return;
        }
        if (data.t === 'snap') { if (this.onlineRole === 'guest') this.applyOnlineSnapshot(data); return; }
        if (data.t === 'buff' && this.onlineRole === 'host') {
            const id = Number(data.id);
            if (id) this.pickups = this.pickups.filter(x => !(x.kind === 'buff' && x.id === id));
            return;
        }
        if (data.t === 'pvp_hit' && this.onlineKind === 'pvp') {
            const who = String(data.who || '');
            const d = Math.max(0, Math.min(60, Number(data.d) || 0));
            if (who === this.onlineRole) {
                if (!data.blocked && d > 0) {
                    // Prefer the authoritative HP carried by pvp_hit. Custom
                    // messages can arrive out of order, so never heal on a late
                    // hit packet; the feedback must follow the real HP loss.
                    const authHp = data.hp !== undefined ? Number(data.hp) : this.playerHp - d;
                    this.applyLocalPvpHp(authHp, d);
                } else if (data.blocked) {
                    this.pvpHurtFeedback(0, true);
                }
                if (data.down) {
                    this.playerHp = 0;
                    this.hudHpVisual = 0;
                    if (this.mode === 'playing') this.handleOnlinePlayerDown();
                }
            } else {
                if (data.hp !== undefined) this.onlineRemoteHp = Math.max(0, Number(data.hp) || 0);
                if (data.down) this.triggerRemoteDown();
                else if (this.onlineRemoteDown) this.clearRemoteDown();
                if (data.blocked) this.showToast('对手处于无敌状态', C(154, 220, 255));
            }
            return;
        }
        if (data.t === 'hit' && this.onlineRole === 'host') {
            const e = this.enemies.find(x => x.id === Number(data.id) && x.used);
            if (e) this.hitEnemy(e, Number(data.d) || 1, false, e.x, e.y, 'online');
            return;
        }
        if (data.t === 'hits' && this.onlineRole === 'host' && Array.isArray(data.h)) {
            for (const h of data.h) {
                const e = this.enemies.find(x => x.id === Number(h.id) && x.used);
                if (e) this.hitEnemy(e, Number(h.d) || 1, false, e.x, e.y, 'online');
            }
            return;
        }
        if (data.t === 'dmg' && this.onlineKind === 'pvp') {
            if (this.onlineRole === 'host' && data.target === 'host') {
                const d = Math.max(0, Math.min(60, Number(data.d) || 0));
                if (this.invuln > 0 || this.mode === 'revive') {
                    this.sendOnline({ t: 'pvp_hit', who: 'host', d: 0, blocked: true });
                    return;
                }
                this.applyLocalPvpHp(this.playerHp - d, d);
                this.onlinePvpTaken += d;
                this.sendOnline({
                    t: 'pvp_hit', who: 'host', d,
                    hp: Math.round(this.playerHp), down: this.playerHp <= 0,
                });
                this.sendOnline({ t: 'hp', hp: Math.round(this.playerHp), ghp: Math.round(this.onlineRemoteHp) });
                if (this.playerHp <= 0) this.handleOnlinePlayerDown();
            }
            return;
        }
        if (data.t === 'hurt' && this.onlineRole === 'host') {
            this.onlineRemoteHp = Math.max(0, this.onlineRemoteHp - (Number(data.d) || 0));
            this.sendOnline({ t: 'hp', hp: Math.round(this.playerHp), ghp: Math.round(this.onlineRemoteHp) });
            if (this.onlineRemoteHp <= 0 && this.onlineKind === 'coop') this.finishOnline(false, '队友倒下');
            return;
        }
        if (data.t === 'revive' && this.onlineKind === 'pvp') {
            const hp = Number(data.hp) || this.maxHp;
            this.onlineRemoteMaxHp = PVP_MAX_HP;
            this.onlineRemoteHp = Math.max(1, Math.min(PVP_MAX_HP, hp));
            this.onlineRemoteHpVisual = this.onlineRemoteHp;
            this.clearRemoteDown();
            return;
        }
        if (data.t === 'dead') {
            if (this.onlineRole === 'host' && !this.onlineResultSent) {
                if (this.onlineKind === 'pvp') {
                    this.triggerRemoteDown();
                    this.finishOnline(true, '击倒对手');
                } else this.finishOnline(false, '队友倒下');
            }
            return;
        }
        if (data.t === 'hp') {
            if (this.onlineKind === 'pvp' && data.ghp !== undefined) {
                if (this.mode !== 'revive' && this.uiTime >= this.onlineReviveHoldUntil) {
                    // hp is the fallback feedback path: if the lightweight
                    // pvp_hit packet was throttled away, the HP correction still
                    // has to shake/red-flash the local player.
                    this.applyLocalPvpHp(Number(data.ghp), 0);
                }
                if (this.playerHp <= 0 && this.mode === 'playing' && !this.onlineResultSent) this.handleOnlinePlayerDown();
            }
            if (data.hp !== undefined && this.onlineRole === 'guest') {
                this.onlineRemoteHp = Math.max(0, Number(data.hp) || 0);
                if (this.onlineKind === 'pvp') {
                    if (this.onlineRemoteHp <= 0) this.triggerRemoteDown();
                    else if (this.onlineRemoteDown) this.clearRemoteDown();
                }
            }
            return;
        }
        if (data.t === 'finish' && this.onlineRole === 'guest' && !this.onlineResultSent) {
            this.onlineResultSent = true;
            const guestWin = this.onlineKind === 'pvp' ? !data.win : !!data.win;
            this.finishOnline(guestWin, data.reason || '对手结束了对局');
            return;
        }
    }
    protected makePvpSpawnPair(): { hx: number; hy: number; gx: number; gy: number } {
    // A 1v1 spawn pair is symmetric around the arena centre: both players are
    // the same distance from the middle, face each other, and can never start
    // inside a solid obstacle. Retry a few times instead of accepting a bad
    // random point on obstacle-dense maps.
        for (let attempt = 0; attempt < 24; attempt++) {
            const angle = Math.random() * Math.PI * 2;
            const radius = 500 + Math.random() * 120;
            const hx = Math.cos(angle) * radius;
            const hy = Math.sin(angle) * radius;
            const gx = -hx, gy = -hy;
            if (this.pvpSpawnClear(hx, hy) && this.pvpSpawnClear(gx, gy)) {
                return { hx, hy, gx, gy };
            }
        }
        // Centre spawns are reserved by rebuildWorld, so this fallback is always clear.
        return { hx: -80, hy: 0, gx: 80, gy: 0 };
    }
    protected pvpSpawnClear(x: number, y: number): boolean {
        const r = 30;
        if (x < PLAY.x + r || x > PLAY.x + PLAY.w - r || y < PLAY.y + r || y > PLAY.y + PLAY.h - r) return false;
        for (const o of this.obstacles) {
            if (x > o.x - o.w / 2 - r && x < o.x + o.w / 2 + r
                && y > o.y - o.h / 2 - r && y < o.y + o.h / 2 + r) return false;
        }
        return true;
    }
    protected beginOnlineRun(role: 'host' | 'guest') {
        if (this.onlineStarted) return;
        const kind = this.onlineKind;
        if (!kind) return;
        this.onlineRole = role;
        this.onlineStarted = true;
        this.onlineMatchPending = false;
        this.onlineResultSent = false;
        this.startRun(kind === 'coop', false, kind === 'coop');
        this.onlineKind = kind;
        this.onlineRole = role;
        this.onlineStarted = true;
        this.onlineModeStart = this.elapsed;
        this.controlMode = 'manual';
        this.manualFiring = false;
        this.manualFireId = -1;
        this.fireBoostTime = 0; this.fireBoostCd = 0;
        this.ghostBoostTime = 0; this.ghostBoostCd = 0;
        this.onlineGuestHp = this.maxHp;
        if (role === 'host') {
            if (!this.onlineRemoteReady) {
                this.onlineRemoteMaxHp = this.maxHp;
                this.onlineRemoteHp = this.maxHp;
            }
        } else {
            this.onlineRemoteMaxHp = this.maxHp;
            this.onlineRemoteHp = this.maxHp;
        }
        // Spawn coordinates are shared by both clients. Co-op keeps its fixed
        // left/right line-up; 1v1 rotates the pair around the arena centre so
        // every match starts from a different, still symmetric position.
        let hostSpawnX = -90, hostSpawnY = 0, guestSpawnX = 90, guestSpawnY = 0;
        if (kind === 'pvp') {
            // Fixed, identical HP pool for both sides. Character HP upgrades and
            // PvE power levels must not turn 1v1 into a one-shot duel.
            this.maxHp = PVP_MAX_HP;
            this.onlineRemoteMaxHp = PVP_MAX_HP;
            this.onlineRemoteHp = PVP_MAX_HP;
            this.onlineRemoteHpVisual = PVP_MAX_HP;
            this.onlineRemoteHitFlash = 0;
            this.onlineRemoteDown = false;
            this.onlineRemoteDownAt = 0;
            this.onlineLocalDownFx = false;
            this.onlinePvpDamage = 0;
            this.onlinePvpTaken = 0;
            this.onlineDmgQueue = 0;
            this.hurtFlash = 0;
            this.nukeAmmo = 0;
            const pair = role === 'host'
                ? this.makePvpSpawnPair()
                : (this.onlinePvpSpawn || { hx: -80, hy: 0, gx: 80, gy: 0 });
            if (role === 'host') this.onlinePvpSpawn = pair;
            hostSpawnX = pair.hx; hostSpawnY = pair.hy;
            guestSpawnX = pair.gx; guestSpawnY = pair.gy;
        } else {
            if (role === 'guest') this.clearEnemiesOnly();
        }
        this.px = role === 'host' ? hostSpawnX : guestSpawnX;
        this.py = role === 'host' ? hostSpawnY : guestSpawnY;
        this.playerHp = this.maxHp;
        this.hudHpVisual = this.playerHp;
        this.playerNode.setPosition(this.px, this.py, 0);
        this.onlineRemoteX = role === 'host' ? guestSpawnX : hostSpawnX;
        this.onlineRemoteY = role === 'host' ? guestSpawnY : hostSpawnY;
        this.aimAngle = Math.atan2(this.onlineRemoteY - this.py, this.onlineRemoteX - this.px);
        this.onlineRemoteTargetX = this.onlineRemoteX;
        this.onlineRemoteTargetY = this.onlineRemoteY;
        this.onlineRemoteVX = 0;
        this.onlineRemoteVY = 0;
        this.onlineRemoteLastPacketAt = this.uiTime;
        this.onlineReviveHoldUntil = 0;
        this.onlineGuestUi = false;
        this.onlinePaused = false; this.onlinePauseOwner = ''; this.pauseResumeMode = 'playing';
        this.onlineGuestContactCd.clear();
        this.onlineEnemyNet.clear();
        this.onlineHurtQueue = 0;
        this.remotePlayerNode.active = true;
        this.remotePlayerModelGfx.clear();
        this.drawCharacterModel(this.remotePlayerModelGfx, CHARS[0].look);
        this.remotePlayerNode.setPosition(this.onlineRemoteX, this.onlineRemoteY, 0);
        this.remotePlayerNode.setScale(1.5, 1.5, 1);
        this.onlineStatus = kind === 'coop' ? '双人合作 · 服务端权威同步' : '1v1 对战 · 服务端权威同步';
        this.refreshOnlineBoard();
        this.showBanner(kind === 'coop' ? '双人合作 · 共享战场' : '1v1 平衡对战 · 双方 ' + PVP_MAX_HP + ' HP', kind === 'coop' ? C(139, 211, 180) : C(255, 210, 94));
        if (role === 'host') {
            this.sendOnline({ t: 'start', kind, map: this.mapId, host: this.onlinePlayerId, hx: hostSpawnX, hy: hostSpawnY, gx: guestSpawnX, gy: guestSpawnY });
            this.showToast('对手已进入 · 双人战场开始', C(139, 211, 180));
        } else {
            this.sendOnline({ t: 'ready', name: this.tapName || this.save.profileName || '幸存者', char: this.charId, hp: Math.round(this.maxHp) });
            this.showToast('已加入房主战场', C(139, 211, 180));
        }
    }
    protected clearEnemiesOnly() {
        for (const e of this.enemies) { e.used = false; e.node.active = false; this.enemyFree.push(e); }
        this.enemies.length = 0;
        this.onlineEnemyNet.clear();
        this.bossActive = null;
        this.bossName = '';
    }
    protected applyOnlineSnapshot(data: any) {
        if (!this.onlineStarted) return;
        this.setOnlineRemoteTarget(Number(data.x) || 0, Number(data.y) || 0, Number(data.aim) || 0);
        this.onlineRemoteHp = Number(data.hp) || 0;
        if (data.gm !== undefined) this.onlineRemoteMaxHp = Math.max(1, Number(data.gm) || this.maxHp);
        this.onlineRemoteKills = Number(data.kills) || 0;
        // Co-op uses one shared kill counter owned by the host. Without this the
        // guest's HUD stayed at 击杀 0 even while its shots were dealing damage.
        if (this.onlineKind === 'coop') this.kills = this.onlineRemoteKills;
        this.onlineSnapshotClock = Number(data.el) || this.elapsed;
        if (this.onlineKind === 'pvp') {
            if (this.onlineRemoteHp <= 0 && this.onlineRemoteMaxHp > 1) this.triggerRemoteDown();
            else if (this.onlineRemoteHp > 0 && this.onlineRemoteDown) this.clearRemoteDown();
            if (this.mode !== 'revive' && this.uiTime >= this.onlineReviveHoldUntil) {
                this.applyLocalPvpHp(Number(data.ghp), 0);
            }
            if (this.playerHp <= 0 && !this.onlineResultSent && this.mode === 'playing') this.handleOnlinePlayerDown();
        }
        if (typeof data.e === 'string' || Array.isArray(data.e)) this.syncOnlineEnemies(data.e);
        if (typeof data.eb === 'string' || Array.isArray(data.eb)) this.syncOnlineEnemyBullets(data.eb);
        if (typeof data.pb === 'string' || Array.isArray(data.pb)) this.syncOnlinePlayerBullets(data.pb);
        if (typeof data.p === 'string' || Array.isArray(data.p)) this.syncOnlinePickups(data.p);
        if (data.end && !this.onlineResultSent) {
            this.onlineResultSent = true;
            this.finishOnline(!!data.win, data.reason || '对局结束');
        }
    }
    protected onlineRows(raw: any): any[] {
        if (typeof raw === 'string') return raw ? raw.split(';').map(row => row.split(',')) : [];
        return Array.isArray(raw) ? raw : [];
    }
    protected syncOnlineEnemyBullets(raw: any) {
        if (!this.onlineStarted || this.onlineRole !== 'guest' || this.onlineKind !== 'coop') return;
        // The host owns the enemy AI, so its projectiles never existed on the
        // guest. Mirror the live rounds every snapshot; hit IDs suppress a
        // second hit if the host's projectile is still alive on the next tick.
        // CSV rows are the compact wire format; object rows remain accepted so
        // already-running injected tests keep working.
        this.enemyBullets.length = 0;
        for (const item of this.onlineRows(raw)) {
            const packed = Array.isArray(item);
            const id = Number(packed ? item[0] : item.i) || 0;
            if (id && this.onlineBulletHitIds.has(id)) continue;
            const x = Number(packed ? item[1] : item.x);
            const y = Number(packed ? item[2] : item.y);
            const vx = Number(packed ? item[3] : item.vx);
            const vy = Number(packed ? item[4] : item.vy);
            const life = packed ? Number(item[5]) / 10 : Number(item.l);
            if (!isFinite(x) || !isFinite(y) || !isFinite(vx) || !isFinite(vy) || life <= 0) continue;
            this.enemyBullets.push({
                id: id || undefined, x, y, px: x, py: y, vx, vy, life,
                damage: Math.max(1, Number(packed ? item[6] : item.d) || 1),
                radius: Math.max(3, Number(packed ? item[7] : item.r) || 5),
                boss: !!(packed ? Number(item[8]) : item.b),
            });
        }
    }
    protected syncOnlinePickups(raw: any) {
        const list = this.onlineRows(raw);
        const ids: number[] = [];
        for (const item of list) {
            const id = Number(Array.isArray(item) ? item[0] : item.i);
            if (id) ids.push(id);
        }
        for (let i = this.pickups.length - 1; i >= 0; i--) {
            const p = this.pickups[i];
            if (p.kind === 'buff' && ids.indexOf(p.id) < 0) this.pickups.splice(i, 1);
        }
        for (const item of list) {
            const packed = Array.isArray(item);
            const id = Number(packed ? item[0] : item.i);
            const x = Number(packed ? item[1] : item.x);
            const y = Number(packed ? item[2] : item.y);
            const buff = String(packed ? item[3] : (item.b || 'power'));
            const life = Math.max(0.1, Number(packed ? item[4] : item.l) || 20);
            if (!id || !isFinite(x) || !isFinite(y)) continue;
            let p = this.pickups.find(o => o.kind === 'buff' && o.id === id);
            if (!p) {
                this.pickups.push({ id, x, y, kind: 'buff', buff, seed: id * 0.73, life });
            } else {
                p.x = x; p.y = y; p.buff = buff; p.life = life;
            }
        }
    }
    protected syncOnlineEnemies(raw: any) {
        const list = this.onlineRows(raw);
        const ids: number[] = [];
        for (const item of list) {
            const id = Number(Array.isArray(item) ? item[0] : item.i);
            if (id) ids.push(id);
        }
        for (let i = this.enemies.length - 1; i >= 0; i--) {
            const e = this.enemies[i];
            if (!e.used || ids.indexOf(e.id) < 0) {
                e.used = false;
                e.node.active = false;
                this.enemyFree.push(e);
                this.enemies.splice(i, 1);
                this.onlineEnemyNet.delete(e.id);
                this.onlineGuestContactCd.delete(e.id);
            }
        }
        for (const id of this.onlineEnemyNet.keys()) if (ids.indexOf(id) < 0) this.onlineEnemyNet.delete(id);
        for (const item of list) {
            const packed = Array.isArray(item);
            const id = Number(packed ? item[0] : item.i);
            const kind = packed
                ? (ONLINE_ENEMY_KINDS[Number(item[1])] || 'dust_walker')
                : String(item.k || 'dust_walker');
            const sx = Number(packed ? item[2] : item.x) || 0;
            const sy = Number(packed ? item[3] : item.y) || 0;
            let e = this.enemies.find(x => x.id === id && x.used);
            if (!e) {
                if (this.enemies.length >= 24) continue;
                this.spawnEnemy(kind, { x: sx, y: sy });
                e = this.enemies[this.enemies.length - 1];
                if (!e) continue;
                e.id = id;
                e.node.active = true;
                this.onlineEnemyNet.set(id, { tx: sx, ty: sy, vx: 0, vy: 0, at: this.uiTime });
            } else {
                const net = this.onlineEnemyNet.get(id);
                const now = this.uiTime;
                if (net) {
                    const dt = now - net.at;
                    if (dt > 0.02 && dt < 0.45) {
                        net.vx = clamp((sx - net.tx) / dt, -300, 300);
                        net.vy = clamp((sy - net.ty) / dt, -300, 300);
                    } else {
                        net.vx = 0;
                        net.vy = 0;
                    }
                    net.tx = sx;
                    net.ty = sy;
                    net.at = now;
                } else {
                    this.onlineEnemyNet.set(id, { tx: sx, ty: sy, vx: 0, vy: 0, at: now });
                }
            }
            e.used = true;
            e.kind = kind;
            e.hp = Number(packed ? item[4] : item.h) || 1;
            e.maxHp = Number(packed ? item[5] : item.m) || e.hp;
            e.radius = Number(packed ? item[6] : item.r) || e.radius;
            e.boss = Number(packed ? item[7] : item.b) || 0;
            e.elite = false;
            e.node.active = true;
        }
    }
    protected refreshRemotePlayer() {
        if (!this.onlineStarted || !this.remotePlayerNode) return;
        this.remotePlayerNode.active = true;
        this.remotePlayerNode.setPosition(this.onlineRemoteX, this.onlineRemoteY, 0);
        const flip = Math.cos(this.onlineRemoteAtk) >= -0.05 ? 1 : -1;
        this.remotePlayerNode.setScale(1.5 * flip, 1.5, 1);
        if (this.remotePlayerOpacity) this.remotePlayerOpacity.opacity = this.onlineRemoteDown ? 75 : 235;
    }
    protected setOnlineRemoteTarget(x: number, y: number, aim: number) {
        const now = this.uiTime;
        const dt = now - this.onlineRemoteLastPacketAt;
        if (this.onlineRemoteLastPacketAt > 0 && dt > 0.02 && dt < 0.45) {
            const ivx = clamp((x - this.onlineRemoteTargetX) / dt, -260, 260);
            const ivy = clamp((y - this.onlineRemoteTargetY) / dt, -260, 260);
            this.onlineRemoteVX = this.onlineRemoteVX * 0.55 + ivx * 0.45;
            this.onlineRemoteVY = this.onlineRemoteVY * 0.55 + ivy * 0.45;
        } else if (this.onlineRemoteLastPacketAt <= 0) {
            this.onlineRemoteVX = 0;
            this.onlineRemoteVY = 0;
        }
        this.onlineRemoteTargetX = clamp(Number(x) || 0, PLAY.x, PLAY.x + PLAY.w);
        this.onlineRemoteTargetY = clamp(Number(y) || 0, PLAY.y, PLAY.y + PLAY.h);
        this.onlineRemoteAtk = Number(aim) || 0;
        this.onlineRemoteLastPacketAt = now;
    }
    protected onlineRemoteHitPoint() {
        const age = clamp(this.uiTime - this.onlineRemoteLastPacketAt, 0, 0.35);
        return {
            x: clamp(this.onlineRemoteTargetX + this.onlineRemoteVX * age, PLAY.x, PLAY.x + PLAY.w),
            y: clamp(this.onlineRemoteTargetY + this.onlineRemoteVY * age, PLAY.y, PLAY.y + PLAY.h),
        };
    }
    protected updateOnlineInterpolation(dt: number) {
        if (!this.onlineStarted) return;
        const age = clamp(this.uiTime - this.onlineRemoteLastPacketAt, 0, 0.35);
        const px = this.onlineRemoteTargetX + this.onlineRemoteVX * age;
        const py = this.onlineRemoteTargetY + this.onlineRemoteVY * age;
        const k = 1 - Math.exp(-dt * 14);
        this.onlineRemoteX += (px - this.onlineRemoteX) * k;
        this.onlineRemoteY += (py - this.onlineRemoteY) * k;
        if (Math.abs(px - this.onlineRemoteX) < 0.08) this.onlineRemoteX = px;
        if (Math.abs(py - this.onlineRemoteY) < 0.08) this.onlineRemoteY = py;
        this.onlineRemoteHitFlash = Math.max(0, this.onlineRemoteHitFlash - dt);
        if (this.onlineKind === 'pvp') {
            const hpK = 1 - Math.exp(-dt * 12);
            this.onlineRemoteHpVisual += (this.onlineRemoteHp - this.onlineRemoteHpVisual) * hpK;
            if (Math.abs(this.onlineRemoteHp - this.onlineRemoteHpVisual) < 0.15) {
                this.onlineRemoteHpVisual = this.onlineRemoteHp;
            }
        }

        if (this.onlineRole !== 'guest') return;
        const ef = 1 - Math.exp(-dt * 16);
        for (const e of this.enemies) {
            if (!e.used) continue;
            const net = this.onlineEnemyNet.get(e.id);
            if (!net) continue;
            const eAge = clamp(this.uiTime - net.at, 0, 0.35);
            const ex = net.tx + net.vx * eAge;
            const ey = net.ty + net.vy * eAge;
            e.x += (ex - e.x) * ef;
            e.y += (ey - e.y) * ef;
        }
    }
    protected updateGuestAuthority(dt: number) {
        if (!this.onlineStarted || this.onlineRole !== 'host' || this.onlineKind !== 'pvp') return;
        for (const [id, cd] of this.onlineGuestContactCd) {
            if (cd <= dt) this.onlineGuestContactCd.delete(id);
            else this.onlineGuestContactCd.set(id, cd - dt);
        }
        if (this.onlineRemoteHp <= 0) return;
        const p = this.onlineRemoteHitPoint();
        for (const e of this.enemies) {
            if (!e.used || e.hp <= 0) continue;
            if (this.onlineGuestContactCd.has(e.id)) continue;
            if (dist(e.x, e.y, p.x, p.y) >= e.radius + 17) continue;
            if (this.segmentObstacle(e.x, e.y, p.x, p.y)) continue;
            const dmg = (e.boss > 0 ? 24 : 8) * this.mapDmgMult;
            this.onlineRemoteHp = Math.max(0, this.onlineRemoteHp - dmg);
            this.onlineGuestContactCd.set(e.id, 0.9);
            this.sendOnline({ t: 'hp', hp: Math.round(this.playerHp), ghp: Math.round(this.onlineRemoteHp) });
            if (this.onlineRemoteHp <= 0) { this.triggerRemoteDown(); break; }
        }
        if (this.onlineRemoteHp <= 0) return;
        // Ranged enemies aim at the guest too. Their projectiles stay host-side,
        // but a real hit must still cost the guest HP.
        for (const eb of this.enemyBullets) {
            if (dist(eb.x, eb.y, p.x, p.y) >= 16 + eb.radius) continue;
            this.onlineRemoteHp = Math.max(0, this.onlineRemoteHp - eb.damage);
            eb.life = 0;
            this.sendOnline({ t: 'hp', hp: Math.round(this.playerHp), ghp: Math.round(this.onlineRemoteHp) });
            if (this.onlineRemoteHp <= 0) { this.triggerRemoteDown(); break; }
        }
    }
    protected finishOnline(victory: boolean, reason = '') {
        if (this.onlineResultSent && this.mode !== 'playing') return;
        this.onlineResultSent = true;
        this.onlinePaused = false;
        this.onlineRemoteBullets.length = 0;
        this.onlinePauseOwner = '';
        this.pauseResumeMode = 'playing';
        let modeScore = 0;
        if (this.onlineKind === 'coop') {
            modeScore = Math.max(0, Math.floor(this.elapsed));
            this.save.onlineCoopBest = Math.max(this.save.onlineCoopBest || 0, this.elapsed);
        } else if (this.onlineKind === 'pvp') {
            modeScore = Math.max(0, Math.floor(this.onlinePvpDamage * 10 + (victory ? 30 : 0) - this.onlinePvpTaken * 2));
            this.save.onlinePvpBest = Math.max(this.save.onlinePvpBest || 0, modeScore);
        }
        this.save.onlineRuns = (this.save.onlineRuns || 0) + 1;
        this.writeSave();
        if (this.onlineRole === 'host') {
            this.sendOnline({ t: 'finish', win: victory, reason });
        } else if (!victory) {
            this.sendOnline({ t: 'dead' });
        }
        this.finishRun(victory);
        this.text('rTitle', this.onlineKind === 'pvp' ? (victory ? '对 战 胜 利' : '对 战 失 利') : (victory ? '合 作 完 成' : '合 作 终 止'));
        const label = this.onlineKind === 'pvp' ? '1v1 对战' : '双人合作';
        this.text('rSub', label + ' · ' + (reason || (victory ? '成功守住战场' : '战场失守')));
        this.text('rRestart', '返 回 联 机 大 厅');
        this.text('rMenu', '返 回 基 地');
        const kind = this.onlineKind;
        const mapId = this.mapId;
        this.submitModeScore(kind, mapId, modeScore, (msg) => {
            this.lbSubmitText = msg;
            if (this.mode === 'result') this.text('rSub', label + ' · ' + msg);
        });
    }
    protected checkGuestContact(dt: number) {
        if (this.onlineResultSent) return;
        if (this.onlineKind === 'pvp') {
            // 1v1 contact damage is calculated by the host. The guest only
            // animates the snapshot enemies so local HP never fights the server.
            for (const e of this.enemies) {
                if (!e.used) continue;
                e.flash = Math.max(0, e.flash - dt);
                e.spawnAnim = Math.min(1, e.spawnAnim + dt * 3.5);
            }
            return;
        }
        for (const e of this.enemies) {
            if (!e.used) continue;
            e.attack = Math.max(0, e.attack - dt);
            if (dist(e.x, e.y, this.px, this.py) < e.radius + 17) {
                if (e.attack <= 0) {
                    if (this.invuln <= 0) {
                        const before = this.playerHp;
                        this.playerHp = Math.max(0, this.playerHp - (e.boss > 0 ? 24 : 8) * this.mapDmgMult);
                        this.onlineHurtQueue += Math.max(0, before - this.playerHp);
                        this.invuln = 0.45;
                        this.hurtFlash = 1;
                        this.shake = Math.max(this.shake, 0.12);
                        this.playSfx('hurt', 0.7);
                    }
                    e.attack = 0.9;
                }
            }
            e.flash = Math.max(0, e.flash - dt);
            e.spawnAnim = Math.min(1, e.spawnAnim + dt * 3.5);
        }
        if (this.playerHp <= 0) this.handleOnlinePlayerDown();
    }
    protected pvpDamageFor(b: Bullet) {
        const w = WEAPONS.find(x => x.kind === b.kind);
        const base = w ? w.damage : Math.max(10, b.damage);
        // PvP ignores PvE upgrade multipliers on purpose. The base weapon value
        // is normalized, then hard-capped so no single bullet can delete a full
        // 180 HP health bar.
        const scale = (b.kind === 'shotgun' || b.kind === 'rocket' || b.kind === 'grenade')
            ? 0.42
            : (b.kind === 'sniper' || b.kind === 'rail' ? 0.45 : PVP_DAMAGE_SCALE);
        const crit = b.crit ? 1.5 : 1;
        const overload = this.buffOn('power') ? 1.5 : 1;
        return Math.max(1, Math.min(PVP_HIT_CAP, Math.round(base * scale * crit * overload)));
    }
    protected tryPvpBulletHit(b: Bullet): boolean {
        if (!this.onlineStarted || this.onlineKind !== 'pvp') return false;
        if (this.onlineRemoteDown || this.onlineRemoteHp <= 0) return false;
        // Use the rendered remote position, not the dead-reckoned target. At low
        // frame rates the target can be several character-widths ahead of what the
        // player sees, which made bullets look like they passed through the body.
        const hit = { x: this.onlineRemoteX, y: this.onlineRemoteY };
        // Segment test closes the gap between 60 FPS and 20 FPS: a 1200-speed
        // sniper bullet can move 60 units in one low-end frame, straight over the
        // old 24-unit point check.
        if (segDist(hit.x, hit.y, b.px, b.py, b.x, b.y) > 26) return false;
        const dmg = this.pvpDamageFor(b);
        if (this.onlineRole === 'host') {
            // The host owns guest HP. Never finish here: let the guest see 0 HP
            // and decide whether to use its one ad revive.
            this.onlineRemoteHp = Math.max(0, this.onlineRemoteHp - dmg);
            this.onlinePvpDamage += dmg;
            this.onlineRemoteHitFlash = 0.45;
            this.pvpAttackFeedback(b.x, b.y, dmg, b.kind, b.crit);
            this.sendOnline({
                t: 'pvp_hit', who: 'guest', d: dmg,
                hp: Math.round(this.onlineRemoteHp), down: this.onlineRemoteHp <= 0,
            });
            this.sendOnline({ t: 'hp', hp: Math.round(this.playerHp), ghp: Math.round(this.onlineRemoteHp) });
            if (this.onlineRemoteHp <= 0) this.triggerRemoteDown();
        } else {
            this.onlineDmgQueue += dmg;
            this.onlinePvpDamage += dmg;
            // Optimistic local feedback; the host remains the source of truth and
            // its hp/pvp_hit messages correct this value if latency disagrees.
            this.onlineRemoteHp = Math.max(0, this.onlineRemoteHp - dmg);
            this.onlineRemoteHitFlash = 0.45;
            this.pvpAttackFeedback(b.x, b.y, dmg, b.kind, b.crit);
            if (this.onlineRemoteHp <= 0) this.triggerRemoteDown();
        }
        return true;
    }
    protected pvpAttackFeedback(x: number, y: number, dmg: number, kind: string, crit: boolean) {
        const hs = this.hitStyle(kind, crit);
        this.impact(x, y, hs.color, Math.min(18, hs.particles), crit ? 1.45 : 1.1);
        this.pulses.push({
            x, y, life: crit ? 0.42 : 0.32, maxLife: crit ? 0.42 : 0.32,
            crit, angle: this.aimAngle, color: hs.color,
        });
        this.floaters.push({
            x: x + (Math.random() * 8 - 4), y: y + 30,
            text: '-' + dmg, life: 0.9, maxLife: 0.9,
            color: crit ? C(255, 196, 56, 255) : C(255, 226, 166, 255),
            size: crit ? 25 : 21, punch: 1.55,
        });
        this.playSfx(crit ? 'crit' : 'hit', crit ? 1 : 0.9);
        this.haptic(Math.min(45, hs.hapticMs));
        this.shake = Math.max(this.shake, hs.shake * 0.75);
        this.screenFlash = Math.max(this.screenFlash, crit ? 0.12 : 0.06);
        this.screenFlashColor = hs.color;
    }
    protected applyLocalPvpHp(nextHp: number, fallbackDamage = 0): number {
        const before = this.playerHp;
        const fallback = Math.max(0, Number(fallbackDamage) || 0);
        const raw = Number.isFinite(nextHp) ? nextHp : before - fallback;
        const target = clamp(raw, 0, this.maxHp);
        // A late damage packet must never heal the local player.
        const after = Math.min(before, target);
        this.playerHp = after;
        const lost = Math.max(0, Math.round(before - after));
        if (lost > 0) {
            this.hudHpVisual = Math.min(this.hudHpVisual, after);
            this.pvpHurtFeedback(lost);
        }
        return lost;
    }
    protected pvpHurtFeedback(dmg: number, blocked = false) {
        this.hurtFlash = 1;
        this.shake = Math.max(this.shake, blocked ? 0.12 : 0.34);
        this.screenFlash = Math.max(this.screenFlash, blocked ? 0.05 : 0.18);
        this.screenFlashColor = blocked ? C(154, 220, 255) : C(255, 96, 72);
        this.floaters.push({
            x: this.px + (Math.random() * 10 - 5), y: this.py + 46,
            text: blocked ? '免 疫' : '-' + dmg, life: 0.9, maxLife: 0.9,
            color: blocked ? C(154, 220, 255, 255) : C(255, 118, 92, 255),
            size: blocked ? 18 : 24, punch: 1.5,
        });
        if (!blocked) {
            this.impact(this.px, this.py, C(255, 96, 72), 7, 0.8);
            this.spawnRing(this.px, this.py, C(255, 96, 72, 190), 42);
            this.playSfx('hurt', 0.9);
            this.haptic(38);
        }
    }
    protected triggerRemoteDown() {
        if (!this.onlineStarted || this.onlineKind !== 'pvp' || this.onlineRemoteDown) return;
        this.onlineRemoteDown = true;
        this.onlineRemoteDownAt = this.uiTime;
        this.onlineRemoteHp = 0;
        this.onlineRemoteHpVisual = 0;
        this.onlineRemoteHitFlash = 0.7;
        const x = this.onlineRemoteX, y = this.onlineRemoteY;
        this.spawnRing(x, y, C(255, 196, 96, 225), 120);
        this.spawnRing(x, y, C(255, 242, 190, 180), 62);
        this.blasts.push({ x, y, radius: 128, life: 0.54, maxLife: 0.54, color: C(255, 154, 72), core: C(255, 244, 196) });
        this.blasts.push({ x, y, radius: 70, life: 0.38, maxLife: 0.38, color: C(255, 222, 136), core: C(255, 255, 238) });
        this.shockwaves.push({ x, y, maxR: 158, life: 0.62, maxLife: 0.62, color: C(255, 178, 94), width: 3 });
        this.pulses.push({ x, y, life: 0.5, maxLife: 0.5, crit: true, angle: 0, color: C(255, 210, 92) });
        this.floaters.push({
            x, y: y + 54, text: '击 倒', life: 1.25, maxLife: 1.25,
            color: C(255, 218, 106, 255), size: 34, punch: 1.8,
        });
        this.playSfx('kill', 1.1);
        this.haptic(120);
        this.shake = Math.max(this.shake, 0.62);
        this.hitStop = Math.max(this.hitStop, 0.12);
        this.screenFlash = Math.max(this.screenFlash, 0.28);
        this.screenFlashColor = C(255, 164, 84);
        this.showBanner('击倒对手 · 等待复活', C(255, 210, 94));
        this.showToast('对手已倒地 · 等待其复活或放弃', C(255, 210, 94));
    }
    protected localDownEffect() {
        if (this.onlineLocalDownFx) return;
        this.onlineLocalDownFx = true;
        const x = this.px, y = this.py;
        this.spawnRing(x, y, C(255, 130, 96, 225), 100);
        this.blasts.push({ x, y, radius: 96, life: 0.48, maxLife: 0.48, color: C(255, 116, 76), core: C(255, 234, 190) });
        this.shockwaves.push({ x, y, maxR: 132, life: 0.55, maxLife: 0.55, color: C(255, 136, 92), width: 3 });
        this.floaters.push({
            x, y: y + 48, text: '倒 下', life: 1.1, maxLife: 1.1,
            color: C(255, 132, 104, 255), size: 32, punch: 1.7,
        });
        this.playSfx('kill', 0.95);
        this.haptic(100);
        this.shake = Math.max(this.shake, 0.55);
        this.hitStop = Math.max(this.hitStop, 0.10);
        this.screenFlash = Math.max(this.screenFlash, 0.24);
        this.screenFlashColor = C(255, 98, 72);
        this.showBanner('你被击倒 · 等待复活', C(255, 146, 112));
    }
    protected clearRemoteDown() {
        if (!this.onlineRemoteDown) return;
        this.onlineRemoteDown = false;
        this.onlineRemoteDownAt = 0;
        this.onlineRemoteHitFlash = 0;
        this.showToast('对手已重新投入战斗', C(139, 211, 180));
        this.playSfx('heal', 0.75);
    }
    protected onlineCsv(rows: any[][]): string {
        return rows.map(r => r.join(',')).join(';');
    }
    protected playerBulletRows(nearX: number, nearY: number, limit = 12): any[][] {
        return this.bullets
            .filter(b => b.life > 0 && b.id)
            .sort((a, b) => {
                const ad = (a.x - nearX) * (a.x - nearX) + (a.y - nearY) * (a.y - nearY);
                const bd = (b.x - nearX) * (b.x - nearX) + (b.y - nearY) * (b.y - nearY);
                return ad - bd;
            })
            .slice(0, limit)
            .map(b => [
                b.id || 0, Math.round(b.x), Math.round(b.y), Math.round(b.vx), Math.round(b.vy),
                Math.round(b.life * 10), b.kind, b.crit ? 1 : 0,
            ]);
    }
    protected syncOnlinePlayerBullets(raw: any) {
        const rows = this.onlineRows(raw);
        for (const item of rows) {
            const packed = Array.isArray(item);
            const id = Number(packed ? item[0] : item.i) || 0;
            if (!id) continue;
            const x = Number(packed ? item[1] : item.x);
            const y = Number(packed ? item[2] : item.y);
            const vx = Number(packed ? item[3] : item.vx);
            const vy = Number(packed ? item[4] : item.vy);
            const life = packed ? Number(item[5]) / 10 : Number(item.l);
            const kind = String(packed ? item[6] : (item.k || 'rifle'));
            const crit = !!(packed ? Number(item[7]) : item.c);
            if (!isFinite(x) || !isFinite(y) || !isFinite(vx) || !isFinite(vy) || !isFinite(life) || life <= 0) continue;
            let b = this.onlineRemoteBullets.find(o => o.id === id);
            if (!b) {
                b = {
                    id, x, y, px: x, py: y, vx, vy, life,
                    damage: 0, crit, explosive: false, pierce: 0, kind, hit: [],
                };
                this.onlineRemoteBullets.push(b);
            } else {
                b.px = b.x; b.py = b.y;
                b.x = x; b.y = y; b.vx = vx; b.vy = vy; b.life = life;
                b.kind = kind; b.crit = crit;
            }
            b.netStamp = this.uiTime;
        }
    }
    protected buildOnlineSnapshot() {
        const enemies = this.enemies.filter(e => e.used).slice(0, 24);
        const enemyRows: any[][] = enemies.map(e => {
            const kindCode = ONLINE_ENEMY_KIND_INDEX[e.kind];
            return [
                e.id, kindCode === undefined ? 0 : kindCode, Math.round(e.x), Math.round(e.y),
                Math.round(e.hp), Math.round(e.maxHp), Math.round(e.radius), e.boss ? 1 : 0,
            ];
        });
        // Boss rounds first, then the rounds nearest the guest. If the budget
        // still has to trim, the attacks the guest can actually see survive.
        const gx = this.onlineRemoteTargetX;
        const gy = this.onlineRemoteTargetY;
        const bulletRows: any[][] = this.enemyBullets
            .filter(b => b.life > 0)
            .sort((a, b) => {
                const boss = (b.boss ? 1 : 0) - (a.boss ? 1 : 0);
                if (boss) return boss;
                const ad = (a.x - gx) * (a.x - gx) + (a.y - gy) * (a.y - gy);
                const bd = (b.x - gx) * (b.x - gx) + (b.y - gy) * (b.y - gy);
                return ad - bd;
            })
            .slice(0, 32)
            .map(b => [
                b.id || 0, Math.round(b.x), Math.round(b.y), Math.round(b.vx), Math.round(b.vy),
                Math.round(b.life * 10), Math.round(b.damage), Math.round(b.radius), b.boss ? 1 : 0,
            ]);
        const pickupRows: any[][] = this.pickups
            .filter(x => x.kind === 'buff')
            .slice(0, 10)
            .map(x => [x.id, Math.round(x.x), Math.round(x.y), String(x.buff || 'power'), Math.round(x.life)]);
        const playerRows: any[][] = this.onlineKind === 'pvp'
            ? this.playerBulletRows(gx, gy, 12)
            : [];
        const snap: any = {
            t: 'snap', x: Math.round(this.px), y: Math.round(this.py), aim: Math.round(this.aimAngle * 100) / 100,
            hp: Math.round(this.playerHp), ghp: Math.round(this.onlineRemoteHp), gm: Math.round(this.maxHp),
            kills: this.kills, el: Math.round(this.elapsed * 10) / 10,
            e: this.onlineCsv(enemyRows), eb: this.onlineCsv(bulletRows), p: this.onlineCsv(pickupRows), end: false,
        };
        // Keep the co-op packet byte-for-byte unchanged: only PvP carries player bullets.
        if (this.onlineKind === 'pvp') snap.pb = this.onlineCsv(playerRows);
        const encodedSize = () => JSON.stringify(snap).length;
        // Drop buffs first, then the farthest non-boss rounds, then the
        // farthest enemies. The snapshot must never exceed TapTap's 2 KB cap.
        while (encodedSize() > ONLINE_SNAPSHOT_BUDGET && pickupRows.length) {
            pickupRows.pop();
            snap.p = this.onlineCsv(pickupRows);
        }
        while (encodedSize() > ONLINE_SNAPSHOT_BUDGET && playerRows.length > 4) {
            playerRows.pop();
            snap.pb = this.onlineCsv(playerRows);
        }
        while (encodedSize() > ONLINE_SNAPSHOT_BUDGET && bulletRows.length > 8) {
            bulletRows.pop();
            snap.eb = this.onlineCsv(bulletRows);
        }
        while (encodedSize() > ONLINE_SNAPSHOT_BUDGET && enemyRows.length > 8) {
            enemyRows.pop();
            snap.e = this.onlineCsv(enemyRows);
        }
        return snap;
    }
    protected updateOnlineComms(dt: number) {
        if (!this.onlineStarted) return;
        this.onlineSendTimer += dt;
        this.onlineSnapshotTimer += dt;
        if (!this.onlineConnected) return;
        if (this.onlineSendTimer >= 0.2) {
            this.onlineSendTimer = 0;
            const hits = this.onlineHitQueue.length ? this.onlineHitQueue.splice(0, 10) : null;
            const input: any = {
                t: 'input',
                x: Math.round(this.px),
                y: Math.round(this.py),
                aim: Math.round(this.aimAngle * 100) / 100,
                ui: this.mode === 'upgrade' || this.mode === 'paused' || this.mode === 'revive',
            };
            // Ride the already-working 5 Hz input stream instead of spending a
            // second custom message per tick. Some room channels throttle or
            // drop the extra packets, which left guest damage on the floor.
            if (hits) input.h = hits;
            // Guest bullets go to the host here; host bullets come back in 'snap'.
            if (this.onlineRole === 'guest' && this.onlineKind === 'pvp') {
                const pb = this.playerBulletRows(this.onlineRemoteX, this.onlineRemoteY, 8);
                if (pb.length) input.pb = this.onlineCsv(pb);
            }
            this.sendOnline(input);
            if (this.onlineDmgQueue > 0) {
                this.sendOnline({ t: 'dmg', target: 'host', d: Math.round(this.onlineDmgQueue) });
                this.onlineDmgQueue = 0;
            }
            if (this.onlineHurtQueue > 0) {
                this.sendOnline({ t: 'hurt', d: Math.round(this.onlineHurtQueue) });
                this.onlineHurtQueue = 0;
            }
            if (this.onlineKind === 'pvp' && this.playerHp <= 0 && this.mode === 'playing') this.handleOnlinePlayerDown();
        }
        if (this.onlineRole === 'host' && this.onlineSnapshotTimer >= 0.2) {
            this.onlineSnapshotTimer = 0;
            const snapshot = this.buildOnlineSnapshot();
            this.onlineLastSnapshotBytes = JSON.stringify(snapshot).length;
            this.sendOnline(snapshot);
            if (this.onlineKind === 'coop') {
                if (this.onlineRemoteHp <= 0) this.finishOnline(false, '队友倒下');
            }
        }
    }

    protected abstract buffOn(...args: any[]): any;
    protected abstract closeOnline(...args: any[]): any;
    protected abstract drawCharacterModel(...args: any[]): any;
    protected abstract endlessBoard(...args: any[]): any;
    protected abstract ensureTapLogin(...args: any[]): any;
    protected abstract finishRun(...args: any[]): any;
    protected abstract handleOnlinePlayerDown(...args: any[]): any;
    protected abstract haptic(...args: any[]): any;
    protected abstract hitEnemy(...args: any[]): any;
    protected abstract hitStyle(...args: any[]): any;
    protected abstract impact(...args: any[]): any;
    protected abstract inRect(...args: any[]): any;
    protected abstract mapDef(...args: any[]): any;
    protected abstract openPauseOverlay(...args: any[]): any;
    protected abstract playSfx(...args: any[]): any;
    protected abstract resumeFromPause(...args: any[]): any;
    protected abstract segmentObstacle(...args: any[]): any;
    protected abstract setMode(...args: any[]): any;
    protected abstract showBanner(...args: any[]): any;
    protected abstract showToast(...args: any[]): any;
    protected abstract spawnEnemy(...args: any[]): any;
    protected abstract spawnRing(...args: any[]): any;
    protected abstract startRun(...args: any[]): any;
    protected abstract tapApi(...args: any[]): any;
    protected abstract writeSave(...args: any[]): any;
}


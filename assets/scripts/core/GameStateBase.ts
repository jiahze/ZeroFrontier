import {
    _decorator, AudioClip, AudioSource, Camera, Color, Component, EventKeyboard, EventTouch,
    Graphics, ImageAsset, Input, input, JsonAsset, KeyCode, Label, Layers, Node, profiler, Rect,
    ResolutionPolicy, resources, Size, Sprite, SpriteFrame, sys, Texture2D, UITransform, UIOpacity, Vec2, Vec3, view,
} from 'cc';
import { C, COL_GOLD, COL_RED } from '../config/Palette';
import type { Mode, SaveData, ArmoryTab, ArmoryItem, Obstacle, OnlineScoreRow, Enemy, Bullet, EBullet, Orb, Pickup, Particle, Floater, HitPulse, Decal, Tracer, Shell, Ghost, Blast, Prop, Dust, Sp } from './GameTypes';

const { ccclass } = _decorator;

/**
 * State-only base for the ZeroFrontier component chain.
 * Holds serializable runtime fields and cold-start diagnostics; no gameplay
 * update logic and no drawing. Feature layers inherit from this class.
 */
@ccclass('ZFGameStateBase')
export class GameStateBase extends Component {
    protected mode: Mode = 'loading';
    protected ready = false;
    protected uiTime = 0;
    protected menuTime = 0;
    protected bootT0 = (globalThis as any).__ZF_STARTUP && typeof (globalThis as any).__ZF_STARTUP.t0 === 'number'
        ? (globalThis as any).__ZF_STARTUP.t0
        : ((globalThis as any).performance && (globalThis as any).performance.now
            ? (globalThis as any).performance.now() : Date.now());
    protected bootMarks: { name: string; ms: number; mem?: number }[] = [];
    protected bootFrameMarked = false;
    protected bootEnvLogged = false;

    protected bootMemMb(): number | null {
        const perf = (globalThis as any).performance;
        const mem = perf && (perf as any).memory;
        if (mem && typeof mem.usedJSHeapSize === 'number') {
            return Math.round((mem.usedJSHeapSize / 1048576) * 10) / 10;
        }
        return null;
    }

    protected bootMark(name: string) {
        const perf = (globalThis as any).performance;
        const now = perf && perf.now ? perf.now() : Date.now();
        const ms = now - this.bootT0;
        const mem = this.bootMemMb();
        const mark: { name: string; ms: number; mem?: number } = { name, ms };
        if (mem != null) mark.mem = mem;
        this.bootMarks.push(mark);
        const entry = (globalThis as any).__ZF_STARTUP;
        if (entry && typeof entry.t0 === 'number') {
            entry.marks = entry.marks || {};
            entry.marks[name] = now - entry.t0;
            if (mem != null) entry.memory = mem;
        }
        (globalThis as any).__zfBoot = { start: this.bootT0, marks: this.bootMarks };
        console.info('[ZF_BOOT] ' + name + ' @' + ms.toFixed(1) + 'ms' + (mem != null ? ' mem=' + mem + 'MB' : ''));
        if (!this.bootEnvLogged) {
            this.bootEnvLogged = true;
            try {
                const api = (globalThis as any).tap;
                const info = api && api.getSystemInfoSync ? api.getSystemInfoSync() : null;
                const win = api && api.getWindowInfo ? api.getWindowInfo() : null;
                console.info('[ZF_ENV] ' + JSON.stringify({
                    model: info && info.model, system: info && info.system,
                    screen: info && (String(info.screenWidth) + 'x' + String(info.screenHeight)),
                    pixelRatio: win && win.pixelRatio,
                    mem: mem,
                }));
            } catch (e) { /* ignore */ }
        }
    }

    protected startupMs(name: string): number | null {
        const entry = (globalThis as any).__ZF_STARTUP;
        if (entry && entry.marks && typeof entry.marks[name] === 'number') return entry.marks[name];
        const mark = this.bootMarks.find((m) => m.name === name);
        return mark ? mark.ms : null;
    }

    protected fmtBootMs(ms: number): string {
        return ms >= 1000 ? (ms / 1000).toFixed(2) + 's' : Math.round(ms) + 'ms';
    }

    // Shown in Settings so a real device can report the cold-start split
    // without a console: engine import, application init, menu build, total.
    protected startupSummary(): string {
        const entry = (globalThis as any).__ZF_STARTUP;
        const marks = entry && entry.marks ? entry.marks : null;
        if (marks && typeof marks['menu_ready'] === 'number') {
            const menu = marks['menu_ready'];
            const cc = marks['cc_imported'];
            const init = marks['application_init_end'];
            if (typeof cc === 'number' && typeof init === 'number') {
                const initDur = Math.max(0, init - cc);
                const menuDur = Math.max(0, menu - init);
                return '启动 · 引擎 ' + this.fmtBootMs(cc)
                    + ' · 初始化 ' + this.fmtBootMs(initDur)
                    + ' · 菜单 ' + this.fmtBootMs(menuDur)
                    + ' · 总 ' + this.fmtBootMs(menu);
            }
            return '启动 · 菜单就绪 ' + this.fmtBootMs(menu);
        }
        const localMenu = this.startupMs('menu_ready');
        if (localMenu == null) return '启动诊断 · 数据采集中';
        return '启动 · 菜单就绪 ' + this.fmtBootMs(localMenu) + '（组件内）';
    }

    protected rootUt!: UITransform;
    protected bgGfx!: Graphics;
    protected world!: Node;
    protected groundNode!: Node;
    protected groundSprite!: Sprite;
    protected groundUt!: UITransform;
    protected decalGfx!: Graphics;
    protected propLayer!: Node;
    protected obstacleLayer!: Node;
    protected obstacles: Obstacle[] = [];
    protected pickupGfx!: Graphics;
    protected pickupLayer!: Node;
    protected shadowGfx!: Graphics;
    protected enemyLayer!: Node;
    protected playerNode!: Node;
    protected playerSprite!: Sprite;
    protected playerUt!: UITransform;
    protected playerModelNode!: Node;
    protected playerModelGfx!: Graphics;
    protected playerOpacity!: UIOpacity;
    protected remotePlayerNode!: Node;
    protected remotePlayerModelGfx!: Graphics;
    protected remotePlayerOpacity!: UIOpacity;
    protected fxGfx!: Graphics;
    protected reticleGfx!: Graphics;
    protected floatLayer!: Node;
    protected uiGfx!: Graphics;
    protected menuBustLayer!: Node;
    protected armoryDetailGfx!: Graphics;
    protected armoryPreviewGfx!: Graphics;
    protected adGfx!: Graphics;
    protected labelLayer!: Node;
    protected camera: Camera | null = null;

    protected frameMap: Record<string, SpriteFrame> = {};
    protected audioMap: Record<string, AudioClip> = {};
    protected audioPending: Record<string, ((clip: AudioClip | null) => void)[]> = {};
    protected audioLoading: Record<string, boolean> = {};
    protected audioMissing: Record<string, boolean> = {};
    protected labels: Record<string, Label> = {};
    protected menuBusts: Node[] = [];
    protected menuBustGfx: Graphics[] = [];
    protected floaterLabels: Label[] = [];

    protected bgmSource!: AudioSource;
    protected sfxSource!: AudioSource;
    protected bgmName = '';
    protected audioReady = false;

    protected save: SaveData = {
        coins: 0, bestTime: 0, totalKills: 0, runs: 0, wins: 0,
        character: 'ranger', map: 'wasteland', weapon: 'pistol',
        ownedChars: ['ranger'], ownedMaps: ['wasteland'], ownedWeapons: ['pistol'], ownedSkins: [],
        charSkin: '', weaponSkin: '', adProgress: {}, trialUntil: 0,
        nukeNextRun: false,
        profileName: '幸存者', profileId: 'ZF-0001',
        tapName: '', tapId: '',
        controlMode: 'auto',
        endlessTimes: {},
        meta: { power: 0, vitality: 0, training: 0, crit: 0, fireRate: 0, armor: 0 },
    };

    protected armoryTab: ArmoryTab = 'char';
    protected armoryPage = 0;
    protected armoryDetail: ArmoryItem | null = null;
    protected armoryShownItems: ArmoryItem[] = [];
    // Armory pages use the same swipe language as the menu: drag follows the
    // finger a little, release snaps to the previous/next page with a short slide.
    protected armoryTouchId = -1;
    protected armoryTouchX = 0;
    protected armoryTouchY = 0;
    protected armorySwiped = false;
    protected armoryDragOffset = 0;
    protected armorySlideOffset = 0;
    // Continuous horizontal menu strips: value is the fractional index of the
    // left-most visible card, target is its snapped resting position.
    protected menuScroll = { char: 0, map: 0, meta: 0 };
    protected menuScrollTarget = { char: 0, map: 0, meta: 0 };
    protected menuCardBase = { char: -1, map: -1, meta: -1 };
    protected menuLastX = 0;
    protected menuLastY = 0;
    protected adTimer = 0;
    protected adKind = '';
    protected adId = '';
    protected adTitle = '';
    protected adHint = '';
    protected adReturnMode: Mode = 'menu';
    protected endlessChar = 'ranger';
    protected endlessMap = 'wasteland';
    protected runEndless = false;
    protected mapHpMult = 1;
    protected mapDustColor: Color = C(196, 188, 152);
    protected mapDmgMult = 1;
    protected fireBoostTime = 0;
    protected fireBoostCd = 0;
    protected ghostBoostTime = 0;
    protected ghostBoostCd = 0;
    protected infiniteNukeTime = 0;
    protected infiniteNukeCd = 0;
    protected infiniteNukeGranted = false;
    protected infiniteNukePrevWeapon = -1;
    protected infiniteNukeTrialBefore = false;
    protected infiniteNukeVolleyTimer = 0;
    protected infiniteNukeSfxCd = 0;
    protected infiniteNukeVolleyShots = 0;
    protected boostMenuOpen = false;

    // Nuke launcher: ad reward is armed for the next run, never forced into the current run.
    // Once carried, it is a normal switchable weapon with a 180 s cooldown between shells.
    protected nukeTrialRun = false;
    protected nukeAmmo = 0;
    protected nukeReload = 0;
    protected nukeDetonating = false;
    protected nukeFlash = 0;

    // TapTap online battle (2-player, host-authoritative snapshots)
    protected onlineManager: any = null;
    protected onlineListenerReady = false;
    protected onlineKind: 'coop' | 'pvp' | '' = '';
    protected onlineRole: 'host' | 'guest' = 'host';
    protected onlinePlayerId = '';
    protected onlinePeerId = '';
    protected onlineRoomId = '';
    protected onlineConnected = false;
    protected onlineInRoom = false;
    protected onlineConnectPromise: Promise<any> | null = null;
    protected onlineLeavePromise: Promise<void> | null = null;
    protected onlineMatchPending = false;
    protected onlineStarted = false;
    protected onlineStatus = '';
    protected onlineToast = '';
    protected onlineSendTimer = 0;
    protected onlineSnapshotTimer = 0;
    protected onlineRemoteX = 0;
    protected onlineRemoteY = 0;
    // Host picks a fresh, symmetric 1v1 spawn pair each match and sends it in
    // the start packet, so both clients render the same battlefield positions.
    protected onlinePvpSpawn: { hx: number; hy: number; gx: number; gy: number } | null = null;
    // Server-authoritative movement is rendered with client-side interpolation:
    // targetX/Y is the latest authority position, VX/VY is dead-reckoning velocity
    // from the last two packets, and X/Y is the smoothed render position.
    protected onlineRemoteTargetX = 0;
    protected onlineRemoteTargetY = 0;
    protected onlineRemoteVX = 0;
    protected onlineRemoteVY = 0;
    protected onlineRemoteLastPacketAt = 0;
    protected onlineReviveHoldUntil = 0;
    protected onlineGuestUi = false;
    protected onlinePaused = false;
    protected onlinePauseOwner = '';
    protected pauseResumeMode: Mode = 'playing';
    protected onlineGuestContactCd = new Map<number, number>();
    protected onlineHurtQueue = 0;
    protected onlineBulletHitIds = new Set<number>();
    protected onlineLastSnapshotBytes = 0;
    protected onlineLastPacketBytes = 0;
    protected onlineDroppedPackets = 0;
    protected onlineEnemyNet = new Map<number, { tx: number; ty: number; vx: number; vy: number; at: number }>();
    protected onlineRemoteHp = 100;
    protected onlineRemoteMaxHp = 100;
    protected onlineRemoteHpVisual = 100;
    protected onlineRemoteHitFlash = 0;
    protected onlineRemoteDown = false;
    protected onlineRemoteDownAt = 0;
    protected onlineLocalDownFx = false;
    protected onlineRemoteReady = false;
    protected onlineRemoteKills = 0;
    protected onlineRemoteAtk = 0;
    protected onlineGuestHp = 100;
    protected onlineGuestMaxHp = 100;
    protected onlineInput = { x: 0, y: 0, aim: 0, fire: false, dash: 0 };
    protected onlineLastDashSeq = 0;
    protected onlinePvpDamage = 0;
    protected onlinePvpTaken = 0;
    protected onlineSnapshotClock = 0;
    protected onlineModeStart = 0;
    protected onlineResultSent = false;
    protected onlineHitQueue: { id: number; d: number }[] = [];
    protected onlineExitArmedAt = -10;
    protected onlineDmgQueue = 0;
    // Friend room: 6-digit room name, joined by scanning the same room type list.
    protected friendRoomKind: 'coop' | 'pvp' = 'coop';
    protected friendRoomCode = '';
    protected friendJoinCode = '';
    protected friendWaiting = false;
    protected friendCreatePending = false;
    protected friendJoinPending = false;

    // TapTap cloud save (local-first backup / new-device restore)
    protected cloudManager: any = null;
    protected cloudFs: any = null;
    protected cloudInitDone = false;
    protected cloudUuid = '';
    protected cloudFileId = '';
    protected cloudLastSnapshot = '';
    protected cloudLastUpload = 0;
    protected cloudSyncing = false;
    protected cloudStatus: 'off' | 'idle' | 'syncing' | 'ready' | 'error' = 'off';
    protected cloudMessage = '本机存档';
    protected hadLocalSave = false;
    protected cloudTimer: any = null;
    protected cloudApplying = false;

    // TapTap online leaderboard
    protected lbManager: any = null;
    protected lbStatus: 'disabled' | 'offline' | 'loading' | 'ready' | 'error' = 'disabled';
    protected lbMessage = '';
    protected lbRows: OnlineScoreRow[] = [];
    protected lbRowsMap = '';
    protected lbRequestSeq = 0;
    protected lbCache: Record<string, { at: number; rows: OnlineScoreRow[] }> = {};
    protected lbSubmitText = '';
    protected coopLbStatus: 'disabled' | 'offline' | 'loading' | 'ready' | 'error' = 'disabled';
    protected coopLbMessage = '';
    protected coopLbRows: OnlineScoreRow[] = [];
    protected coopLbCache: { at: number; rows: OnlineScoreRow[] } | null = null;
    protected coopLbRequestSeq = 0;

    // run state
    protected charId = 'ranger';
    protected mapId = 'wasteland';
    protected elapsed = 0;
    protected spawnTimer = 0;
    protected shotTimer = 0;
    protected dashCd = 0;
    protected dashCdMax = 2.6;
    protected invuln = 0;
    protected hitStop = 0;
    protected shake = 0;
    protected ended = false;
    protected playerHp = 115;
    protected maxHp = 115;
    protected hudHpVisual = 115;
    protected xp = 0;
    protected xpNext = 30;
    protected level = 1;
    protected pendingLevels = 0;
    protected kills = 0;
    protected coinsEarned = 0;
    protected combo = 0;
    protected comboTimer = 0;
    protected reviveUsed = false;
    protected reviveCount = 0;
    protected runVictory = false;
    protected frameMs = 16.7;
    protected fxQuality = 1;
    protected hudFrame = 0;
    protected hudLabelTimer = 0;
    protected worldDrawTick = 0;
    protected tapName = '';
    protected tapUserId = '';
    protected tapProfileStatus = 'idle';
    protected tapProfileLoading = false;
    protected tapProfileTouched = false;
    protected tapLoginReady = false;
    protected tapLoginPending = false;
    protected tapLoginFailed = false;
    protected tapLoginWaiters: Array<() => void> = [];
    protected tapInfoButton: any = null;
    protected tapLastError = '';
    protected tapAuthorizeTried = false;
    protected controlMode: 'auto' | 'manual' = 'auto';
    protected manualFiring = false;
    protected manualFireId = -1;
    protected manualAimKnobX = 0;
    protected manualAimKnobY = 0;
    // The aim stick is anchored where the thumb first lands on the fire button,
    // not at a fixed screen point. This removes the "press near the rim and the
    // first shot points sideways" problem and lets the thumb keep working after
    // it slides outside the button.
    protected manualAimStartX = 0;
    protected manualAimStartY = 0;
    protected manualAimTargetAngle = 0;
    protected manualAimHasDirection = false;
    protected manualAimDragDist = 0;
    protected menuTouchId = -1;
    protected menuTouchX = 0;
    protected menuTouchY = 0;
    protected menuSwiped = false;
    protected menuTouchSection = '';
    protected weaponIndex = 0;
    protected damageMult = 1;
    protected fireMult = 1;
    protected rangeMult = 1;
    protected moveMult = 1;
    protected bulletSpeedMult = 1;
    protected critChance = 0.12;
    protected magnetRange = 150;
    protected pierceExtra = 0;
    protected armorReduction = 0;
    protected lifesteal = 0;
    protected regen = 0;
    protected upgradeLevels: Record<string, number> = {};
    protected buffTimers: Record<string, number> = {};
    protected nextBuffAt = 26;
    protected pickupSeq = 1;

    protected px = 0; protected py = 0;
    protected aimAngle = 0; protected recoil = 0;
    protected dashDirX = 1; protected dashDirY = 0;
    protected camX = 0; protected camY = 0;
    protected playerMoving = false;

    protected enemies: Enemy[] = [];
    protected enemyFree: Enemy[] = [];
    protected batchKilling = false;
    protected bullets: Bullet[] = [];
    protected onlineRemoteBullets: Bullet[] = [];
    protected enemyBullets: EBullet[] = [];
    protected orbs: Orb[] = [];
    protected pickups: Pickup[] = [];
    protected particles: Particle[] = [];
    protected floaters: Floater[] = [];
    protected pulses: HitPulse[] = [];
    protected decals: Decal[] = [];
    protected tracers: Tracer[] = [];
    protected shells: Shell[] = [];
    protected ghosts: Ghost[] = [];
    protected blasts: Blast[] = [];
    protected shockwaves: { x: number; y: number; maxR: number; life: number; maxLife: number; color: Color; width: number }[] = [];
    protected props: Prop[] = [];
    protected dusts: Dust[] = [];
    protected pickupNodes: Sp[] = [];

    protected nextEnemyId = 1;
    protected nextEnemyBulletId = 1;
    protected nextPlayerBulletId = 1;
    protected nextWave = 0;
    protected nextCrate = 75;
    protected bossNext = 0;
    protected bossActive: Enemy | null = null;
    protected bossName = '';
    protected bossTint = COL_RED;
    protected boss1Done = false;
    protected boss2Done = false;

    protected tutorialTimer = 0;
    protected toastTimer = 0;
    protected toastText = '';
    protected bannerTimer = 0;
    protected bannerText = '';
    protected bannerColor = COL_GOLD;
    protected hurtFlash = 0;
    protected screenFlash = 0;
    protected screenFlashColor = COL_GOLD;
    protected dashProgress = 1;
    protected joystickActive = false;
    protected joystickId = -1;
    protected joyX = 0; protected joyY = 0;
    protected joyKnobX = 0; protected joyKnobY = 0;
    protected keys = new Set<number>();

    protected upgradeChoices: { id: string; name: string; desc: string; icon: string; level: number }[] = [];

    protected label(key: string) { return this.labels[key]; }
    protected put(key: string, x: number, y: number) { const l = this.labels[key]; if (l) l.node.setPosition(x, y, 0); }
    protected text(key: string, v: string) { const l = this.labels[key]; if (l && l.string !== v) l.string = v; }
}



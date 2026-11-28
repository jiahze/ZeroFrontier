import {
    _decorator, AudioClip, AudioSource, Camera, Color, Component, EventKeyboard, EventTouch,
    Graphics, ImageAsset, Input, input, JsonAsset, KeyCode, Label, Layers, Node, profiler, Rect,
    ResolutionPolicy, resources, Size, Sprite, SpriteFrame, sys, Texture2D, UITransform, UIOpacity, Vec2, Vec3, view,
} from 'cc';

const { ccclass } = _decorator;


import {
    ARENA, PLAY, W, H, TOTAL_TIME, MAX_ENEMIES, PARTICLE_CAP, LOW_PARTICLE_CAP,
    PVP_MAX_HP, PVP_DAMAGE_SCALE, PVP_HIT_CAP, MENU_CARD_STEP,
    TAPTAP_LEADERBOARD_IDS, TAPTAP_ONLINE_MODE_IDS, TAPTAP_COOP_BOARD_ID,
    ONLINE_PACKET_LIMIT, ONLINE_SNAPSHOT_BUDGET,
} from './config/GameConstants';
import {
    WEAPONS, UPGRADES, BUFFS, BASE_CHAR_LOOKS, SKIN_LOOKS, CHARS, MAPS, OBSTACLE_PROPS,
    KINDS, ONLINE_ENEMY_KINDS, ONLINE_ENEMY_KIND_INDEX, CHAR_SKINS, WEAPON_SKINS,
    ALL_SKINS, META_DEFS,
} from './config/GameData';
import {
    C, COL_BG, COL_PANEL, COL_PANEL2, COL_LINE, COL_GOLD, COL_GOLD_DIM,
    COL_TEXT, COL_MUTED, COL_RED, COL_GREEN, COL_BLUE,
} from './config/Palette';
import type {
    OnlineScoreRow, WeaponDef, UpgradeDef, CharBuild, HeadGear, CapeStyle, PackStyle,
    ShoulderStyle, ArmStyle, CoatStyle, CharLook, CharDef, MapDef, KindDef, SkinDef,
    BuffDef, Mode, ArmoryTab, EndlessRecord, SaveData, Sp, Enemy, Bullet, Obstacle,
    EBullet, Orb, Pickup, Particle, Floater, HitPulse, Decal, Tracer, Shell, Ghost,
    Blast, Prop, Dust, ArmoryItem,
} from './core/GameTypes';
import { rad, deg, clamp, len, dist, angleDelta, easeOut, fmtTime, fmtClock, segDist } from './utils/MathUtils';
import { GameViewBase } from './ui/GameViewBase';
import {
    poly as drawPoly, cross as drawCrossMark, fill as fillRect, round as roundRect,
    strokeRound as strokeRoundRect, circle as fillCircle, ring as strokeRing,
    line as drawLine, parseHexColor,
} from './render/GraphicsPainter';
import { drawUpgradeIcon as drawUpgradeIconArt } from './render/UpgradeIcon';
import { drawCharacterModel as drawCharacterModelArt } from './render/CharacterArt';
import { drawWeaponIcon as drawWeaponIconArt, drawWeaponModel as drawWeaponModelArt, gunLenFor as gunLenForArt } from './render/WeaponArt';
// ---------------------------------------------------------------- component
@ccclass('ZeroFrontierMain')
export class ZeroFrontierMain extends GameViewBase {

    start() {
        this.bootMark('component_start');
        view.setDesignResolutionSize(W, H, ResolutionPolicy.SHOW_ALL);
        profiler.hideStats();
        this.rootUt = this.node.getComponent(UITransform) || this.node.addComponent(UITransform);
        this.rootUt.setContentSize(W, H);
        this.node.setPosition(0, 0, 0);

        this.loadSave();
        this.buildLayers();
        this.buildLabels();
        this.createAudioSources();
        this.bootMark('ui_labels_built');
        this.loadAssets();
        this.bootMark('assets_requested');

        const canvas = this.node.parent;
        if (canvas) {
            const cut = canvas.getComponent(UITransform);
            if (cut) cut.setContentSize(W, H);
            const camNode = canvas.getChildByName('Camera');
            this.camera = camNode ? camNode.getComponent(Camera) : null;
            if (this.camera) this.camera.orthoHeight = 480;
        }
        this.fitCamera();

        input.on(Input.EventType.TOUCH_START, this.onTouchStart, this);
        input.on(Input.EventType.TOUCH_MOVE, this.onTouchMove, this);
        input.on(Input.EventType.TOUCH_END, this.onTouchEnd, this);
        input.on(Input.EventType.TOUCH_CANCEL, this.onTouchEnd, this);
        input.on(Input.EventType.KEY_DOWN, this.onKeyDown, this);
        input.on(Input.EventType.KEY_UP, this.onKeyUp, this);

        this.setMode('loading');
        this.drawLoading();
        this.bootMark('loading_drawn');
        // Login and cloud save stay on-demand (online/settings). Older TapTap
        // runtimes could stall forever if SDK bootstrap ran during boot.
    }

    // ------------------------------------------------------------ layers



    private buildLayers() {
        this.node.removeAllChildren();

        const bgNode = this.node2('Backdrop', this.node);
        const bgUt = bgNode.addComponent(UITransform); bgUt.setContentSize(W, H);
        this.bgGfx = bgNode.addComponent(Graphics);

        this.world = this.node2('World', this.node);
        const ut = this.world.addComponent(UITransform);
        ut.setContentSize(ARENA.w, ARENA.h);

        const gs = this.makeSprite('Ground', this.world, null);
        this.groundNode = gs.node; this.groundSprite = gs.sprite; this.groundUt = gs.ut;

        const dec = this.node2('Decals', this.world);
        const decUt = dec.addComponent(UITransform); decUt.setContentSize(ARENA.w, ARENA.h);
        this.decalGfx = dec.addComponent(Graphics);

        this.propLayer = this.node2('Props', this.world);
        this.obstacleLayer = this.node2('Obstacles', this.world);

        const pkg = this.node2('PickupFx', this.world);
        const pkgUt = pkg.addComponent(UITransform); pkgUt.setContentSize(ARENA.w, ARENA.h);
        this.pickupGfx = pkg.addComponent(Graphics);
        this.pickupLayer = this.node2('Pickups', this.world);

        const sh = this.node2('Shadows', this.world);
        const shUt = sh.addComponent(UITransform); shUt.setContentSize(ARENA.w, ARENA.h);
        this.shadowGfx = sh.addComponent(Graphics);

        this.enemyLayer = this.node2('Enemies', this.world);

        const pn = this.makeSprite('Player', this.world, null);
        this.playerNode = pn.node; this.playerSprite = pn.sprite; this.playerUt = pn.ut;
        this.playerSprite.enabled = false;
        this.playerUt.setContentSize(48, 48);
        const pm = this.node2('PlayerModel', this.playerNode);
        const pmUt = pm.addComponent(UITransform); pmUt.setContentSize(48, 48);
        this.playerModelNode = pm;
        this.playerModelGfx = pm.addComponent(Graphics);
        this.playerOpacity = pm.addComponent(UIOpacity);
        this.playerNode.setScale(1.5, 1.5, 1);

        const rp = this.node2('RemotePlayer', this.world);
        const rpUt = rp.addComponent(UITransform); rpUt.setContentSize(48, 48);
        this.remotePlayerModelGfx = rp.addComponent(Graphics);
        this.remotePlayerOpacity = rp.addComponent(UIOpacity);
        this.remotePlayerNode = rp;
        this.remotePlayerNode.setScale(1.5, 1.5, 1);
        this.remotePlayerNode.active = false;

        const fx = this.node2('Fx', this.world);
        const fxUt = fx.addComponent(UITransform); fxUt.setContentSize(ARENA.w, ARENA.h);
        this.fxGfx = fx.addComponent(Graphics);

        const rg = this.node2('Reticle', this.world);
        const rgUt = rg.addComponent(UITransform); rgUt.setContentSize(ARENA.w, ARENA.h);
        this.reticleGfx = rg.addComponent(Graphics);

        this.floatLayer = this.node2('Floaters', this.world);

        const ui = this.node2('UI', this.node);
        const uiUt = ui.addComponent(UITransform); uiUt.setContentSize(W, H);
        this.uiGfx = ui.addComponent(Graphics);
        this.menuBustLayer = this.node2('MenuBusts', this.node);
        const adm = this.node2('ArmoryDetail', this.node);
        const admUt = adm.addComponent(UITransform); admUt.setContentSize(W, H);
        this.armoryDetailGfx = adm.addComponent(Graphics);
        const apv = this.node2('ArmoryPreview', this.node);
        const apvUt = apv.addComponent(UITransform); apvUt.setContentSize(120, 120);
        this.armoryPreviewGfx = apv.addComponent(Graphics);
        apv.active = false;
        const ad = this.node2('AdOverlay', this.node);
        const adUt = ad.addComponent(UITransform); adUt.setContentSize(W, H);
        this.adGfx = ad.addComponent(Graphics);
        this.labelLayer = this.node2('Labels', this.node);
    }

    private mkLabel(key: string, text: string, size: number, color: Color, w: number, h: number, align: number = Label.HorizontalAlign.CENTER): Label {
        const n = this.node2('Lbl_' + key, this.labelLayer);
        const ut = n.addComponent(UITransform);
        ut.setContentSize(w, h);
        const lb = n.addComponent(Label);
        lb.string = text;
        lb.fontSize = size;
        lb.lineHeight = size + 4;
        lb.color = color;
        lb.horizontalAlign = align;
        lb.verticalAlign = Label.VerticalAlign.CENTER;
        lb.overflow = Label.Overflow.NONE;
        (lb as any).isBold = true;
        (lb as any).fontFamily = 'Microsoft YaHei';
        n.active = false;
        this.labels[key] = lb;
        return lb;
    }


    // ------------------------------------------------------------ labels
    private buildLabels() {
        // menu
        this.mkLabel('mTitle', '零号战区', 58, COL_TEXT, 520, 72);
        this.mkLabel('mEnglish', 'ZERO FRONTIER', 19, COL_GOLD, 520, 28);
        this.mkLabel('mSub', '废土生存 · 自动锁敌 · 坚守 10 分钟', 13, COL_MUTED, 520, 24);
        this.mkLabel('mCharHead', '作 战 人 员', 14, COL_GOLD_DIM, 200, 22);
        this.mkLabel('mMapHead', '战 区 选 择', 14, COL_GOLD_DIM, 200, 22);
        this.mkLabel('mMetaHead', '基 地 强 化', 14, COL_GOLD_DIM, 200, 22);
        this.mkLabel('mStart', '开 始 行 动', 25, C(20, 15, 10), 260, 62);
        this.mkLabel('mCoins', '废土币 0', 13, COL_GOLD, 120, 24);
        this.mkLabel('mStats', '最佳 00:00 · 通关 0/0', 11, COL_MUTED, 230, 22);
        this.mkLabel('mPower', '战力 1000', 12, C(171, 219, 255), 100, 22);
        this.mkLabel('mProfile', '幸存者 · ID ZF-0001', 10, C(204, 192, 160), 300, 20);
        this.mkLabel('mSettings', '设 置', 12, C(183, 205, 198), 64, 24);
        this.mkLabel('mOnline', '联 机', 12, C(139, 211, 180), 64, 24);
        this.mkLabel('mArmory', '军 备 库', 16, COL_GOLD, 160, 46);
        this.mkLabel('mEndless', '无 尽 模 式', 15, C(232, 176, 98), 160, 46);
        this.mkLabel('mTrialBtn', '广告 +10分', 10, C(139, 211, 180), 76, 46);
        this.mkLabel('mNukeBtn', '获取核弹', 11, C(255, 210, 94), 84, 46);
        for (let i = 0; i < 4; i++) {
            this.mkLabel('mCharName' + i, '', 15, COL_TEXT, 150, 24);
            const charLine = this.mkLabel('mCharLine' + i, '', 10, COL_MUTED, 150, 24);
            charLine.lineHeight = 10;
            this.mkLabel('mMetaName' + i, '', 12, COL_TEXT, 150, 20);
            this.mkLabel('mMetaLv' + i, '', 10, COL_MUTED, 150, 32);
            this.mkLabel('mMapName' + i, '', 13, COL_TEXT, 150, 20);
            this.mkLabel('mMapLine' + i, '', 10, COL_MUTED, 150, 20);
        }
        this.mkLabel('mHint', '左右滑动浏览 · 点击卡片选择', 9, C(120, 137, 136), 520, 18);
        this.mkLabel('mToast', '', 14, C(255, 226, 160), 440, 24);

        // hud
        this.mkLabel('hHp', '', 12, COL_TEXT, 190, 18);
        this.mkLabel('hEnemyHp', '', 11, C(255, 214, 148), 236, 18);
        this.mkLabel('hTimer', '10:00', 25, COL_TEXT, 110, 34);
        this.mkLabel('hKills', '', 12, COL_MUTED, 100, 22);
        this.mkLabel('hLevel', '', 12, COL_MUTED, 100, 22);
        this.mkLabel('hWeapon', '', 15, COL_TEXT, 260, 24);
        this.mkLabel('hCombo', '', 22, COL_GOLD, 260, 30);
        this.mkLabel('hBoss', '', 13, C(236, 204, 190), 440, 22);
        this.mkLabel('hMode', '', 10, C(232, 176, 98), 300, 18);
        this.mkLabel('hToast', '', 14, COL_TEXT, 460, 26);
        this.mkLabel('hBanner', '', 22, COL_GOLD, 500, 34);
        this.mkLabel('hBuff', '', 11, C(173, 236, 196), 460, 22);
        this.mkLabel('hTutorial', '', 13, C(220, 220, 205), 460, 48);
        this.mkLabel('hDash', '冲', 18, COL_TEXT, 60, 26);
        this.mkLabel('hSwitch', '', 9, C(174, 190, 184), 60, 20);
        this.mkLabel('hFire', '', 18, C(255, 238, 202), 100, 28);
        this.mkLabel('hModeBtn', '自动', 10, C(174, 214, 227), 62, 20);
        this.mkLabel('hPause', 'Ⅱ', 18, COL_TEXT, 54, 26);
        this.mkLabel('hFireBoost', '', 12, COL_TEXT, 148, 22);
        this.mkLabel('hGhostBoost', '', 12, COL_TEXT, 148, 22);
        this.mkLabel('hBoostBtn', '神技', 11, C(255, 224, 150), 90, 18);

        // ad-effect picker
        this.mkLabel('bmTitle', '神技', 30, COL_TEXT, 420, 40);
        this.mkLabel('bmSub', '仅单机模式可用 · 联机不可用', 12, C(255, 188, 142), 420, 22);
        for (let i = 0; i < 3; i++) {
            this.mkLabel('bmName' + i, '', 20, COL_TEXT, 300, 26);
            this.mkLabel('bmState' + i, '', 13, COL_MUTED, 300, 22);
            this.mkLabel('bmDesc' + i, '', 11, C(128, 139, 133), 300, 18);
            this.mkLabel('bmBtn' + i, '看广告', 14, C(255, 226, 160), 100, 26);
        }
        this.mkLabel('bmClose', '关闭', 18, C(210, 220, 215), 140, 30);
        this.mkLabel('bmHint', '三个特效均不可在联机使用', 11, C(163, 176, 172), 420, 20);

        // upgrade
        this.mkLabel('uTitle', '战术升级', 30, COL_TEXT, 460, 40);
        this.mkLabel('uSub', '选择一项强化 · 每次升级暂停战场', 13, COL_MUTED, 460, 24);
        for (let i = 0; i < 3; i++) {
            this.mkLabel('uIcon' + i, '', 30, COL_GOLD, 64, 64);
            this.mkLabel('uName' + i, '', 20, COL_TEXT, 330, 28);
            this.mkLabel('uDesc' + i, '', 13, COL_MUTED, 330, 22);
            this.mkLabel('uLv' + i, '', 12, COL_GOLD_DIM, 90, 22);
        }

        // pause
        this.mkLabel('pTitle', '战术暂停', 28, COL_TEXT, 440, 36);
        this.mkLabel('pBody', '', 14, COL_MUTED, 440, 30);
        this.mkLabel('pResume', '继 续 作 战', 18, COL_TEXT, 220, 50);
        this.mkLabel('pRestart', '重 新 行 动', 18, COL_TEXT, 220, 50);
        this.mkLabel('pQuit', '返 回 基 地', 18, COL_TEXT, 220, 50);

        // result
        this.mkLabel('rTitle', '', 34, COL_TEXT, 460, 46);
        this.mkLabel('rSub', '', 14, COL_MUTED, 460, 28);
        for (let i = 0; i < 5; i++) this.mkLabel('rRow' + i, '', 15, COL_TEXT, 380, 26);
        this.mkLabel('rRestart', '再 次 行 动', 18, COL_TEXT, 200, 50);
        this.mkLabel('rMenu', '返 回 基 地', 18, COL_TEXT, 200, 50);

        // revive offer
        this.mkLabel('vTitle', '你 倒 下 了', 32, C(255, 208, 190), 440, 42);
        this.mkLabel('vSub', '', 13, COL_MUTED, 440, 40);
        this.mkLabel('vAd', '看广告 · 立即复活', 19, C(255, 235, 188), 340, 56);
        this.mkLabel('vGive', '放弃复活 · 结算', 15, COL_MUTED, 240, 44);
        this.mkLabel('vHint', '', 10, C(137, 152, 149), 440, 34);

        // settings
        this.mkLabel('sTitle', '设 置', 32, COL_TEXT, 420, 42);
        this.mkLabel('sSub', 'TapTap 账号资料 · 游戏内不可修改', 12, COL_MUTED, 440, 24);
        this.mkLabel('sNameHead', 'TapTap 昵称', 13, COL_GOLD_DIM, 400, 22, Label.HorizontalAlign.LEFT);
        this.mkLabel('sNameValue', '未登录 TapTap', 16, C(235, 236, 226), 400, 28);
        this.mkLabel('sIdHead', 'TapTap ID（OpenID）', 13, COL_GOLD_DIM, 400, 22, Label.HorizontalAlign.LEFT);
        this.mkLabel('sIdValue', '—', 10, C(171, 219, 255), 400, 24);
        this.mkLabel('sPreview', '', 10, C(171, 219, 255), 400, 22);
        this.mkLabel('sSave', '刷 新 资 料', 17, C(20, 15, 10), 300, 52);
        this.mkLabel('sCloud', '云存档 · 本机存档', 11, C(171, 219, 255), 400, 22);
        this.mkLabel('sBoot', '启动诊断 · 数据采集中', 10, C(139, 211, 180), 400, 20);
        this.mkLabel('sBack', '返 回 基 地', 16, COL_TEXT, 240, 42);
        this.mkLabel('sHint', '昵称与 ID 由 TapTap 账号提供 · 不可修改', 9, C(120, 137, 136), 440, 20);

        // armory
        this.mkLabel('aTitle', '军 备 库', 30, COL_TEXT, 300, 38);
        this.mkLabel('aCoins', '废土币 0', 13, COL_GOLD, 160, 22);
        this.mkLabel('aPower', '战力 1000', 13, C(171, 219, 255), 160, 22);
        this.mkLabel('aTab0', '人物', 13, COL_TEXT, 86, 34);
        this.mkLabel('aTab1', '枪械', 13, COL_TEXT, 86, 34);
        this.mkLabel('aTab2', '人物装', 13, COL_TEXT, 86, 34);
        this.mkLabel('aTab3', '弹道特效', 13, COL_TEXT, 86, 34);
        this.mkLabel('aTab4', '战区', 13, COL_TEXT, 86, 34);
        this.mkLabel('aTab5', '基地', 13, COL_TEXT, 86, 34);
        this.mkLabel('aBack', '返 回 基 地', 16, COL_TEXT, 180, 44);
        this.mkLabel('aPage', '1 / 1', 12, COL_MUTED, 100, 24);
        this.mkLabel('aPrev', '‹', 30, COL_TEXT, 70, 40);
        this.mkLabel('aNext', '›', 30, COL_TEXT, 70, 40);
        this.mkLabel('aHint', '点击卡片查看详情 · 右侧按钮使用/购买 · 滑动翻页', 10, C(120, 137, 136), 480, 20);
        this.mkLabel('aToast', '', 13, C(255, 226, 160), 440, 24);
        for (let i = 0; i < 3; i++) {
            this.mkLabel('aName' + i, '', 16, COL_TEXT, 260, 24);
            this.mkLabel('aDesc' + i, '', 10, COL_MUTED, 280, 34);
            const st = this.mkLabel('aStatus' + i, '', 10, COL_MUTED, 280, 20);
            st.lineHeight = 12;
            this.mkLabel('aAction' + i, '', 13, COL_GOLD, 124, 36);
        }
        // Armory detail modal
        this.mkLabel('aDTitle', '', 23, COL_TEXT, 420, 34);
        this.mkLabel('aDSub', '', 11, C(171, 219, 255), 420, 20);
        this.mkLabel('aDPreview', '', 9, COL_GOLD_DIM, 180, 20);
        this.mkLabel('aDDesc', '', 10, COL_MUTED, 400, 26);
        for (let i = 0; i < 4; i++) this.mkLabel('aDStat' + i, '', 10, COL_TEXT, 238, 22, Label.HorizontalAlign.LEFT);
        this.mkLabel('aDNote', '', 9, C(139, 211, 180), 400, 24);
        this.mkLabel('aDAction', '', 16, C(20, 15, 10), 200, 48);
        this.mkLabel('aDClose', '关 闭', 14, COL_MUTED, 140, 48);

        // rewarded-ad preview overlay
        this.mkLabel('adTitle', '广告体验', 26, COL_TEXT, 460, 38);
        this.mkLabel('adTime', '3', 40, COL_GOLD, 120, 56);
        this.mkLabel('adHint', '', 13, COL_MUTED, 440, 44);

        // endless lobby
        this.mkLabel('eTitle', '无 尽 模 式', 34, COL_TEXT, 460, 44);
        this.mkLabel('eSub', '生存越久排名越高 · 仅限已解锁装备', 12, COL_MUTED, 460, 24);
        this.mkLabel('eCharHead', '选 择 人 物 · 仅限已解锁', 12, COL_GOLD_DIM, 400, 22);
        this.mkLabel('eMapHead', '选 择 战 区', 12, COL_GOLD_DIM, 400, 22);
        this.mkLabel('eBoardHead', '', 12, COL_GOLD, 460, 22);
        this.mkLabel('eOnline', '', 10, C(139, 211, 180), 460, 20);
        this.mkLabel('eOpen', '打开 TapTap 总榜', 14, C(171, 219, 255), 220, 38);
        this.mkLabel('eStart', '开 始 无 尽 挑 战', 22, C(255, 236, 200), 300, 60);
        this.mkLabel('eBack', '返 回 基 地', 17, COL_TEXT, 180, 40);
        this.mkLabel('eHint', '本地榜始终保留 · 已接入 TapTap 五战区生存榜', 10, C(120, 137, 136), 460, 20);
        this.mkLabel('eToast', '', 13, C(255, 226, 160), 450, 24);
        for (let i = 0; i < 6; i++) {
            this.mkLabel('eChar' + i, '', 12, COL_TEXT, 142, 20);
            this.mkLabel('eCharSt' + i, '', 9, COL_MUTED, 142, 18);
        }
        for (let i = 0; i < 5; i++) {
            this.mkLabel('eMap' + i, '', 13, COL_TEXT, 142, 20);
            this.mkLabel('eMapBest' + i, '', 9, COL_MUTED, 142, 18);
        }
        for (let i = 0; i < 5; i++) this.mkLabel('eBoard' + i, '', 11, COL_TEXT, 500, 20);

        this.mkLabel('oTitle', '联 机 作 战', 30, COL_TEXT, 500, 42);
        this.mkLabel('oSub', '快速匹配或好友房 · 双人合作 / 1v1 对战', 13, COL_MUTED, 500, 22);
        this.mkLabel('oStatus', '', 12, C(139, 211, 180), 500, 22);
        this.mkLabel('oCoopTitle', '双 人 合 作', 22, COL_GOLD, 230, 32);
        this.mkLabel('oCoopDesc', '共享战场 · 双人无限生存\n可快速匹配 · 也可邀好友', 12, COL_MUTED, 230, 42);
        this.mkLabel('oPvpTitle', '1 v 1 对 战', 22, C(255, 210, 94), 230, 32);
        this.mkLabel('oPvpDesc', '怪物同场 · 可互相攻击\n可快速匹配 · 也可邀好友', 12, COL_MUTED, 230, 42);
        this.mkLabel('oCoopBtn', '开 始 合 作', 16, COL_TEXT, 190, 46);
        this.mkLabel('oPvpBtn', '开 始 对 战', 16, COL_TEXT, 190, 46);
        this.mkLabel('oCoopFriend', '与 好 友 合 作', 13, C(139, 211, 180), 190, 36);
        this.mkLabel('oPvpFriend', '与 好 友 对 战', 13, C(255, 210, 94), 190, 36);
        this.mkLabel('oBack', '返 回 基 地', 15, C(183, 205, 198), 190, 40);
        this.mkLabel('oBoardHead', '双 人 合 作 · 排 行 榜', 14, COL_GOLD_DIM, 430, 22);
        this.mkLabel('oHint', '需要 TapTap 小游戏环境 · 两种模式均可快速匹配或好友房 · 双方需登录 TapTap', 10, C(120, 137, 136), 500, 18);
        this.mkLabel('oToast', '', 14, C(255, 226, 160), 460, 24);
        this.mkLabel('oBoardOpen', '查 看 完 整 排 行 榜', 12, C(171, 219, 255), 190, 30);
        for (let i = 0; i < 5; i++) this.mkLabel('oBoard' + i, '', 11, COL_TEXT, 430, 20);

        // 好友房：创建后把 6 位房号发给好友，好友输入房号加入同一 TapTap 房间
        this.mkLabel('fTitle', '好 友 房', 30, COL_TEXT, 500, 42);
        this.mkLabel('fSub', '', 13, COL_MUTED, 500, 22);
        this.mkLabel('fStatus', '', 13, C(139, 211, 180), 500, 24);
        this.mkLabel('fCode', '', 38, COL_GOLD, 460, 60);
        this.mkLabel('fCreate', '创 建 好 友 房', 18, C(255, 236, 200), 280, 58);
        this.mkLabel('fJoin', '输 入 房 号 加 入', 18, C(171, 219, 255), 280, 50);
        this.mkLabel('fCopy', '复 制 房 号', 16, C(255, 236, 200), 210, 48);
        this.mkLabel('fCancel', '取 消 房 间', 15, C(236, 132, 112), 210, 44);
        this.mkLabel('fBack', '返 回 联 机 大 厅', 15, C(183, 205, 198), 220, 40);
        this.mkLabel('fHint', '好友输入 6 位房号即可加入 · 两种模式都支持', 11, C(120, 137, 136), 500, 20);
        this.mkLabel('fToast', '', 13, C(255, 226, 160), 480, 24);

        // 好友房输入键盘
        this.mkLabel('jTitle', '输 入 好 友 房 号', 28, COL_TEXT, 500, 42);
        this.mkLabel('jSub', '', 13, COL_MUTED, 500, 22);
        this.mkLabel('jCode', '_ _ _ _ _ _', 38, COL_GOLD, 480, 60);
        this.mkLabel('jStatus', '', 13, C(139, 211, 180), 500, 24);
        this.mkLabel('jDel', '删 除', 16, C(236, 132, 112), 100, 54);
        this.mkLabel('jJoin', '加 入', 18, C(255, 236, 200), 100, 54);
        this.mkLabel('jBack', '返 回', 15, C(183, 205, 198), 160, 40);
        for (let i = 0; i < 10; i++) this.mkLabel('jK' + i, String((i + 1) % 10), 24, COL_TEXT, 100, 60);

        this.mkLabel('loading', '正在载入战区资源…', 18, COL_MUTED, 420, 32);
    }

    private allLabelKeys(): string[] {
        return Object.keys(this.labels);
    }

    protected setMode(mode: Mode) {
        if (mode !== 'settings') this.destroyTapInfoButton();
        if (mode !== 'armory') {
            this.armoryDetail = null;
            if (this.armoryPreviewGfx && this.armoryPreviewGfx.node) this.armoryPreviewGfx.node.active = false;
        }
        this.mode = mode;
        if (this.boostMenuOpen) this.boostMenuOpen = false;
        if (mode === 'playing') this.hudFrame = 0;
        const menuKeys = ['mTitle', 'mEnglish', 'mSub', 'mCharHead', 'mMapHead', 'mMetaHead', 'mStart', 'mCoins', 'mStats', 'mPower', 'mProfile', 'mSettings', 'mOnline', 'mArmory', 'mEndless', 'mTrialBtn', 'mNukeBtn', 'mHint', 'mToast'];
        const hudKeys = ['hHp', 'hEnemyHp', 'hTimer', 'hKills', 'hLevel', 'hWeapon', 'hCombo', 'hBoss', 'hBuff', 'hToast', 'hBanner', 'hDash', 'hSwitch', 'hFire', 'hModeBtn', 'hPause'];
        const boostKeys = ['hBoostBtn'];
        const upKeys = ['uTitle', 'uSub'];
        const pauseKeys = ['pTitle', 'pBody', 'pResume', 'pRestart', 'pQuit'];
        const resKeys = ['rTitle', 'rSub', 'rRow0', 'rRow1', 'rRow2', 'rRow3', 'rRow4', 'rRestart', 'rMenu'];
        const reviveKeys = ['vTitle', 'vSub', 'vAd', 'vGive', 'vHint'];
        const settingKeys = ['sTitle', 'sSub', 'sNameHead', 'sNameValue', 'sIdHead', 'sIdValue', 'sPreview', 'sSave', 'sCloud', 'sBoot', 'sBack', 'sHint'];
        const armoryKeys = ['aTitle', 'aCoins', 'aPower', 'aTab0', 'aTab1', 'aTab2', 'aTab3', 'aTab4', 'aTab5', 'aBack', 'aPage', 'aPrev', 'aNext', 'aHint', 'aToast'];
        const endlessKeys = ['eTitle', 'eSub', 'eCharHead', 'eMapHead', 'eBoardHead', 'eOnline', 'eOpen', 'eStart', 'eBack', 'eHint', 'eToast', 'eBoard0', 'eBoard1', 'eBoard2', 'eBoard3', 'eBoard4'];
        const onlineKeys = ['oTitle', 'oSub', 'oStatus', 'oCoopTitle', 'oCoopDesc', 'oPvpTitle', 'oPvpDesc', 'oCoopBtn', 'oPvpBtn', 'oCoopFriend', 'oPvpFriend', 'oBack', 'oBoardHead', 'oBoardOpen', 'oHint', 'oToast', 'oBoard0', 'oBoard1', 'oBoard2', 'oBoard3', 'oBoard4'];
        const friendKeys = ['fTitle', 'fSub', 'fStatus', 'fCode', 'fCreate', 'fJoin', 'fCopy', 'fCancel', 'fBack', 'fHint', 'fToast'];
        const friendJoinKeys = ['jTitle', 'jSub', 'jCode', 'jStatus', 'jDel', 'jJoin', 'jBack'];
        for (let i = 0; i < 10; i++) friendJoinKeys.push('jK' + i);
        const active: string[] = [];
        if (mode === 'loading') active.push('loading');
        if (mode === 'menu') {
            active.push(...menuKeys);
            for (let i = 0; i < 4; i++) active.push('mCharName' + i, 'mCharLine' + i, 'mMetaName' + i, 'mMetaLv' + i, 'mMapName' + i, 'mMapLine' + i);
        }
        if (mode === 'armory') {
            active.push(...armoryKeys);
            for (let i = 0; i < 3; i++) active.push('aName' + i, 'aDesc' + i, 'aStatus' + i, 'aAction' + i);
        }
        if (mode === 'endlessMenu') {
            active.push(...endlessKeys);
            for (let i = 0; i < 6; i++) active.push('eChar' + i, 'eCharSt' + i);
            for (let i = 0; i < 5; i++) active.push('eMap' + i, 'eMapBest' + i);
        }
        if (mode === 'onlineMenu') active.push(...onlineKeys);
        if (mode === 'friendRoom') active.push(...friendKeys);
        if (mode === 'friendJoin') active.push(...friendJoinKeys);
        if (mode === 'playing') active.push(...hudKeys, ...boostKeys);
        if (mode === 'paused') active.push(...hudKeys, ...pauseKeys);
        if (mode === 'revive') active.push(...reviveKeys);
        if (mode === 'settings') active.push(...settingKeys);
        if (mode === 'upgrade') {
            active.push(...hudKeys, ...upKeys);
            for (let i = 0; i < 3; i++) active.push('uIcon' + i, 'uName' + i, 'uDesc' + i, 'uLv' + i);
        }
        if (mode === 'result') active.push(...resKeys);
        for (const k of this.allLabelKeys()) {
            const l = this.labels[k];
            if (l) l.node.active = active.indexOf(k) >= 0;
        }
        if (mode === 'paused' && this.onlineStarted) {
            const restart = this.labels['pRestart'];
            if (restart) restart.node.active = false;
        }
        if (mode !== 'playing') {
            this.text('hFireBoost', '');
            this.text('hGhostBoost', '');
        }
        for (const b of this.menuBusts) b.active = mode === 'menu' && this.ready;
        this.playerNode.active = mode !== 'menu' && mode !== 'loading' && mode !== 'armory' && mode !== 'endlessMenu' && mode !== 'onlineMenu' && mode !== 'friendRoom' && mode !== 'friendJoin' && mode !== 'settings';
        if (this.remotePlayerNode) this.remotePlayerNode.active = mode === 'playing' && this.onlineStarted;
    }

    // ------------------------------------------------------------ assets
    private loadAssets() {
        // All 76 sprites are packed into two atlases at build time, so the runtime
        // only downloads two images + two small JSON maps instead of 76 PNGs.
        this.bootMark('assets_load_start');
        let pending = 2;
        let finished = false;
        const finish = () => {
            if (finished) return;
            finished = true;
            this.assetsLoadedSprite = true;
            this.bootMark('atlases_loaded');
            this.checkLoaded();
        };
        const done = () => {
            pending--;
            if (pending > 0) return;
            finish();
        };
        this.loadAtlas('sprites_atlas/atlas', 'sprites_atlas/atlas_data', () => { this.bootMark('sprite_atlas_loaded'); done(); });
        this.loadAtlas('sprites_atlas/ground_atlas', 'sprites_atlas/ground_atlas_data', () => { this.bootMark('ground_atlas_loaded'); done(); });
        // A TapTap runtime can report an atlas load that never invokes its
        // callback (older WebView/JSCore combinations). Never leave the player
        // on the loading screen forever: enter the menu with whatever loaded.
        setTimeout(() => {
            if (!this.ready && !finished) {
                this.bootMark('atlas_timeout');
                console.warn('atlas load timeout, entering safe menu');
                finish();
            }
        }, 9000);
    }

    private loadAtlas(imagePath: string, dataPath: string, done: () => void) {
        resources.load(imagePath, ImageAsset, (err, img) => {
            if (err || !img) {
                console.warn('atlas image load failed', imagePath, err);
                done();
                return;
            }
            resources.load(dataPath, JsonAsset, (err2, jsonAsset) => {
                if (err2 || !jsonAsset) {
                    console.warn('atlas data load failed', dataPath, err2);
                    done();
                    return;
                }
                const data: any = (jsonAsset as JsonAsset).json;
                const tex = new Texture2D();
                tex.image = img;
                tex.setFilters(Texture2D.Filter.NEAREST, Texture2D.Filter.NEAREST);
                for (const key of Object.keys(data.frames || {})) {
                    const f = data.frames[key];
                    const frame = new SpriteFrame();
                    frame.name = key;
                    frame.texture = tex;
                    frame.setRect(new Rect(f.x, f.y, f.w, f.h));
                    frame.setOriginalSize(new Size(f.w, f.h));
                    frame.setOffset(new Vec2(0, 0));
                    frame.packable = false;
                    this.frameMap[key] = frame;
                }
                done();
            });
        });
    }

    private requestAudio(name: string, done?: (clip: AudioClip | null) => void) {
        if (!name || this.audioMissing[name]) {
            if (done) done(null);
            return;
        }
        const cached = this.audioMap[name];
        if (cached) {
            if (done) done(cached);
            return;
        }
        if (done) {
            if (!this.audioPending[name]) this.audioPending[name] = [];
            this.audioPending[name].push(done);
        }
        if (this.audioLoading[name]) return;
        this.audioLoading[name] = true;
        resources.load('audio/' + name, AudioClip, (err, clip) => {
            this.audioLoading[name] = false;
            const ok = (!err && clip) ? clip : null;
            if (ok) {
                this.audioMap[name] = ok;
            } else {
                this.audioMissing[name] = true;
                console.warn('audio load failed', name, err);
            }
            const callbacks = this.audioPending[name] || [];
            delete this.audioPending[name];
            for (const fn of callbacks) fn(ok);
        });
    }

    private releaseBgmCache(active: string) {
        for (const key of Object.keys(this.audioMap)) {
            if (!key.startsWith('bgm_') || key === 'bgm_menu' || key === active) continue;
            delete this.audioMap[key];
            try { resources.release('audio/' + key); } catch (e) { /* ignore */ }
        }
    }

    private loadAudio() {
        if (this.assetsLoadedAudio) return;
        this.assetsLoadedAudio = true;
        // Only the menu track is needed before the first run. Map tracks and
        // the long tail of SFX stay on disk until they are actually used; the
        // old loadDir('audio') decoded every track during the first touch and
        // kept all of them resident for the whole session.
        this.requestAudio(this.currentBgmName(), (clip) => {
            if (clip && this.audioReady && (this.mode === 'menu' || this.mode === 'playing')) {
                this.playBgm(this.currentBgmName());
            }
        });
        for (const n of ['ui_click', 'ui_confirm', 'levelup', 'pickup', 'hit', 'crit']) {
            this.requestAudio(n);
        }
    }

    private assetsLoadedSprite = false;
    private assetsLoadedAudio = false;

    private checkLoaded() {
        if (this.assetsLoadedSprite && !this.ready) {
            this.ready = true;
            this.bootMark('menu_build_start');
            this.buildMenuBusts();
            this.enterMenu();
            this.bootMark('menu_ready');
        } else if (this.ready && this.assetsLoadedAudio && (this.mode === 'menu' || this.mode === 'playing')) {
            // Audio decode can lag behind the visual boot; start/resume music as soon as clips are ready.
            this.playBgm(this.currentBgmName());
        }
    }

    private charFrame(id: string) {
        const ch = CHARS.find(c => c.id === id) || CHARS[0];
        const skin = this.skinDef(this.save.charSkin);
        if (skin && skin.target === 'char' && skin.owner === id && this.isSkinOwned(skin.id) && skin.frame) return skin.frame;
        return ch.frame || 'player_0';
    }

    protected playerScale() {
        const ch = CHARS[this.charIndex()];
        return 1.5 * (ch.scale || 1);
    }

    private buildMenuBusts() {
        for (let i = 0; i < CHARS.length; i++) {
            const n = this.node2('Bust_' + CHARS[i].id, this.menuBustLayer);
            const ut = n.addComponent(UITransform); ut.setContentSize(48, 48);
            const g = n.addComponent(Graphics);
            n.addComponent(UIOpacity);
            n.active = false;
            this.menuBusts.push(n);
            this.menuBustGfx.push(g);
        }
    }

    private enterMenu() {
        this.clearRun();
        this.playerNode.active = false;
        this.rebuildWorld(this.mapId);
        this.camX = 0; this.camY = 0;
        this.world.setPosition(0, 0, 0);
        this.setMode('menu');
        this.refreshMenu();
        // Cloud save is initialized on demand from settings/online; the menu
        // must not wait for TapTap login or cloud bootstrap.
        this.unlockAudio();
        this.playBgm('bgm_menu');
    }

    // ------------------------------------------------------------ save
    private loadSave() {
        try {
            const raw = sys.localStorage.getItem('zero_frontier_cocos_save');
            if (raw) {
                this.hadLocalSave = true;
                const d = JSON.parse(raw);
                const chars = Array.isArray(d.owned_chars) ? d.owned_chars.map(String) : [];
                const maps = Array.isArray(d.owned_maps) ? d.owned_maps.map(String) : [];
                const weapons = Array.isArray(d.owned_weapons) ? d.owned_weapons.map(String) : [];
                const skins = Array.isArray(d.owned_skins) ? d.owned_skins.map(String) : [];
                const selectedChar = CHARS.some(c => c.id === d.character) ? d.character : 'ranger';
                const selectedMap = MAPS.some(m => m.id === d.map) ? d.map : 'wasteland';
                const selectedWeapon = WEAPONS.some(w => w.id === d.weapon) ? d.weapon : 'pistol';
                const legacyOwned = !Array.isArray(d.owned_chars) && !Array.isArray(d.owned_maps) && !Array.isArray(d.owned_weapons);
                if (legacyOwned) {
                    // Old saves only stored the selected loadout, so preserve it on upgrade.
                    if (chars.indexOf(selectedChar) < 0) chars.push(selectedChar);
                    if (maps.indexOf(selectedMap) < 0) maps.push(selectedMap);
                    if (weapons.indexOf(selectedWeapon) < 0) weapons.push(selectedWeapon);
                }
                const profileName = typeof d.profile_name === 'string' && d.profile_name.trim() ? d.profile_name.trim().slice(0, 12) : '幸存者';
                const profileId = typeof d.profile_id === 'string' && d.profile_id.trim() ? d.profile_id.trim().slice(0, 14) : 'ZF-0001';
                const tapName = typeof d.tap_name === 'string' ? d.tap_name.trim().slice(0, 24) : '';
                const tapId = typeof d.tap_id === 'string' ? d.tap_id.trim().slice(0, 64) : '';
                const controlMode: 'auto' | 'manual' = d.control_mode === 'manual' ? 'manual' : 'auto';
                const nukeNextRun = !!d.nuke_next_run;
                this.save = {
                    coins: Math.max(0, Number(d.coins) || 0),
                    bestTime: Math.max(0, Number(d.best_time) || 0),
                    totalKills: Math.max(0, Number(d.total_kills) || 0),
                    runs: Math.max(0, Number(d.runs) || 0),
                    wins: Math.max(0, Number(d.wins) || 0),
                    character: selectedChar,
                    map: selectedMap,
                    weapon: selectedWeapon,
                    ownedChars: chars.length ? Array.from(new Set(chars)) : ['ranger'],
                    ownedMaps: maps.length ? Array.from(new Set(maps)) : ['wasteland'],
                    ownedWeapons: weapons.length ? Array.from(new Set(weapons)) : ['pistol'],
                    ownedSkins: Array.from(new Set(skins)),
                    charSkin: typeof d.char_skin === 'string' ? d.char_skin : '',
                    weaponSkin: typeof d.weapon_skin === 'string' ? d.weapon_skin : '',
                    adProgress: d.ad_progress && typeof d.ad_progress === 'object' ? d.ad_progress : {},
                    trialUntil: Math.max(0, Number(d.trial_until) || 0),
                    nukeNextRun,
                    profileName, profileId,
                    tapName, tapId,
                    controlMode,
                    endlessTimes: (() => {
                        const out: Record<string, EndlessRecord[]> = {};
                        const src = d.endless_times && typeof d.endless_times === 'object' ? d.endless_times : {};
                        for (const key of Object.keys(src)) {
                            if (!Array.isArray(src[key])) continue;
                            const rows: EndlessRecord[] = [];
                            for (const v of src[key]) {
                                if (typeof v === 'number' || typeof v === 'string') {
                                    const t = Math.max(0, Number(v) || 0);
                                    if (t > 0) rows.push({ t, name: '早期幸存者', id: '—' });
                                } else if (v && typeof v === 'object') {
                                    const t = Math.max(0, Number((v as any).t ?? (v as any).time) || 0);
                                    if (t > 0) rows.push({
                                        t,
                                        name: String((v as any).name || '幸存者').slice(0, 12),
                                        id: String((v as any).id || '—').slice(0, 14),
                                    });
                                }
                            }
                            out[key] = rows.sort((a, b) => b.t - a.t).slice(0, 10);
                        }
                        return out;
                    })(),
                    meta: {
                        power: clamp(Number(d.meta?.power) || 0, 0, 6),
                        vitality: clamp(Number(d.meta?.vitality) || 0, 0, 6),
                        training: clamp(Number(d.meta?.training) || 0, 0, 6),
                        crit: clamp(Number(d.meta?.crit) || 0, 0, 6),
                        fireRate: clamp(Number(d.meta?.fireRate) || 0, 0, 6),
                        armor: clamp(Number(d.meta?.armor) || 0, 0, 6),
                    },
                };
            }
        } catch (e) { console.warn('save read failed', e); }
        this.charId = this.save.character;
        this.mapId = this.save.map;
        const wi = WEAPONS.findIndex(w => w.id === this.save.weapon);
        this.weaponIndex = wi >= 0 ? wi : 0;
        this.controlMode = this.save.controlMode;
        this.tapName = this.save.tapName || '';
        this.tapUserId = this.save.tapId || '';
        this.syncMenuScrollToSelection();
    }

    protected menuLimit(kind: 'char' | 'map' | 'meta') {
        const total = kind === 'char' ? CHARS.length : (kind === 'map' ? MAPS.length : META_DEFS.length);
        return Math.max(0, total - 3);
    }

    protected menuStart(kind: 'char' | 'map' | 'meta') {
        return clamp(Math.floor(this.menuScroll[kind]), 0, this.menuLimit(kind));
    }

    private syncMenuScrollToSelection() {
        const ci = Math.max(0, CHARS.findIndex(c => c.id === this.charId));
        const mi = Math.max(0, MAPS.findIndex(m => m.id === this.mapId));
        this.menuScroll.char = clamp(ci - 1, 0, this.menuLimit('char'));
        this.menuScroll.map = clamp(mi - 1, 0, this.menuLimit('map'));
        this.menuScroll.meta = clamp(this.menuScroll.meta, 0, this.menuLimit('meta'));
        this.menuScrollTarget.char = this.menuScroll.char;
        this.menuScrollTarget.map = this.menuScroll.map;
        this.menuScrollTarget.meta = this.menuScroll.meta;
    }

    protected writeSave() {
        try {
            sys.localStorage.setItem('zero_frontier_cocos_save', JSON.stringify({
                coins: this.save.coins, best_time: this.save.bestTime, total_kills: this.save.totalKills,
                runs: this.save.runs, wins: this.save.wins, character: this.save.character,
                map: this.save.map, weapon: this.save.weapon,
                owned_chars: this.save.ownedChars, owned_maps: this.save.ownedMaps,
                owned_weapons: this.save.ownedWeapons, owned_skins: this.save.ownedSkins,
                char_skin: this.save.charSkin, weapon_skin: this.save.weaponSkin,
                ad_progress: this.save.adProgress, trial_until: this.save.trialUntil,
                nuke_next_run: this.save.nukeNextRun,
                profile_name: this.save.profileName, profile_id: this.save.profileId,
                tap_name: this.save.tapName, tap_id: this.save.tapId, control_mode: this.save.controlMode,
                endless_times: this.save.endlessTimes,
                meta: this.save.meta,
            }));
        } catch (e) { console.warn('save write failed', e); }
        if (!this.cloudApplying) this.cloudSyncNow(false);
    }

    // ------------------------------------------------------------ TapTap cloud save
    private cloudApi(): any {
        try { return (globalThis as any).tap; } catch (e) { return null; }
    }

    private cloudFilePath() {
        const api = this.cloudApi();
        const base = api && api.env ? api.env.USER_DATA_PATH : '';
        return base ? (base + '/zero_frontier_cloud.json') : '';
    }

    private cloudSnapshot() {
        try { return sys.localStorage.getItem('zero_frontier_cocos_save') || ''; } catch (e) { return ''; }
    }

    private initTapCloudSave() {
        if (this.cloudInitDone) return;
        const api = this.cloudApi();
        if (!api || typeof api.getCloudSaveManager !== 'function') {
            this.cloudStatus = 'off';
            this.cloudMessage = '本机模式 · 未连接';
            this.updateCloudLabel();
            return;
        }
        try {
            this.cloudManager = api.getCloudSaveManager();
            this.cloudFs = api.getFileSystemManager();
            if (!this.cloudManager || !this.cloudFs || !this.cloudFilePath()) throw new Error('cloud api unavailable');
            this.cloudInitDone = true;
            this.cloudStatus = 'syncing';
            this.cloudMessage = '连接中…';
            this.updateCloudLabel();
            this.restoreTapCloudSave();
        } catch (e) {
            this.cloudStatus = 'error';
            this.cloudMessage = '初始化失败 · 本机存档';
            this.updateCloudLabel();
        }
    }

    private restoreTapCloudSave() {
        if (!this.cloudManager) return;
        this.cloudGetArchiveInfo((has: boolean, failed: boolean) => {
            if (failed) {
                this.cloudStatus = 'error';
                this.cloudMessage = '不可用 · 本机继续';
                this.startCloudTimer();
                this.updateCloudLabel();
                return;
            }
            if (!has) {
                this.cloudStatus = 'ready';
                this.cloudMessage = '未建档 · 首次上传';
                this.cloudLastSnapshot = this.cloudSnapshot();
                this.startCloudTimer();
                this.updateCloudLabel();
                return;
            }
            if (this.hadLocalSave) {
                this.cloudStatus = 'ready';
                this.cloudMessage = '已连接 · 本机优先';
                this.cloudLastSnapshot = this.cloudSnapshot();
                this.startCloudTimer();
                this.updateCloudLabel();
                this.cloudSyncNow(true);
                return;
            }
            this.cloudDownloadArchive((ok: boolean) => {
                this.startCloudTimer();
                if (!ok) {
                    this.cloudStatus = 'error';
                    this.cloudMessage = '恢复失败 · 使用本机';
                    this.updateCloudLabel();
                }
            });
        });
    }

    private cloudGetArchiveInfo(done: (has: boolean, failed: boolean) => void) {
        if (!this.cloudManager) { done(false, true); return; }
        try {
            this.cloudManager.getArchiveList({
                success: (res: any) => {
                    const saves = (res && res.saves) || [];
                    const target = saves.find((s: any) => s && s.name === 'zero_frontier_main');
                    if (target) {
                        this.cloudUuid = String(target.uuid || '');
                        this.cloudFileId = String(target.fileId || '');
                        done(true, false);
                    } else {
                        done(false, false);
                    }
                },
                fail: () => done(false, true),
            });
        } catch (e) { done(false, true); }
    }

    private cloudDownloadArchive(done: (ok: boolean) => void) {
        const path = this.cloudFilePath();
        if (!this.cloudManager || !this.cloudFs || !path) { done(false); return; }
        try {
            this.cloudManager.getArchiveData({
                archiveUUID: this.cloudUuid,
                archiveFileId: this.cloudFileId,
                targetFilePath: path,
                success: (res: any) => {
                    try {
                        const filePath = (res && res.filePath) || path;
                        let content = this.cloudFs.readFileSync(filePath, 'utf8');
                        let raw = content;
                        try {
                            const outer = JSON.parse(content);
                            if (outer && typeof outer.zero_frontier_cocos_save === 'string') raw = outer.zero_frontier_cocos_save;
                        } catch (e) { /* raw save JSON */ }
                        if (!raw || raw.length < 2) throw new Error('empty cloud save');
                        this.cloudApplying = true;
                        sys.localStorage.setItem('zero_frontier_cocos_save', raw);
                        this.hadLocalSave = true;
                        this.loadSave();
                        this.cloudApplying = false;
                        this.cloudLastSnapshot = raw;
                        this.cloudStatus = 'ready';
                        this.cloudMessage = '已恢复至本机';
                        if (this.mode === 'menu') this.refreshMenu();
                        else if (this.mode === 'armory') this.refreshArmory();
                        this.updateCloudLabel();
                        this.playSfx('levelup', 0.8);
                        this.showToast('云存档已恢复 · ' + this.save.profileName, COL_GREEN);
                        done(true);
                    } catch (e) {
                        this.cloudApplying = false;
                        done(false);
                    }
                },
                fail: () => done(false),
            });
        } catch (e) { done(false); }
    }

    private startCloudTimer() {
        if (this.cloudTimer) return;
        this.cloudTimer = setInterval(() => this.cloudSyncNow(false), 180000);
    }

    private cloudSyncNow(force: boolean) {
        if (!this.cloudInitDone || !this.cloudManager || !this.cloudFs || this.cloudSyncing || this.cloudApplying) return;
        const path = this.cloudFilePath();
        const raw = this.cloudSnapshot();
        if (!path || !raw) return;
        const now = Date.now();
        if (!force && now - this.cloudLastUpload < 180000) return;
        if (!force && raw === this.cloudLastSnapshot) return;
        try {
            this.cloudFs.writeFileSync(path, raw, 'utf8');
        } catch (e) {
            this.cloudStatus = 'error';
            this.cloudMessage = '写入失败 · 本机安全';
            this.updateCloudLabel();
            return;
        }
        this.cloudSyncing = true;
        this.cloudStatus = 'syncing';
        this.cloudMessage = '正在同步…';
        this.updateCloudLabel();
        const onOk = (res: any) => {
            this.cloudSyncing = false;
            this.cloudLastUpload = Date.now();
            this.cloudLastSnapshot = raw;
            if (res) {
                if (res.uuid) this.cloudUuid = String(res.uuid);
                if (res.fileId) this.cloudFileId = String(res.fileId);
            }
            this.cloudStatus = 'ready';
            this.cloudMessage = '已同步 · ' + fmtClock(new Date());
            this.updateCloudLabel();
            if (this.mode === 'settings') this.showToast('云存档已同步到 TapTap 云端', COL_GREEN);
        };
        const onFail = () => {
            this.cloudSyncing = false;
            this.cloudStatus = 'error';
            this.cloudMessage = '同步失败 · 本机继续';
            this.updateCloudLabel();
            if (this.mode === 'settings') this.showToast('云存档同步失败 · 本机存档不受影响', COL_MUTED);
        };
        const meta = { name: 'zero_frontier_main', summary: 'ZeroFrontier auto save' };
        if (this.cloudUuid) {
            this.cloudManager.updateArchive({
                archiveUUID: this.cloudUuid,
                archiveMetaData: meta,
                archiveFilePath: path,
                success: onOk,
                fail: onFail,
            });
        } else {
            this.cloudManager.createArchive({
                archiveMetaData: meta,
                archiveFilePath: path,
                success: onOk,
                fail: onFail,
            });
        }
    }

    protected updateCloudLabel() {
        const l = this.label('sCloud');
        if (!l) return;
        l.string = '云存档 · ' + this.cloudMessage + (this.cloudStatus === 'ready' ? '  ·  点击立即同步' : '');
        l.color = this.cloudStatus === 'error' ? C(232, 142, 118)
            : (this.cloudStatus === 'ready' ? C(139, 211, 180) : C(171, 219, 255));
    }

    // ------------------------------------------------------------ menu actions
    protected charIndex() { return Math.max(0, CHARS.findIndex(c => c.id === this.charId)); }
    protected mapIndex() { return Math.max(0, MAPS.findIndex(m => m.id === this.mapId)); }
    protected mapDef(id = this.mapId) { return MAPS.find(m => m.id === id) || MAPS[0]; }

    // ------------------------------------------------------------ meta economy
    protected hasTrial() { return Date.now() < this.save.trialUntil; }
    private trialRemaining() { return Math.max(0, Math.floor((this.save.trialUntil - Date.now()) / 1000)); }
    protected isCharOwned(id: string) { return this.save.ownedChars.indexOf(id) >= 0; }
    protected isMapOwned(id: string) { return this.save.ownedMaps.indexOf(id) >= 0; }
    private isWeaponOwned(id: string) { return this.save.ownedWeapons.indexOf(id) >= 0; }
    private canUseChar(id: string) { return this.isCharOwned(id) || this.hasTrial(); }
    private canUseMap(id: string) { return this.isMapOwned(id) || this.hasTrial(); }
    private canUseWeapon(i: number) {
        if (i < 0 || i >= WEAPONS.length) return false;
        if (WEAPONS[i].kind === 'nuke') return this.nukeTrialRun;
        return this.isWeaponOwned(WEAPONS[i].id) || this.hasTrial();
    }
    private canUseCharForRun(id: string) { return this.runEndless ? this.isCharOwned(id) : this.canUseChar(id); }
    private canUseMapForRun(id: string) { return this.runEndless ? this.isMapOwned(id) : this.canUseMap(id); }
    private canUseWeaponForRun(i: number) {
        if (i < 0 || i >= WEAPONS.length) return false;
        if (WEAPONS[i].kind === 'nuke') return this.nukeTrialRun;
        return this.runEndless ? this.isWeaponOwned(WEAPONS[i].id) : this.canUseWeapon(i);
    }
    private availableWeaponIndexes() {
        const out: number[] = [];
        for (let i = 0; i < WEAPONS.length; i++) if (this.canUseWeaponForRun(i)) out.push(i);
        return out.length ? out : [0];
    }
    protected endlessUnlocked() { return this.save.wins > 0; }
    protected endlessBoard(id = this.endlessMap) { return this.save.endlessTimes[id] || []; }
    private endlessBest(id = this.endlessMap) { const b = this.endlessBoard(id); return b.length ? b[0].t : 0; }
    private recordEndless(id: string, time: number) {
        if (time <= 0) return;
        const list = (this.save.endlessTimes[id] || []).slice();
        list.push({ t: time, name: this.save.profileName || '幸存者', id: this.save.profileId || 'ZF-0001' });
        list.sort((a, b) => b.t - a.t);
        this.save.endlessTimes[id] = list.slice(0, 10);
        this.writeSave();
    }
    protected weaponSlotText() {
        const w = WEAPONS[this.weaponIndex];
        if (w && w.kind === 'nuke') {
            if (this.infiniteNukeTime > 0) return '极速 ' + Math.ceil(this.infiniteNukeTime) + 's · 7发/秒';
            if (this.nukeReload > 0) return '冷却 ' + fmtTime(Math.ceil(this.nukeReload));
            return '就绪 · 3分钟/发';
        }
        const av = this.availableWeaponIndexes();
        return (Math.max(0, av.indexOf(this.weaponIndex)) + 1) + '/' + av.length;
    }
    private isSkinOwned(id: string) { return this.save.ownedSkins.indexOf(id) >= 0; }
    protected skinDef(id: string) { return ALL_SKINS.find(s => s.id === id) || null; }
    protected lookForChar(id = this.charId): CharLook {
        const ch = CHARS.find(c => c.id === id) || CHARS[0];
        const skin = this.skinDef(this.save.charSkin);
        if (id === this.charId && skin && skin.target === 'char' && skin.owner === id && this.isSkinOwned(skin.id) && skin.look) {
            return { ...ch.look, ...skin.look };
        }
        return ch.look;
    }
    private currentCharSkin(): SkinDef | null {
        const s = this.skinDef(this.save.charSkin);
        return s && s.target === 'char' && s.owner === this.charId && this.isSkinOwned(s.id) ? s : null;
    }
    private currentWeaponSkin(): SkinDef | null {
        const s = this.skinDef(this.save.weaponSkin);
        return s && s.target === 'weapon' && s.owner === WEAPONS[this.weaponIndex].id && this.isSkinOwned(s.id) ? s : null;
    }
    private charColor(id = this.charId) {
        const ch = CHARS.find(c => c.id === id);
        if (!ch) return C(255, 255, 255);
        const s = this.skinDef(this.save.charSkin);
        if (id === this.charId && s && s.target === 'char' && s.owner === id && this.isSkinOwned(s.id)) return this.hexColor(s.tint);
        return this.hexColor(ch.tint);
    }
    protected weaponAccentColor(weaponId: string) {
        const skin = this.skinDef(this.save.weaponSkin);
        if (skin && skin.target === 'weapon' && skin.owner === weaponId && this.isSkinOwned(skin.id)) return this.hexColor(skin.tint);
        const w = WEAPONS.find(x => x.id === weaponId);
        return w ? this.hexColor(w.accent) : COL_GOLD;
    }
    private weaponAccentForKind(kind: string) {
        const w = WEAPONS.find(x => x.kind === kind);
        return w ? this.weaponAccentColor(w.id) : COL_GOLD;
    }
    protected weaponFx(weaponId: string) {
        const skin = this.skinDef(this.save.weaponSkin);
        const ownedSkin = skin && skin.target === 'weapon' && skin.owner === weaponId && this.isSkinOwned(skin.id);
        const w = WEAPONS.find(x => x.id === weaponId) || WEAPONS[0];
        if (!ownedSkin || !skin) {
            return {
                core: this.hexColor(w.accent), glow: C(255, 241, 190),
                trail: w.kind === 'rail' ? 5 : (w.kind === 'nuke' ? 8 : (w.kind === 'sniper' ? 3.8 : 2.4)),
                spark: w.kind === 'nuke' ? 10 : 4, ring: w.kind === 'nuke' ? 4 : 2,
                pattern: w.kind + ':base',
            };
        }
        const idx = Math.max(0, WEAPON_SKINS.findIndex(s => s.id === skin.id));
        const secondaries = [
            C(255, 244, 194), C(255, 157, 79), C(121, 236, 255), C(172, 255, 136),
            C(255, 116, 197), C(170, 150, 255), C(255, 220, 90), C(99, 255, 216),
            C(255, 132, 106), C(149, 205, 255), C(236, 255, 146), C(255, 173, 232),
            C(157, 255, 209), C(255, 192, 114), C(192, 174, 255), C(255, 247, 160),
        ];
        return {
            core: this.hexColor(skin.tint),
            glow: secondaries[idx % secondaries.length],
            trail: 2.8 + (idx % 4) * 1.1,
            spark: 5 + (idx % 3),
            ring: 1.9 + (idx % 3) * 0.7,
            pattern: w.kind + ':v' + (idx % 2),
        };
    }
    protected weaponFxForKind(kind: string) {
        const w = WEAPONS.find(x => x.kind === kind);
        return w ? this.weaponFx(w.id) : this.weaponFx(WEAPONS[0].id);
    }
    protected charFxColor(id = this.charId) {
        const skin = this.skinDef(this.save.charSkin);
        if (skin && skin.target === 'char' && skin.owner === id && this.isSkinOwned(skin.id)) {
            const idx = Math.max(0, CHAR_SKINS.findIndex(s => s.id === skin.id));
            const glows = [C(120, 236, 220), C(255, 198, 118), C(176, 215, 255), C(146, 255, 158), C(255, 146, 196), C(194, 160, 255), C(255, 221, 116), C(122, 232, 255), C(255, 184, 136), C(170, 255, 214), C(255, 151, 151), C(208, 181, 255)];
            return glows[idx % glows.length];
        }
        return this.charColor(id);
    }
    protected charPower(id: string) {
        const ch = CHARS.find(c => c.id === id) || CHARS[0];
        const base = ch.power + ch.hp * 0.45 + ch.damage * 90 + ch.speed * 45 + ch.crit * 260 + ch.regen * 55;
        const skin = this.skinDef(this.save.charSkin);
        const bonus = skin && skin.owner === id && this.isSkinOwned(skin.id) ? 30 : 0;
        return Math.round(base + bonus);
    }
    protected weaponPower(id: string) {
        const w = WEAPONS.find(x => x.id === id) || WEAPONS[0];
        const base = w.power + w.damage * 2.2 + w.pellets * 18 + (1 / Math.max(0.05, w.rate)) * 14 + w.pierce * 22 + (w.explosive ? 40 : 0);
        const skin = this.skinDef(this.save.weaponSkin);
        const bonus = skin && skin.owner === id && this.isSkinOwned(skin.id) ? 30 : 0;
        return Math.round(base + bonus);
    }
    private combatPower() {
        const meta = this.save.meta.power + this.save.meta.vitality + this.save.meta.training +
            this.save.meta.crit + this.save.meta.fireRate + this.save.meta.armor;
        return Math.round(
            this.charPower(this.charId) + this.weaponPower(WEAPONS[this.weaponIndex].id) +
            meta * 35 + Math.max(0, this.save.ownedChars.length - 1) * 22 +
            Math.max(0, this.save.ownedWeapons.length - 1) * 25 +
            Math.max(0, this.save.ownedMaps.length - 1) * 15 + this.save.ownedSkins.length * 30
        );
    }
    private metaCost(key: string) {
        const def = META_DEFS.find(m => m.key === key) || META_DEFS[0];
        const lv = clamp(Number((this.save.meta as any)[key]) || 0, 0, def.max);
        return Math.floor(def.cost * Math.pow(1.55, lv));
    }
    private metaMax(key: string) {
        const def = META_DEFS.find(m => m.key === key) || META_DEFS[0];
        return def.max;
    }
    private powerText(v: number) { return v >= 10000 ? (v / 10000).toFixed(1) + 'w' : String(v); }
    private normalizeSelection() {
        if (!this.canUseChar(this.charId)) {
            this.charId = 'ranger'; this.save.character = this.charId;
        }
        if (!this.canUseMap(this.mapId)) {
            this.mapId = 'wasteland'; this.save.map = this.mapId;
        }
        if (!this.canUseWeapon(this.weaponIndex)) {
            this.weaponIndex = 0; this.save.weapon = WEAPONS[0].id;
        }
    }

    private refreshMenu() {
        this.normalizeSelection();
        const ch = CHARS[this.charIndex()];
        const mp = MAPS[this.mapIndex()];
        const w = WEAPONS[this.weaponIndex];
        this.menuCardBase.char = this.menuStart('char');
        this.menuCardBase.map = this.menuStart('map');
        this.menuCardBase.meta = this.menuStart('meta');
        const charStart = this.menuCardBase.char;
        const mapStart = this.menuCardBase.map;
        const metaStart = this.menuCardBase.meta;
        for (let i = 0; i < 4; i++) {
            const ci = charStart + i;
            const c = CHARS[ci];
            if (c) {
                const charAvailable = this.canUseChar(c.id);
                this.text('mCharName' + i, c.name);
                this.text('mCharLine' + i, charAvailable ? c.line1 + '\n' + c.line2 : '未解锁 · ' + c.price + ' 废土币');
                const nameLab = this.label('mCharName' + i);
                if (nameLab) nameLab.color = this.charId === c.id ? COL_GOLD : (charAvailable ? COL_TEXT : COL_MUTED);
                const lineLab = this.label('mCharLine' + i);
                if (lineLab) lineLab.color = charAvailable ? COL_MUTED : C(181, 116, 96);
            } else {
                this.text('mCharName' + i, '');
                this.text('mCharLine' + i, '');
            }
            const mi = metaStart + i;
            const meta = META_DEFS[mi];
            if (meta) {
                const lv = (this.save.meta as any)[meta.key] as number;
                const maxed = lv >= meta.max;
                const cost = this.metaCost(meta.key);
                this.text('mMetaName' + i, meta.name + '  Lv.' + lv + '/' + meta.max);
                this.text('mMetaLv' + i, maxed ? meta.desc + ' · 已满级' : meta.desc + '\n消耗 ' + cost + ' 币');
                const nameLab = this.label('mMetaName' + i);
                if (nameLab) nameLab.color = maxed ? COL_GREEN : COL_TEXT;
            } else {
                this.text('mMetaName' + i, '');
                this.text('mMetaLv' + i, '');
            }
            const mapi = mapStart + i;
            const m = MAPS[mapi];
            if (m) {
                const mapAvailable = this.canUseMap(m.id);
                this.text('mMapName' + i, m.name);
                this.text('mMapLine' + i, mapAvailable ? m.line : '未解锁 · ' + m.price + ' 币');
                const nameLab = this.label('mMapName' + i);
                if (nameLab) nameLab.color = this.mapId === m.id ? COL_GOLD : (mapAvailable ? COL_TEXT : COL_MUTED);
                const lineLab = this.label('mMapLine' + i);
                if (lineLab) lineLab.color = mapAvailable ? COL_MUTED : C(181, 116, 96);
            } else {
                this.text('mMapName' + i, '');
                this.text('mMapLine' + i, '');
            }
        }
        this.text('mCoins', '废土币  ' + this.save.coins);
        this.text('mStats', '最佳 ' + fmtTime(this.save.bestTime) + ' · 通关 ' + this.save.wins + '/' + this.save.runs);
        this.text('mProfile', this.save.profileName + '  ·  ID ' + this.save.profileId);
        this.text('mPower', '战力 ' + this.powerText(this.combatPower()));
        this.text('mSub', '当前武器 · ' + w.name + '   ·   自动锁敌 · 坚守 10 分钟');
        this.text('mTrialBtn', this.hasTrial() ? '畅玩 ' + fmtTime(this.trialRemaining()) : '广告 +10分');
        const trialLabel = this.label('mTrialBtn');
        if (trialLabel) trialLabel.color = this.hasTrial() ? COL_GREEN : C(139, 211, 180);
        this.text('mNukeBtn', this.save.nukeNextRun ? '核弹已备' : '获取核弹');
        const nukeLabel = this.label('mNukeBtn');
        if (nukeLabel) nukeLabel.color = this.save.nukeNextRun ? C(139, 211, 180) : C(255, 210, 94);
        this.text('mEndless', this.endlessUnlocked() ? '无 尽 模 式' : '无尽模式 · 未解锁');
        const endlessLabel = this.label('mEndless');
        if (endlessLabel) endlessLabel.color = this.endlessUnlocked() ? C(232, 176, 98) : COL_MUTED;
        for (let i = 0; i < this.menuBusts.length; i++) {
            const node = this.menuBusts[i];
            const c = CHARS[i];
            if (!c || i < charStart || i >= charStart + 4) { node.active = false; continue; }
            node.active = this.mode === 'menu';
            const gfx = this.menuBustGfx[i];
            if (gfx) this.drawCharacterModel(gfx, this.lookForChar(c.id));
            const owned = this.canUseChar(c.id);
            const opacity = node.getComponent(UIOpacity);
            if (opacity) opacity.opacity = owned ? 255 : 120;
            const look = this.lookForChar(c.id);
            const longCoat = look.coat === 'trench' || look.coat === 'parka' || look.coat === 'hazmat' || look.coat === 'robe' || look.coat === 'wrap' || look.coat === 'spectral';
            const s = (this.charId === c.id ? 1.76 : 1.70) * (longCoat ? 0.93 : 1);
            node.setScale(s, s, 1);
            node.angle = 0;
        }
        if (mp && this.frameMap[mp.ground]) this.setFrame({ node: this.groundNode, sprite: this.groundSprite, ut: this.groundUt }, this.frameMap[mp.ground]);
        this.text('mCharHead', '作 战 人 员 · 共 ' + CHARS.length + ' 名');
        this.text('mMapHead', '战 区 选 择 · 共 ' + MAPS.length + ' 张');
        this.text('mMetaHead', '基 地 强 化 · 共 ' + META_DEFS.length + ' 项');
    }

    private selectCharacter(id: string) {
        if (!this.canUseChar(id)) {
            const c = CHARS.find(x => x.id === id);
            this.openArmory('char');
            this.showToast('未解锁 · ' + (c ? c.name + ' 需要 ' + c.price + ' 废土币' : '前往军备库解锁'), COL_GOLD);
            if (this.mode === 'armory') this.refreshArmory();
            return;
        }
        if (this.charId === id) return;
        this.charId = id; this.save.character = id; this.writeSave();
        const ci = CHARS.findIndex(c => c.id === id);
        if (ci >= 0) { this.menuScroll.char = clamp(ci - 1, 0, this.menuLimit('char')); this.menuScrollTarget.char = this.menuScroll.char; }
        this.playSfx('ui_click', 0.6);
        this.refreshMenu();
    }

    private selectMap(id: string) {
        if (!this.canUseMap(id)) {
            const m = MAPS.find(x => x.id === id);
            this.openArmory('map');
            this.showToast('未解锁 · ' + (m ? m.name + ' 需要 ' + m.price + ' 废土币' : '前往军备库解锁'), COL_GOLD);
            if (this.mode === 'armory') this.refreshArmory();
            return;
        }
        if (this.mapId === id) return;
        this.mapId = id; this.save.map = id; this.writeSave();
        const mi = MAPS.findIndex(m => m.id === id);
        if (mi >= 0) { this.menuScroll.map = clamp(mi - 1, 0, this.menuLimit('map')); this.menuScrollTarget.map = this.menuScroll.map; }
        this.playSfx('ui_click', 0.6);
        this.rebuildWorld(id);
        this.refreshMenu();
    }

    private buyMeta(i: number) {
        const m = META_DEFS[i];
        if (!m) return;
        const lv = (this.save.meta as any)[m.key] as number;
        if (lv >= m.max) { this.showToast('该强化已经满级', COL_GOLD); return; }
        const cost = this.metaCost(m.key);
        if (this.save.coins < cost) { this.showToast('废土币不足 · 还需要 ' + (cost - this.save.coins), COL_RED); this.playSfx('ui_click', 0.5); return; }
        this.save.coins -= cost; (this.save.meta as any)[m.key] = lv + 1; this.writeSave();
        this.playSfx('levelup', 0.8);
        if (this.mode === 'armory') this.refreshArmory(); else this.refreshMenu();
        this.showToast(m.name + ' 强化至 Lv.' + (lv + 1), COL_GOLD);
    }

    // ------------------------------------------------------------ armory
    protected armoryItems(): ArmoryItem[] {
        const items: ArmoryItem[] = [];
        if (this.armoryTab === 'char') {
            for (let i = 0; i < CHARS.length; i++) {
                const c = CHARS[i];
                const owned = this.isCharOwned(c.id);
                const trial = !owned && this.hasTrial();
                items.push({
                    kind: 'char', id: c.id, index: i, title: c.name,
                    desc: c.line1 + ' · ' + c.line2,
                    status: owned ? '已拥有 · 战力 ' + this.charPower(c.id) : (trial ? '限时体验中' : '未解锁'),
                    action: owned ? (this.charId === c.id ? '使用中' : '使用') : (trial ? '试用' : c.price + ' 币'),
                    owned, selected: this.charId === c.id, price: c.price, trial,
                });
            }
        } else if (this.armoryTab === 'weapon') {
            for (let i = 0; i < WEAPONS.length; i++) {
                const w = WEAPONS[i];
                const owned = this.isWeaponOwned(w.id);
                const trial = !owned && this.hasTrial();
                const nuke = w.kind === 'nuke';
                const nukePending = nuke && this.save.nukeNextRun;
                items.push({
                    kind: 'weapon', id: w.id, index: i, title: w.name,
                    desc: nuke
                        ? '核弹 · 清小怪 · 精英/BOSS 70% · 每3分钟1发'
                        : '伤害 ' + w.damage + ' · 射速 ' + (1 / w.rate).toFixed(1) + '/秒 · 射程 ' + w.range + (w.pellets > 1 ? ' · ' + w.pellets + '弹丸' : ''),
                    status: nuke
                        ? (nukePending ? '已备至下一局 · 开局就绪 · 可自由切换' : '广告获取 · 下一局携带 · 不立即开局')
                        : (owned ? '已拥有 · 战力 ' + this.weaponPower(w.id) : (trial ? '限时体验中' : '未解锁')),
                    action: nuke ? (nukePending ? '已备下一局' : '看广告获取') : (owned ? (this.weaponIndex === i ? '使用中' : '使用') : (trial ? '试用' : w.price + ' 币')),
                    owned: nuke ? nukePending : owned, selected: this.weaponIndex === i, price: w.price, trial,
                });
            }
        } else if (this.armoryTab === 'map') {
            for (let i = 0; i < MAPS.length; i++) {
                const m = MAPS[i];
                const owned = this.isMapOwned(m.id);
                const trial = !owned && this.hasTrial();
                items.push({
                    kind: 'map', id: m.id, index: i, title: m.name, desc: m.line + ' · 推荐战力 ' + m.powerReq,
                    status: owned ? '已拥有' : (trial ? '限时体验中' : '未解锁'),
                    action: owned ? (this.mapId === m.id ? '使用中' : '使用') : (trial ? '试用' : m.price + ' 币'),
                    owned, selected: this.mapId === m.id, price: m.price, trial,
                });
            }
        } else if (this.armoryTab === 'charSkin' || this.armoryTab === 'weaponSkin') {
            const list = this.armoryTab === 'charSkin' ? CHAR_SKINS : WEAPON_SKINS;
            for (const s of list) {
                const owned = this.isSkinOwned(s.id);
                const progress = Math.min(3, Number(this.save.adProgress[s.id]) || 0);
                const ownerName = s.target === 'char'
                    ? (CHARS.find(c => c.id === s.owner)?.name.split(' · ')[0] || s.owner)
                    : (WEAPONS.find(w => w.id === s.owner)?.name || s.owner);
                const selected = (s.target === 'char' && this.save.charSkin === s.id && this.charId === s.owner) || (s.target === 'weapon' && this.save.weaponSkin === s.id && WEAPONS[this.weaponIndex].id === s.owner);
                items.push({
                    kind: this.armoryTab, id: s.id, index: 0, title: s.name, desc: s.desc,
                    status: (s.target === 'char' ? '人物皮肤' : '弹道特效') + ' · ' + ownerName + (owned ? ' · 已启用' : ' · 广告 ' + progress + '/3'),
                    action: owned ? (selected ? '已装备' : '装备') : '看广告',
                    owned, selected, price: 0, skin: s,
                });
            }
        } else {
            for (let i = 0; i < META_DEFS.length; i++) {
                const m = META_DEFS[i];
                const lv = (this.save.meta as any)[m.key] as number;
                const maxed = lv >= m.max;
                const cost = this.metaCost(m.key);
                items.push({
                    kind: 'base', id: m.key, index: i, title: m.name + '  Lv.' + lv + '/' + m.max,
                    desc: m.desc + ' · 永久生效 · 成本随等级上涨', status: maxed ? '已满级' : '基地强化',
                    action: maxed ? '已满级' : '升级 ' + cost, owned: maxed, selected: false, price: cost,
                });
            }
        }
        return items;
    }

    private armoryPageCount() {
        return Math.max(1, Math.ceil(this.armoryItems().length / 3));
    }

    private flipArmoryPage(dir: number) {
        this.closeArmoryDetail();
        const before = this.armoryPage;
        const after = clamp(before + dir, 0, this.armoryPageCount() - 1);
        this.armoryDragOffset = 0;
        if (after === before) {
            this.armorySlideOffset = 0;
            return false;
        }
        this.armoryPage = after;
        this.armorySlideOffset = dir > 0 ? 34 : -34;
        this.refreshArmory();
        this.playSfx('ui_click', 0.6);
        return true;
    }

    private updateArmory(dt: number) {
        if (this.armoryTouchId < 0 && Math.abs(this.armoryDragOffset) > 0.1) {
            this.armoryDragOffset *= Math.max(0, 1 - dt * 20);
            if (Math.abs(this.armoryDragOffset) < 0.5) this.armoryDragOffset = 0;
        }
        if (Math.abs(this.armorySlideOffset) > 0.1) {
            this.armorySlideOffset *= Math.max(0, 1 - dt * 18);
            if (Math.abs(this.armorySlideOffset) < 0.5) this.armorySlideOffset = 0;
        }
    }

    private refreshArmory() {
        this.normalizeSelection();
        const items = this.armoryItems();
        this.armoryShownItems = items;
        const pages = Math.max(1, Math.ceil(items.length / 3));
        this.armoryPage = clamp(this.armoryPage, 0, pages - 1);
        this.text('aTitle', '军 备 库 · ' + ({ char: '人物', weapon: '枪械', charSkin: '人物装', weaponSkin: '弹道特效', map: '战区', base: '基地' } as Record<string, string>)[this.armoryTab]);
        this.text('aCoins', '废土币 ' + this.save.coins);
        this.text('aPower', '战力 ' + this.powerText(this.combatPower()));
        const tabNames = ['人物', '枪械', '人物装', '弹道特效', '战区', '基地'];
        const tabIds: ArmoryTab[] = ['char', 'weapon', 'charSkin', 'weaponSkin', 'map', 'base'];
        for (let i = 0; i < 6; i++) {
            this.text('aTab' + i, tabNames[i]);
            const l = this.label('aTab' + i);
            if (l) l.color = tabIds[i] === this.armoryTab ? COL_GOLD : COL_MUTED;
        }
        const pageItems = items.slice(this.armoryPage * 3, this.armoryPage * 3 + 3);
        for (let i = 0; i < 3; i++) {
            const it = pageItems[i];
            if (!it) {
                this.text('aName' + i, ''); this.text('aDesc' + i, ''); this.text('aStatus' + i, ''); this.text('aAction' + i, '');
                continue;
            }
            this.text('aName' + i, it.title);
            this.text('aDesc' + i, it.desc);
            this.text('aStatus' + i, it.status);
            this.text('aAction' + i, it.action);
            const nameLabel = this.label('aName' + i);
            const isSkinTab = this.armoryTab === 'charSkin' || this.armoryTab === 'weaponSkin';
            if (nameLabel) nameLabel.color = it.owned ? COL_TEXT : (isSkinTab && it.action === '看广告' ? C(139, 211, 180) : COL_MUTED);
            const actionLabel = this.label('aAction' + i);
            if (actionLabel) actionLabel.color = it.owned ? COL_GOLD : (isSkinTab ? C(139, 211, 180) : (it.trial ? C(139, 211, 180) : COL_GOLD_DIM));
        }
        this.text('aPage', (this.armoryPage + 1) + ' / ' + pages);
        let armoryHint = '点击卡片使用 · 点击右侧按钮购买/升级';
        if (this.hasTrial() && (this.armoryTab === 'char' || this.armoryTab === 'weapon' || this.armoryTab === 'map')) {
            armoryHint = '限时畅玩中 · 点击卡片试用，右侧“试用”不消耗废土币；试用结束后再购买';
        } else if (this.armoryTab === 'char') {
            armoryHint = '点击卡片查看人物详情 · 右侧按钮使用/购买';
        } else if (this.armoryTab === 'weapon') {
            armoryHint = '点击卡片查看枪械详情 · 右侧按钮使用/购买';
        } else if (this.armoryTab === 'charSkin') {
            armoryHint = '点击卡片查看人物装详情 · 右侧按钮装备/看广告';
        } else if (this.armoryTab === 'weaponSkin') {
            armoryHint = '弹道特效：每种枪械独立弹道 / 枪口火光 / 命中反馈 · 广告 3 次启用';
        } else if (this.armoryTab === 'base') {
            armoryHint = '6 项永久强化 · 暴击 / 攻速 / 减伤 · 每级成本按 1.55 倍上涨';
        }
        this.text('aHint', armoryHint + (pages > 1 ? ' · 滑动翻页' : ''));
        this.text('aToast', this.toastTimer > 0 ? this.toastText : '');
        const prev = this.label('aPrev'), next = this.label('aNext');
        if (prev) prev.color = this.armoryPage > 0 ? COL_TEXT : C(70, 80, 78);
        if (next) next.color = this.armoryPage < pages - 1 ? COL_TEXT : C(70, 80, 78);
    }

    private armoryDetailLabelKeys(): string[] {
        return ['aDTitle', 'aDSub', 'aDPreview', 'aDDesc', 'aDStat0', 'aDStat1', 'aDStat2', 'aDStat3', 'aDNote', 'aDAction', 'aDClose'];
    }

    private armoryBaseLabelKeys(): string[] {
        const keys = ['aTitle', 'aCoins', 'aPower', 'aTab0', 'aTab1', 'aTab2', 'aTab3', 'aTab4', 'aTab5', 'aBack', 'aPage', 'aPrev', 'aNext', 'aHint', 'aToast'];
        for (let i = 0; i < 3; i++) keys.push('aName' + i, 'aDesc' + i, 'aStatus' + i, 'aAction' + i);
        return keys;
    }

    protected setArmoryDetailLabelsVisible(visible: boolean) {
        for (const k of this.armoryDetailLabelKeys()) {
            const l = this.label(k);
            if (l) l.node.active = visible;
        }
        // The modal sits above the card layer, so the underlying armory
        // labels must step aside; otherwise card text draws over the panel.
        for (const k of this.armoryBaseLabelKeys()) {
            const l = this.label(k);
            if (l) l.node.active = !visible && this.mode === 'armory';
        }
    }

    private closeArmoryDetail(silent = true) {
        this.armoryDetail = null;
        if (this.armoryDetailGfx && this.armoryDetailGfx.node) {
            this.armoryDetailGfx.clear();
            this.armoryDetailGfx.node.active = false;
        }
        if (this.armoryPreviewGfx && this.armoryPreviewGfx.node) {
            this.armoryPreviewGfx.clear();
            this.armoryPreviewGfx.node.active = false;
        }
        this.setArmoryDetailLabelsVisible(false);
        if (!silent) this.playSfx('ui_click', 0.5);
    }

    private openArmoryDetail(it: ArmoryItem) {
        this.armoryDetail = it;
        this.setArmoryDetailLabelsVisible(true);
        this.playSfx('ui_click', 0.55);
    }

    protected previewSkinLook(s: SkinDef): CharLook {
        const owner = CHARS.find(c => c.id === s.owner);
        return { ...(owner ? owner.look : BASE_CHAR_LOOKS.ranger), ...(s.look || {}) };
    }



    private setArmoryTab(tab: ArmoryTab) {
        this.closeArmoryDetail();
        this.armoryTab = tab; this.armoryPage = 0;
        this.armoryDragOffset = 0; this.armorySlideOffset = 0;
        this.refreshArmory();
        this.playSfx('ui_click', 0.6);
    }

    private openArmory(tab: ArmoryTab = 'char') {
        this.closeArmoryDetail();
        this.armoryTab = tab; this.armoryPage = 0;
        this.armoryTouchId = -1; this.armorySwiped = false;
        this.armoryDragOffset = 0; this.armorySlideOffset = 0;
        this.setMode('armory');
        this.refreshArmory();
        this.playSfx('ui_click', 0.8);
    }

    private closeArmory() {
        this.closeArmoryDetail();
        this.armoryTouchId = -1; this.armorySwiped = false;
        this.armoryDragOffset = 0; this.armorySlideOffset = 0;
        this.setMode('menu');
        this.refreshMenu();
        this.playSfx('ui_click', 0.7);
    }

    private armoryTap(x: number, y: number) {
        if (this.adTimer > 0) return;
        if (this.armoryDetail) {
            const det = this.armoryDetail;
            if (this.inRect({ x, y }, -80, -215, 200, 46)) {
                this.closeArmoryDetail();
                this.armoryAction(det);
                return;
            }
            if (this.inRect({ x, y }, 110, -215, 140, 46)) {
                this.closeArmoryDetail(false);
                return;
            }
            if (this.inRect({ x, y }, 0, -400, 180, 44)) {
                this.closeArmoryDetail(false);
                return;
            }
            if (x < -230 || x > 230 || y < -300 || y > 360) this.closeArmoryDetail(false);
            return;
        }
        if (this.inRect({ x, y }, 0, -400, 180, 44)) { this.closeArmory(); return; }
        if (this.inRect({ x, y }, -150, -330, 46, 46)) { this.flipArmoryPage(-1); return; }
        if (this.inRect({ x, y }, 150, -330, 46, 46)) { this.flipArmoryPage(1); return; }
        if (Math.abs(y - 329) <= 26) {
            const tabIds: ArmoryTab[] = ['char', 'weapon', 'charSkin', 'weaponSkin', 'map', 'base'];
            for (let i = 0; i < 6; i++) if (Math.abs(x - (-210 + i * 84)) <= 41) { this.setArmoryTab(tabIds[i]); return; }
        }
        const items = this.armoryShownItems.length ? this.armoryShownItems : this.armoryItems();
        const shift = this.armorySlideOffset + this.armoryDragOffset;
        for (let i = 0; i < 3; i++) {
            const cy = 218 - i * 130 + shift;
            if (Math.abs(y - cy) > 58) continue;
            const it = items[this.armoryPage * 3 + i];
            if (!it) return;
            if (x > 90) this.armoryAction(it);
            else this.armorySelect(it);
            return;
        }
    }

    private armorySelect(it: ArmoryItem) {
        if (it.kind === 'char' || it.kind === 'weapon' || it.kind === 'charSkin') {
            this.openArmoryDetail(it);
            return;
        }
        if (it.kind === 'map') {
            if (this.canUseMap(it.id)) this.selectMap(it.id); else this.showToast('未解锁 · 先购买或看广告限时畅玩', COL_GOLD);
            this.refreshArmory();
        } else if (it.kind === 'weaponSkin') {
            if (it.owned) this.equipSkin(it.skin!); else this.showToast('该皮肤未解锁 · 看广告 3 次获取', COL_GOLD);
            this.refreshArmory();
        }
    }

    private armoryAction(it: ArmoryItem) {
        if (it.kind === 'char') {
            if (it.owned) { this.selectCharacter(it.id); }
            else if (it.trial) {
                if (this.hasTrial()) this.selectCharacter(it.id);
                else this.rejectExpiredTrial();
            }
            else this.buyChar(it.id);
        } else if (it.kind === 'weapon') {
            if (WEAPONS[it.index] && WEAPONS[it.index].kind === 'nuke') {
                if (this.save.nukeNextRun) {
                    this.showToast('核弹已备至下一局 · 开始行动即可携带并自由切换', C(139, 211, 180));
                    return;
                }
                this.beginAd('nuke', '');
                return;
            }
            if (it.owned || (it.trial && this.hasTrial())) {
                this.weaponIndex = it.index; this.save.weapon = WEAPONS[it.index].id; this.writeSave();
                this.showToast('已装备 · ' + WEAPONS[it.index].name, COL_GOLD);
            } else if (it.trial) this.rejectExpiredTrial();
            else this.buyWeapon(it.index);
        } else if (it.kind === 'map') {
            if (it.owned || (it.trial && this.hasTrial())) this.selectMap(it.id);
            else if (it.trial) this.rejectExpiredTrial();
            else this.buyMap(it.id);
        } else if (it.kind === 'charSkin' || it.kind === 'weaponSkin') {
            if (it.owned) this.equipSkin(it.skin!);
            else this.beginAd('skin', it.id);
        } else if (it.kind === 'base') {
            this.buyMeta(it.index);
        }
        this.refreshArmory();
    }

    private rejectExpiredTrial() {
        this.showToast('试用已结束 · 请重新点击价格按钮购买解锁', COL_GOLD);
        this.refreshArmory();
    }

    // ------------------------------------------------------------ endless mode
    private normalizeEndlessSelection() {
        if (!this.isCharOwned(this.endlessChar)) this.endlessChar = this.save.ownedChars[0] || 'ranger';
        if (!this.isMapOwned(this.endlessMap)) this.endlessMap = this.save.ownedMaps[0] || 'wasteland';
    }

    private openEndless(force = false) {
        if (!force && !this.endlessUnlocked()) {
            this.showToast('先完成任意战区的 10 分钟挑战，才能开启无尽模式', COL_RED);
            this.playSfx('ui_click', 0.5);
            return;
        }
        this.normalizeEndlessSelection();
        this.setMode('endlessMenu');
        this.refreshEndless();
        this.playSfx('ui_click', 0.8);
    }

    private closeEndless() {
        this.setMode('menu');
        this.refreshMenu();
        this.playSfx('ui_click', 0.7);
    }

    private openOnline() {
        this.onlineToast = '';
        this.onlineStatus = '';
        // Establish the mini-game platform session early; online battle connect
        // can reject when tap.login() has never been called in this launch.
        if (!this.tapLoginReady && !this.tapLoginFailed) this.ensureTapLogin();
        this.setMode('onlineMenu');
        this.refreshOnlineBoard();
        this.loadCoopBoard(false);
        this.playSfx('ui_click', 0.8);
    }

    protected closeOnline() {
        this.leaveOnlineRoom();
        this.onlineMatchPending = false;
        this.onlineStarted = false;
        this.onlineKind = '';
        this.onlinePvpSpawn = null;
        this.onlineRoomId = '';
        this.onlinePeerId = '';
        this.friendWaiting = false;
        this.friendRoomCode = '';
        this.friendJoinCode = '';
        this.friendCreatePending = false;
        this.friendJoinPending = false;
        // Co-op uses runEndless internally for its wave pacing. Leaving the
        // online lobby must clear that flag or the menu will reject ad trial
        // with a bogus "endless mode" warning.
        this.runEndless = false;
        if (this.remotePlayerNode) this.remotePlayerNode.active = false;
        this.setMode('menu');
        this.refreshMenu();
        this.playSfx('ui_click', 0.7);
    }

    private refreshEndless() {
        this.normalizeEndlessSelection();
        this.text('eSub', this.endlessUnlocked() ? '已通过 10 分钟挑战 · 每张地图独立生存榜' : '未解锁 · 先通过任意战区 10 分钟挑战');
        this.text('eCharHead', '选 择 人 物 · 仅限已解锁');
        this.text('eMapHead', '选 择 战 区 · 仅限已解锁');
        for (let i = 0; i < 6; i++) {
            const c = CHARS[i];
            const owned = this.isCharOwned(c.id);
            this.text('eChar' + i, c.name);
            this.text('eCharSt' + i, owned ? (this.endlessChar === c.id ? '出战中' : '已解锁') : c.price + ' 币 · 不可试用');
            const lab = this.label('eChar' + i);
            if (lab) lab.color = this.endlessChar === c.id ? COL_GOLD : (owned ? COL_TEXT : COL_MUTED);
            const st = this.label('eCharSt' + i);
            if (st) st.color = this.endlessChar === c.id ? COL_GOLD : (owned ? C(139, 211, 180) : COL_MUTED);
        }
        for (let i = 0; i < 5; i++) {
            const m = MAPS[i];
            const owned = this.isMapOwned(m.id);
            this.text('eMap' + i, m.name);
            const best = this.endlessBest(m.id);
            this.text('eMapBest' + i, owned ? (best > 0 ? '最佳 ' + fmtTime(best) : '暂无纪录') : '未解锁 · ' + m.price + ' 币');
            const lab = this.label('eMap' + i);
            if (lab) lab.color = this.endlessMap === m.id ? COL_GOLD : (owned ? COL_TEXT : COL_MUTED);
            const st = this.label('eMapBest' + i);
            if (st) st.color = owned ? COL_GOLD_DIM : COL_MUTED;
        }
        this.renderLocalBoard();
        this.put('eTitle', 0, 430); this.put('eSub', 0, 394);
        this.put('eCharHead', 0, 356);
        for (let i = 0; i < 6; i++) {
            const cx = ((i % 3) - 1) * 170;
            const cy = i < 3 ? 318 : 256;
            this.put('eChar' + i, cx, cy + 10); this.put('eCharSt' + i, cx, cy - 12);
        }
        this.put('eMapHead', 0, 212);
        for (let i = 0; i < 5; i++) {
            const cx = i < 3 ? (i - 1) * 170 : (i === 3 ? -85 : 85);
            const cy = i < 3 ? 174 : 120;
            this.put('eMap' + i, cx, cy + 8); this.put('eMapBest' + i, cx, cy - 12);
        }
        this.put('eBoardHead', 0, 68);
        for (let i = 0; i < 5; i++) this.put('eBoard' + i, 0, 38 - i * 28);
        this.put('eOnline', 0, -118); this.put('eOpen', 0, -158);
        this.put('eStart', 0, -300); this.put('eBack', 0, -392); this.put('eHint', 0, -446);
        this.put('eToast', 0, -249);
        this.loadOnlineBoard(false);
    }

    // ------------------------------------------------------------ TapTap online leaderboard
























    // Native TapTap online battle may need the mini-game login session before connect.
    // The dashboard says mini games do not need TapTap OAuth, but the runtime still
    // needs tap.login() to establish the platform session.


































    // ------------------------------------------------------------ online prediction
    // The host is the authoritative simulation. Guests only send input, never HP.
    // Both sides render remote players/enemies through interpolation + dead reckoning
    // so a 5 Hz snapshot stream still looks continuous at 60 FPS.



    // Host-authoritative PvE contact for the guest in 1v1. The guest never
    // subtracts its own HP; it only displays the HP value received in snapshots.






    /**
     * Commit local PvP HP and fire the victim-side feedback exactly once per
     * real HP loss. pvp_hit, hp and snap packets may arrive in any order (or one
     * of the lightweight hit packets may be throttled), so every path funnels
     * through this delta check instead of calling pvpHurtFeedback blindly.
     */






    // PvP player bullets are visual objects on the peer. They are not used for
    // local hit detection: the shooter's client remains the authority for hits.
    // Nearest-to-recipient rows survive the 2 KB budget first.




    private endlessTap(x: number, y: number) {
        if (this.adTimer > 0) return;
        if (this.inRect({ x, y }, 0, -392, 180, 40)) { this.closeEndless(); return; }
        if (this.inRect({ x, y }, 0, -300, 304, 66)) {
            if (!this.isCharOwned(this.endlessChar) || !this.isMapOwned(this.endlessMap)) {
                this.showToast('无尽模式只可使用已解锁人物和战区', COL_RED);
                return;
            }
            this.startEndlessRun();
            return;
        }
        if (this.inRect({ x, y }, 0, -158, 236, 38)) { this.openTapLeaderboard(); return; }
        for (let i = 0; i < 6; i++) {
            const cx = ((i % 3) - 1) * 170;
            const cy = i < 3 ? 318 : 256;
            if (Math.abs(x - cx) <= 75 && Math.abs(y - cy) <= 27) {
                const c = CHARS[i];
                if (!this.isCharOwned(c.id)) { this.showToast('未解锁 · 无尽模式不能使用广告试用', COL_RED); return; }
                this.endlessChar = c.id;
                this.refreshEndless();
                this.playSfx('ui_click', 0.6);
                return;
            }
        }
        for (let i = 0; i < 5; i++) {
            const cx = i < 3 ? (i - 1) * 170 : (i === 3 ? -85 : 85);
            const cy = i < 3 ? 174 : 120;
            if (Math.abs(x - cx) <= 75 && Math.abs(y - cy) <= 23) {
                const m = MAPS[i];
                if (!this.isMapOwned(m.id)) { this.showToast('未解锁 · 先去军备库购买该战区', COL_RED); return; }
                this.endlessMap = m.id;
                this.refreshEndless();
                this.playSfx('ui_click', 0.6);
                return;
            }
        }
    }

    private startEndlessRun() {
        if (!this.endlessUnlocked()) {
            this.showToast('先完成任意战区的 10 分钟挑战', COL_RED);
            this.closeEndless();
            return;
        }
        this.charId = this.endlessChar;
        this.mapId = this.endlessMap;
        this.save.character = this.charId;
        this.save.map = this.mapId;
        this.writeSave();
        this.startRun(true);
    }

    private buyChar(id: string) {
        const char = CHARS.find(c => c.id === id);
        if (!char) return;
        if (this.hasTrial()) { this.showToast('限时畅玩中 · 不消耗废土币购买，试用结束后再解锁', COL_GOLD); if (this.mode === 'armory') this.refreshArmory(); return; }
        if (this.save.coins < char.price) { this.showToast('废土币不足 · 还需要 ' + (char.price - this.save.coins), COL_RED); return; }
        this.save.coins -= char.price;
        if (this.save.ownedChars.indexOf(id) < 0) this.save.ownedChars.push(id);
        this.charId = id; this.save.character = id; this.writeSave();
        this.playSfx('levelup', 1.0);
        this.showToast('已解锁并装备 · ' + char.name, COL_GOLD);
        this.refreshArmory();
    }

    private buyWeapon(index: number) {
        const w = WEAPONS[index];
        if (!w) return;
        if (this.hasTrial()) { this.showToast('限时畅玩中 · 不消耗废土币购买，试用结束后再解锁', COL_GOLD); if (this.mode === 'armory') this.refreshArmory(); return; }
        if (this.save.coins < w.price) { this.showToast('废土币不足 · 还需要 ' + (w.price - this.save.coins), COL_RED); return; }
        this.save.coins -= w.price;
        if (this.save.ownedWeapons.indexOf(w.id) < 0) this.save.ownedWeapons.push(w.id);
        this.weaponIndex = index; this.save.weapon = w.id; this.writeSave();
        this.playSfx('levelup', 1.0);
        this.showToast('已解锁并装备 · ' + w.name, COL_GOLD);
        this.refreshArmory();
    }

    private buyMap(id: string) {
        const m = MAPS.find(x => x.id === id);
        if (!m) return;
        if (this.hasTrial()) { this.showToast('限时畅玩中 · 不消耗废土币购买，试用结束后再解锁', COL_GOLD); if (this.mode === 'armory') this.refreshArmory(); return; }
        if (this.save.coins < m.price) { this.showToast('废土币不足 · 还需要 ' + (m.price - this.save.coins), COL_RED); return; }
        this.save.coins -= m.price;
        if (this.save.ownedMaps.indexOf(id) < 0) this.save.ownedMaps.push(id);
        this.mapId = id; this.save.map = id; this.writeSave();
        this.playSfx('levelup', 1.0);
        this.showToast('已解锁战区 · ' + m.name, COL_GOLD);
        this.refreshArmory();
    }

    private equipSkin(skin: SkinDef) {
        if (!this.isSkinOwned(skin.id)) { this.showToast('先看 3 次广告启用该弹道特效', COL_GOLD); return; }
        if (skin.target === 'char') {
            if (!this.canUseChar(skin.owner)) { this.showToast('请先解锁该人物', COL_RED); return; }
            this.charId = skin.owner; this.save.character = skin.owner; this.save.charSkin = skin.id;
        } else {
            const wi = WEAPONS.findIndex(w => w.id === skin.owner);
            if (wi < 0 || !this.canUseWeapon(wi)) { this.showToast('请先解锁该枪械', COL_RED); return; }
            this.weaponIndex = wi; this.save.weapon = skin.owner; this.save.weaponSkin = skin.id;
        }
        this.writeSave();
        this.playSfx('levelup', 0.9);
        this.showToast((skin.target === 'weapon' ? '已启用弹道特效 · ' : '已装备皮肤 · ') + skin.name, COL_GOLD);
        this.refreshArmory();
    }

    // ------------------------------------------------------------ rewarded ads (local preview until ad unit id is configured)
    private beginAd(kind: string, id: string) {
        if ((kind === 'fireBoost' || kind === 'ghostBoost' || kind === 'infiniteNuke') && this.onlineStarted) {
            this.showToast('联机模式禁用神技', COL_RED);
            return;
        }
        if (kind === 'trial' && this.runEndless && this.mode === 'playing') {
            this.showToast('无尽模式不能使用广告畅玩', COL_RED);
            return;
        }
        if (kind === 'nuke' && this.save.nukeNextRun) {
            this.showToast('核弹已备至下一局 · 开始行动即可携带并自由切换', C(139, 211, 180));
            return;
        }
        if (this.adTimer > 0) return;
        this.unlockAudio();
        this.adKind = kind; this.adId = id; this.adReturnMode = this.mode;
        this.adTimer = 3.2;
        if (kind === 'nuke') this.adTitle = '核弹发射装置 · 下一局携带';
        else if (kind === 'trial') this.adTitle = '畅玩时长叠加';
        else if (kind === 'revive') this.adTitle = '复活激励视频';
        else if (kind === 'fireBoost') this.adTitle = '无限火力体验';
        else if (kind === 'ghostBoost') this.adTitle = '鬼影迷踪体验';
        else if (kind === 'infiniteNuke') this.adTitle = '无限核弹 · 极速连发';
        else this.adTitle = '弹道特效解锁进度';
        if (kind === 'nuke') this.adHint = '看完返回基地，不立刻开局；核弹装入下一局，开局后可自由切换；每 3 分钟 1 发';
        else if (kind === 'trial') this.adHint = '看完一次广告，全内容畅玩 +10 分钟（可无限叠加，无尽模式不可用）';
        else if (kind === 'revive') this.adHint = this.runEndless ? '看完广告立即复活 · 无尽模式不限次数' : '看完广告立即复活 · 普通模式每局仅一次';
        else if (kind === 'fireBoost') this.adHint = '看完广告获得 30 秒无限火力 · 攻速拉满；广告完成后 60 秒可再次观看';
        else if (kind === 'ghostBoost') this.adHint = '看完广告获得 30 秒鬼影迷踪 · 瞬移无冷却；广告完成后 60 秒可再次观看';
        else if (kind === 'infiniteNuke') this.adHint = '看完广告获得 10 秒极速无限核弹 · 自动索敌 7 发/秒；广告完成后 120 秒可再次观看；联机不可用';
        else this.adHint = '看完一次广告，该弹道特效进度 +1；累计 3 次启用';
        this.text('adTitle', this.adTitle);
        this.text('adTime', '3');
        this.text('adHint', this.adHint);
        this.setAdLabels(true);
        this.playSfx('ui_confirm', 0.8);
    }

    private finishAd() {
        const kind = this.adKind, id = this.adId;
        this.adTimer = 0; this.adKind = ''; this.adId = '';
        this.clearAdOverlay();
        if (kind === 'fireBoost') {
            this.fireBoostTime = 30;
            this.fireBoostCd = 60;
            this.showBanner('无限火力 · 攻速拉满 30秒', COL_GOLD);
            this.showToast('无限火力生效 · 广告完成后 60 秒可再次观看', COL_GOLD);
            this.playSfx('levelup', 0.9);
            return;
        }
        if (kind === 'ghostBoost') {
            this.ghostBoostTime = 30;
            this.ghostBoostCd = 60;
            this.dashCd = 0;
            this.showBanner('鬼影迷踪 · 瞬移无冷却 30秒', C(126, 220, 255));
            this.showToast('鬼影迷踪生效 · 广告完成后 60 秒可再次观看', C(170, 230, 250));
            this.playSfx('levelup', 0.9);
            return;
        }
        if (kind === 'infiniteNuke') {
            this.activateInfiniteNuke();
            return;
        }
        if (kind === 'nuke') {
            this.save.nukeNextRun = true;
            this.writeSave();
            this.showToast('核弹发射装置已装入下一局 · 开始行动后可自由切换', C(255, 210, 94));
        } else if (kind === 'trial') {
            const base = Math.max(Date.now(), this.save.trialUntil);
            this.save.trialUntil = base + 10 * 60 * 1000;
            this.writeSave();
            this.normalizeSelection();
            this.showToast('畅玩时间 +10 分钟 · 累计剩余 ' + fmtTime(this.trialRemaining()), COL_GREEN);
        } else if (kind === 'skin') {
            const skin = this.skinDef(id);
            if (skin) {
                const n = Math.min(3, (Number(this.save.adProgress[id]) || 0) + 1);
                this.save.adProgress[id] = n;
                if (n >= 3 && !this.isSkinOwned(id)) {
                    this.save.ownedSkins.push(id);
                    this.equipSkin(skin);
                    this.showToast('弹道特效已启用 · ' + skin.name, COL_GOLD);
                } else {
                    this.showToast('弹道特效进度 ' + n + '/3 · ' + skin.name, COL_GOLD);
                }
                this.writeSave();
            }
        } else if (kind === 'revive') {
            this.doRevive();
            return;
        }
        if (this.mode === 'armory') this.refreshArmory(); else this.refreshMenu();
        this.playSfx('levelup', 0.8);
    }

    private setAdLabels(on: boolean) {
        const adKeys = ['adTitle', 'adTime', 'adHint'];
        if (on) {
            for (const k of this.allLabelKeys()) {
                const l = this.labels[k];
                if (l) l.node.active = adKeys.indexOf(k) >= 0;
            }
        } else {
            for (const k of adKeys) {
                const l = this.labels[k];
                if (l) l.node.active = false;
            }
            this.setMode(this.mode);
        }
    }

    private clearAdOverlay() {
        if (this.adGfx) this.adGfx.clear();
        this.setAdLabels(false);
    }

    // ------------------------------------------------------------ ad-effect picker
    private setBoostLabels(on: boolean) {
        const keys = ['bmTitle', 'bmSub', 'bmClose', 'bmHint', 'bmName0', 'bmName1', 'bmName2', 'bmState0', 'bmState1', 'bmState2', 'bmDesc0', 'bmDesc1', 'bmDesc2', 'bmBtn0', 'bmBtn1', 'bmBtn2'];
        if (on) {
            for (const k of this.allLabelKeys()) {
                const l = this.labels[k];
                if (l) l.node.active = keys.indexOf(k) >= 0;
            }
        } else {
            for (const k of keys) {
                const l = this.labels[k];
                if (l) l.node.active = false;
            }
            this.setMode(this.mode);
        }
    }

    protected boostReady(kind: string): boolean {
        if (kind === 'fireBoost') return this.fireBoostTime <= 0 && this.fireBoostCd <= 0;
        if (kind === 'ghostBoost') return this.ghostBoostTime <= 0 && this.ghostBoostCd <= 0;
        return this.infiniteNukeTime <= 0 && this.infiniteNukeCd <= 0;
    }

    protected boostStateText(kind: string): string {
        const active = kind === 'fireBoost' ? this.fireBoostTime : (kind === 'ghostBoost' ? this.ghostBoostTime : this.infiniteNukeTime);
        const cd = kind === 'fireBoost' ? this.fireBoostCd : (kind === 'ghostBoost' ? this.ghostBoostCd : this.infiniteNukeCd);
        if (active > 0) return '生效中 · 剩余 ' + Math.ceil(active) + ' 秒';
        if (cd > 0) return '冷却中 · 还需 ' + Math.ceil(cd) + ' 秒';
        return '就绪 · 可看广告解锁';
    }

    private openBoostMenu() {
        if (this.onlineStarted) { this.showToast('联机模式禁用神技', COL_RED); return; }
        if (this.adTimer > 0) return;
        this.boostMenuOpen = true;
        this.setBoostLabels(true);
        this.drawBoostMenu();
        this.playSfx('ui_click', 0.8);
    }

    private closeBoostMenu() {
        if (!this.boostMenuOpen) return;
        this.boostMenuOpen = false;
        if (this.adGfx) this.adGfx.clear();
        this.setBoostLabels(false);
        this.playSfx('ui_click', 0.7);
    }


    private boostMenuTap(p: { x: number; y: number }) {
        if (this.inRect(p, 0, -226, 200, 52)) { this.closeBoostMenu(); return; }
        for (let i = 0; i < 3; i++) {
            const cy = 160 - i * 100;
            if (this.inRect(p, 0, cy, 420, 84)) {
                const kind = i === 0 ? 'fireBoost' : (i === 1 ? 'ghostBoost' : 'infiniteNuke');
                if (!this.boostReady(kind)) {
                    const active = kind === 'fireBoost' ? this.fireBoostTime : (kind === 'ghostBoost' ? this.ghostBoostTime : this.infiniteNukeTime);
                    this.showToast(active > 0 ? '该特效仍在生效，请等待结束后再试' : '该特效冷却中，请稍后再看广告', COL_MUTED);
                    }
                else { this.closeBoostMenu(); this.beginAd(kind, ''); }
                return;
            }
        }
        if (!this.inRect(p, 0, 0, 480, 610)) this.closeBoostMenu();
    }

    private activateInfiniteNuke() {
        if (this.onlineStarted) { this.showToast('联机模式禁用神技', COL_RED); return; }
        const nukeIndex = WEAPONS.findIndex(w => w.kind === 'nuke');
        if (nukeIndex < 0) return;
        if (this.weaponIndex !== nukeIndex) {
            this.infiniteNukePrevWeapon = this.weaponIndex;
            this.infiniteNukeTrialBefore = this.nukeTrialRun;
            this.nukeTrialRun = true;
        } else {
            this.infiniteNukePrevWeapon = -1;
            this.infiniteNukeTrialBefore = false;
        }
        this.infiniteNukeGranted = true;
        this.weaponIndex = nukeIndex;
        this.nukeAmmo = 1;
        this.nukeReload = 0;
        this.infiniteNukeTime = 10;
        this.infiniteNukeCd = 120;
        this.infiniteNukeVolleyTimer = 0;
        this.infiniteNukeSfxCd = 0;
        this.infiniteNukeVolleyShots = 0;
        this.showBanner('无限核弹 · 极速连发 7发/秒', C(255, 214, 112));
        this.showToast('神技启动 · 无限核弹自动索敌，7 发/秒极速连发，持续 10 秒', C(255, 220, 150));
        this.playSfx('levelup', 1.0);
    }

    private revokeInfiniteNuke(): boolean {
        if (!this.infiniteNukeGranted) return false;
        this.infiniteNukeGranted = false;
        const prev = this.infiniteNukePrevWeapon;
        this.infiniteNukePrevWeapon = -1;
        const trialBefore = this.infiniteNukeTrialBefore;
        this.infiniteNukeTrialBefore = false;
        if (prev < 0) {
            // The player already carried the launcher; keep it and leave one
            // normal shell ready so the end of the ad does not delete it.
            this.nukeAmmo = Math.max(1, this.nukeAmmo);
            this.nukeReload = 0;
            return false;
        }
        this.nukeTrialRun = trialBefore;
        this.nukeAmmo = 0;
        this.nukeReload = 0;
        const fallback = this.canUseWeaponForRun(prev) ? prev : WEAPONS.findIndex(w => w.id === 'pistol');
        this.weaponIndex = fallback >= 0 ? fallback : 0;
        return true;
    }


    // ------------------------------------------------------------ world build
    private rebuildWorld(mapId: string) {
        this.mapId = mapId;
        const def = this.mapDef(mapId);
        const frame = this.frameMap[def.ground] || this.frameMap['ground_wasteland'];
        if (frame) {
            this.setFrame({ node: this.groundNode, sprite: this.groundSprite, ut: this.groundUt }, frame);
            this.groundUt.setContentSize(ARENA.w, ARENA.h);
            this.groundNode.setPosition(0, 0, 0);
            this.groundNode.setScale(1, 1, 1);
            this.groundSprite.color = this.hexColor(def.tint);
        }
        this.propLayer.removeAllChildren();
        this.props.length = 0;
        const propNames = def.props && def.props.length ? def.props : ['barrel', 'woodcrate', 'wreck', 'bones', 'tire', 'rubble', 'rock', 'sign', 'bush'];
        const propCount = def.propCount || 56;
        const propColor = this.hexColor(def.propTint || '#ffffff');
        for (let i = 0; i < propCount; i++) {
            let x = ARENA.x + 40 + Math.random() * (ARENA.w - 80);
            let y = ARENA.y + 40 + Math.random() * (ARENA.h - 80);
            if (dist(x, y, 0, 0) < 190) { i--; continue; }
            const fname = propNames[Math.floor(Math.random() * propNames.length)];
            const fr = this.frameMap[fname];
            if (!fr) continue;
            const p: Prop = { x, y, frame: fr, rot: Math.random() < 0.45 ? Math.random() * Math.PI * 2 : 0, scale: 0.85 + Math.random() * 0.5 };
            this.props.push(p);
            const sp = this.makeSprite('Prop_' + i, this.propLayer, fr);
            sp.node.setPosition(x, y, 0);
            sp.node.setScale(1.3 * p.scale, 1.3 * p.scale, 1);
            sp.node.angle = -deg(p.rot);
            sp.sprite.color = C(propColor.r, propColor.g, propColor.b, 245);
        }
        this.obstacleLayer.removeAllChildren();
        this.obstacles.length = 0;
        const obstacleNames = OBSTACLE_PROPS[mapId] || OBSTACLE_PROPS.wasteland;
        const mapIndex = Math.max(0, MAPS.findIndex(m => m.id === mapId));
        let obSeed = (17 + mapIndex * 131) >>> 0;
        const obRnd = () => { obSeed = (obSeed * 1664525 + 1013904223) >>> 0; return obSeed / 4294967296; };
        for (let i = 0; i < 7; i++) {
            const angle = (i / 7) * Math.PI * 2 + mapIndex * 0.55;
            const radius = 300 + (i % 3) * 86 + obRnd() * 34;
            const x = clamp(Math.cos(angle) * radius * 1.10, ARENA.x + 90, ARENA.x + ARENA.w - 90);
            const y = clamp(Math.sin(angle) * radius * 1.45, ARENA.y + 90, ARENA.y + ARENA.h - 90);
            if (dist(x, y, 0, 0) < 190) continue;
            const fname = obstacleNames[i % obstacleNames.length];
            const fr = this.frameMap[fname];
            if (!fr) continue;
            const w = 96 + obRnd() * 56;
            const h = clamp(w * fr.rect.height / Math.max(1, fr.rect.width), 58, 104);
            const node = this.makeSprite('Obstacle_' + i, this.obstacleLayer, fr);
            const sx = w / Math.max(1, fr.rect.width);
            const sy = h / Math.max(1, fr.rect.height);
            node.node.setPosition(x, y, 0);
            node.node.setScale(sx, sy, 1);
            node.sprite.color = C(propColor.r, propColor.g, propColor.b, 252);
            const obstacle: Obstacle = { x, y, w, h, node: node.node, kind: fname };
            this.obstacles.push(obstacle);
            this.shadowGfx.fillColor = C(0, 0, 0, 55);
            this.shadowGfx.ellipse(x, y - h * 0.36, w * 0.48, h * 0.20);
            this.shadowGfx.fill();
        }
        this.mapDustColor = this.hexColor(def.dust || '#c4bc98');
        this.dusts.length = 0;
        for (let i = 0; i < 44; i++) {
            this.dusts.push({ x: ARENA.x + Math.random() * ARENA.w, y: ARENA.y + Math.random() * ARENA.h, phase: Math.random() * Math.PI * 2 });
        }
        for (const ch of CHARS) {
            if (this.frameMap[ch.id + '_0']) {
                // Character models are drawn procedurally from their look definitions.
            }
        }
        this.refreshPlayerModel();
    }

    private applyLoadout() {
        const ch = CHARS[this.charIndex()];
        this.damageMult = ch.damage * (1 + this.save.meta.power * 0.06);
        this.maxHp = ch.hp + this.save.meta.vitality * 12;
        this.playerHp = this.maxHp;
        this.hudHpVisual = this.playerHp;
        this.moveMult = ch.speed * (1 + this.save.meta.training * 0.04);
        this.critChance = 0.06 + ch.crit + this.save.meta.crit * 0.025;
        this.regen = ch.regen;
        this.dashCdMax = Math.max(1.6, ch.dash - this.save.meta.training * 0.02);
        this.fireMult = 1 + this.save.meta.fireRate * 0.04;
        this.rangeMult = 1; this.bulletSpeedMult = 1;
        this.pierceExtra = 0;
        this.armorReduction = Math.min(0.38, (ch.id === 'heavy' ? 0.08 : 0) + this.save.meta.armor * 0.03);
        this.lifesteal = 0; this.magnetRange = 150;
        this.upgradeLevels = {};
    }

    private refreshPlayerModel() {
        if (!this.playerModelGfx) return;
        this.drawCharacterModel(this.playerModelGfx, this.lookForChar(this.charId));
        this.playerUt.setContentSize(48, 48);
        if (this.playerOpacity) this.playerOpacity.opacity = 255;
    }

    private clearRun() {
        for (const e of this.enemies) { e.node.active = false; e.used = false; this.enemyFree.push(e); }
        this.enemies.length = 0;
        this.bossActive = null;
        this.bullets.length = 0; this.enemyBullets.length = 0;
        this.onlineRemoteBullets.length = 0;
        this.orbs.length = 0; this.pickups.length = 0;
        this.particles.length = 0; this.floaters.length = 0; this.pulses.length = 0;
        this.decals.length = 0; this.tracers.length = 0; this.shells.length = 0;
        this.ghosts.length = 0; this.blasts.length = 0; this.shockwaves.length = 0;
        for (const p of this.pickupNodes) p.node.active = false;
        for (const l of this.floaterLabels) l.node.active = false;
        this.decalGfx.clear(); this.pickupGfx.clear(); this.shadowGfx.clear();
        this.fxGfx.clear(); this.reticleGfx.clear();
        this.hitStop = 0; this.shake = 0; this.hurtFlash = 0; this.screenFlash = 0;
        this.buffTimers = {};
        this.onlinePaused = false; this.onlinePauseOwner = ''; this.pauseResumeMode = 'playing';
        this.nukeTrialRun = false; this.nukeAmmo = 0; this.nukeReload = 0;
        this.nukeDetonating = false; this.nukeFlash = 0;
        this.infiniteNukeTime = 0; this.infiniteNukeCd = 0;
        this.infiniteNukeGranted = false; this.infiniteNukePrevWeapon = -1; this.infiniteNukeTrialBefore = false;
        this.infiniteNukeVolleyTimer = 0; this.infiniteNukeSfxCd = 0; this.infiniteNukeVolleyShots = 0;
        this.boostMenuOpen = false;
        this.combo = 0; this.comboTimer = 0; this.bossName = ''; this.ended = false;
        this.toastTimer = 0; this.bannerTimer = 0; this.tutorialTimer = 0;
        this.playerMoving = false;
        this.manualFiring = false; this.manualFireId = -1;
        this.manualAimKnobX = 0; this.manualAimKnobY = 0;
        this.manualAimStartX = 0; this.manualAimStartY = 0;
        this.manualAimTargetAngle = 0; this.manualAimHasDirection = false;
        this.manualAimDragDist = 0;
        if (this.remotePlayerNode) this.remotePlayerNode.active = false;
        this.onlineStarted = false;
        this.onlineResultSent = false;
        this.onlineKind = '';
        this.onlinePvpDamage = 0;
        this.onlinePvpTaken = 0;
        this.onlineSendTimer = 0;
        this.onlineSnapshotTimer = 0;
        this.onlineHitQueue.length = 0;
        this.onlineBulletHitIds.clear();
        this.onlineExitArmedAt = -10;
        this.onlineDmgQueue = 0;
    }

    protected startRun(endless = false, nukeTrial = false, allowNukeCarry = true) {
        this.clearRun();
        this.runEndless = endless;
        const carryNuke = allowNukeCarry && (nukeTrial || this.save.nukeNextRun);
        this.nukeTrialRun = carryNuke;
        this.nukeAmmo = carryNuke ? 1 : 0;
        this.nukeReload = 0;
        if (carryNuke && this.save.nukeNextRun) {
            // The ad reward is consumed exactly when the promised next run begins.
            this.save.nukeNextRun = false;
            this.writeSave();
        }
        this.reviveUsed = false; this.reviveCount = 0;
        // Keep the measured quality tier across runs: resetting it to 1 on every
        // match made low-end phones stutter through the first seconds again.
        this.frameMs = 16.7;
        const md = this.mapDef(this.mapId);
        this.mapHpMult = md.hpMult;
        this.mapDmgMult = md.dmgMult;
        this.applyLoadout();
        this.rebuildWorld(this.mapId);
        this.playerNode.active = true;
        this.px = 0; this.py = 0; this.aimAngle = 0; this.recoil = 0;
        this.controlMode = this.save.controlMode;
        this.manualFiring = false; this.manualFireId = -1;
        this.manualAimKnobX = 0; this.manualAimKnobY = 0;
        this.manualAimStartX = 0; this.manualAimStartY = 0;
        this.manualAimTargetAngle = this.aimAngle; this.manualAimHasDirection = false;
        this.manualAimDragDist = 0;
        this.elapsed = 0; this.spawnTimer = 0; this.shotTimer = 0; this.dashCd = 0; this.invuln = 0;
        this.fireBoostTime = 0; this.fireBoostCd = 0; this.ghostBoostTime = 0; this.ghostBoostCd = 0;
        this.xp = 0; this.xpNext = 30; this.level = 1; this.pendingLevels = 0;
        this.kills = 0; this.coinsEarned = 0; this.combo = 0; this.comboTimer = 0;
        if (!carryNuke && this.save.weapon === 'nuke') this.save.weapon = 'pistol';
        const preferred = carryNuke ? WEAPONS.findIndex(w => w.kind === 'nuke') : WEAPONS.findIndex(w => w.id === this.save.weapon);
        this.weaponIndex = this.canUseWeaponForRun(preferred) ? preferred : 0;
        this.nextWave = 0; this.nextCrate = 75;
        this.nextBuffAt = 22 + Math.random() * 8;
        this.bossNext = 0; this.boss1Done = false; this.boss2Done = false;
        this.tutorialTimer = 0; this.bannerTimer = 2.8;
        this.bannerText = carryNuke ? '核弹已携带 · 每3分钟1发' : (endless ? '无尽生存 · 坚持越久越强' : '行动开始 · 坚守 10 分钟');
        this.bannerColor = carryNuke ? C(255, 210, 94) : COL_GOLD;
        this.joystickActive = false; this.joyX = 0; this.joyY = 0; this.joyKnobX = 0; this.joyKnobY = 0;
        this.camX = 0; this.camY = 0; this.world.setPosition(0, 0, 0);
        this.setMode('playing');
        this.playBgm(this.mapBgmName());
        this.playSfx('ui_confirm', 0.8);
        for (let i = 0; i < (endless ? 2 : 4); i++) this.spawnEnemy();
        this.showBanner(carryNuke ? '核弹已携带 · 每3分钟1发' : (endless ? '无尽生存 · 坚持越久越强' : '行动开始 · 坚守 10 分钟'), carryNuke ? C(255, 210, 94) : COL_GOLD);
    }

    private leaveRun() {
        if (this.onlineStarted || this.onlineKind) {
            this.leaveOnlineRoom();
            this.onlineStarted = false;
            this.onlineKind = '';
            this.toMenu();
            return;
        }
        const wasEndless = this.runEndless;
        if (!wasEndless) { this.toMenu(); return; }
        this.stopBgm();
        this.clearRun();
        this.runEndless = false;
        this.rebuildWorld(this.mapId);
        this.camX = 0; this.camY = 0; this.world.setPosition(0, 0, 0);
        this.setMode('endlessMenu');
        this.refreshEndless();
    }

    private toMenu() {
        this.stopBgm();
        this.clearRun();
        this.runEndless = false;
        this.rebuildWorld(this.mapId);
        this.camX = 0; this.camY = 0; this.world.setPosition(0, 0, 0);
        this.setMode('menu');
        this.refreshMenu();
        this.playBgm('bgm_menu');
    }

    // ------------------------------------------------------------ main update
    update(dt: number) {
        if (!this.bootFrameMarked) {
            this.bootFrameMarked = true;
            this.bootMark('first_update_frame');
        }
        const real = Math.min(dt, 0.05);
        this.uiTime += real;
        if (this.adTimer > 0) {
            this.adTimer -= real;
            this.text('adTime', String(Math.max(0, Math.ceil(this.adTimer))));
            this.drawAdOverlay();
            if (this.adTimer <= 0) this.finishAd();
            return;
        }
        if (this.boostMenuOpen && this.mode === 'playing') {
            this.drawBoostMenu();
            return;
        }
        if (this.mode === 'loading') {
            this.drawLoading();
            return;
        }
        if (this.mode === 'menu') {
            this.menuTime += real;
            this.updateMenu(real);
            this.updateCamera(real, true);
            this.drawMenu();
            return;
        }
        if (this.mode === 'armory') {
            this.menuTime += real;
            this.toastTimer = Math.max(0, this.toastTimer - real);
            this.updateArmory(real);
            this.text('aToast', this.toastTimer > 0 ? this.toastText : '');
            this.drawArmory();
            return;
        }
        if (this.mode === 'endlessMenu') {
            this.menuTime += real;
            this.toastTimer = Math.max(0, this.toastTimer - real);
            this.text('eToast', this.toastTimer > 0 ? this.toastText : '');
            this.drawEndless();
            return;
        }
        if (this.mode === 'onlineMenu') {
            this.menuTime += real;
            this.toastTimer = Math.max(0, this.toastTimer - real);
            this.text('oToast', this.toastTimer > 0 ? this.toastText : '');
            this.drawOnline();
            return;
        }
        if (this.mode === 'friendRoom') {
            this.menuTime += real;
            this.toastTimer = Math.max(0, this.toastTimer - real);
            this.text('fToast', this.toastTimer > 0 ? this.toastText : '');
            this.drawFriendRoom();
            return;
        }
        if (this.mode === 'friendJoin') {
            this.menuTime += real;
            this.toastTimer = Math.max(0, this.toastTimer - real);
            this.text('jToast', this.toastTimer > 0 ? this.toastText : '');
            this.drawFriendJoin();
            return;
        }
        if (this.mode === 'settings') {
            this.drawSettings();
            return;
        }
        if (this.mode === 'revive') {
            if (this.onlineStarted) this.stepGame(real, true);
            this.drawRevive();
            return;
        }
        if (this.mode === 'playing') {
            this.stepGame(real);
        } else if (this.onlineStarted && this.mode === 'upgrade') {
            // The co-op upgrade tray is an overlay, not a game state. Keep the
            // full simulation and normal firing path alive while it is open.
            this.stepGame(real);
        }
        this.drawFrame();
    }

    private stepGame(real: number, background = false) {
        if (this.ended) return;
        if (background && this.onlineStarted) {
            // Revive keeps its idle shield. The upgrade tray no longer uses this
            // path; it runs the normal frame so movement and firing stay live.
            this.invuln = Math.max(this.invuln, 0.35);
            this.joystickActive = false;
            this.joyX = 0; this.joyY = 0;
            this.manualFiring = false;
        }
        this.frameMs = this.frameMs * 0.9 + Math.min(50, real * 1000) * 0.1;
        // More aggressive low-end ladder: a phone that cannot hold 30 FPS drops
        // particle caps, shadows and HUD cadence instead of staying at medium
        // quality and stuttering forever. Recovery is intentionally slow to avoid
        // oscillating between quality levels every other frame.
        if (this.frameMs > 40 && this.fxQuality > 0.24) this.fxQuality = 0.24;
        else if (this.frameMs > 33 && this.fxQuality > 0.38) this.fxQuality = 0.38;
        else if (this.frameMs > 27 && this.fxQuality > 0.58) this.fxQuality = 0.58;
        else if (this.frameMs > 22 && this.fxQuality > 0.78) this.fxQuality = 0.78;
        else if (this.frameMs < 17.5 && this.fxQuality < 1) this.fxQuality = Math.min(1, this.fxQuality + 0.008);
        let sim = real;
        if (this.hitStop > 0) {
            this.hitStop = Math.max(0, this.hitStop - real);
            sim = real * 0.08;
        }
        const guestCoop = this.onlineStarted && this.onlineKind === 'coop' && this.onlineRole === 'guest';
        const guestOnline = this.onlineStarted && this.onlineRole === 'guest';
        const onlinePvp = this.onlineStarted && this.onlineKind === 'pvp';
        this.elapsed += sim;
        this.spawnTimer -= sim;
        this.shotTimer -= sim;
        this.dashCd = Math.max(0, this.dashCd - sim);
        this.dashProgress = this.dashCdMax > 0 ? 1 - this.dashCd / this.dashCdMax : 1;
        this.fireBoostTime = Math.max(0, this.fireBoostTime - sim);
        this.fireBoostCd = Math.max(0, this.fireBoostCd - sim);
        this.ghostBoostTime = Math.max(0, this.ghostBoostTime - sim);
        this.ghostBoostCd = Math.max(0, this.ghostBoostCd - sim);
        const wasInfiniteNuke = this.infiniteNukeTime > 0;
        this.infiniteNukeTime = Math.max(0, this.infiniteNukeTime - sim);
        this.infiniteNukeCd = Math.max(0, this.infiniteNukeCd - sim);
        this.infiniteNukeVolleyTimer = Math.max(0, this.infiniteNukeVolleyTimer - real);
        this.infiniteNukeSfxCd = Math.max(0, this.infiniteNukeSfxCd - real);
        if (wasInfiniteNuke && this.infiniteNukeTime <= 0) {
            const restored = this.revokeInfiniteNuke();
            this.showToast(restored ? '无限核弹结束 · 已恢复原武器' : '无限核弹结束 · 核弹保留', C(180, 196, 188));
            this.playSfx('ui_confirm', 0.7);
            this.refreshHudLabels();
        }
        for (const id of Object.keys(this.buffTimers)) {
            this.buffTimers[id] = Math.max(0, this.buffTimers[id] - sim);
            if (this.buffTimers[id] <= 0) delete this.buffTimers[id];
        }
        if (this.ghostBoostTime > 0) { this.dashCd = 0; this.dashProgress = 1; }
        this.invuln = Math.max(0, this.invuln - sim);
        this.hurtFlash = Math.max(0, this.hurtFlash - real * 2.2);
        this.screenFlash = Math.max(0, this.screenFlash - real);
        this.nukeFlash = Math.max(0, this.nukeFlash - real * 2.4);
        if (this.nukeTrialRun && this.nukeReload > 0) {
            this.nukeReload = Math.max(0, this.nukeReload - real);
            if (this.nukeReload <= 0) {
                this.nukeAmmo = 1;
                this.showToast('核弹装填完成 · 可再次发射', C(255, 210, 94));
                this.showBanner('核弹装填完成', C(255, 210, 94));
                this.playSfx('levelup', 0.9);
                this.haptic(80);
                this.refreshHudLabels();
            }
        }
        this.bannerTimer = Math.max(0, this.bannerTimer - real);
        this.toastTimer = Math.max(0, this.toastTimer - real);
        this.tutorialTimer = Math.max(0, this.tutorialTimer - real);
        this.recoil = Math.max(0, this.recoil - real * 18);

        this.comboTimer -= sim;
        if (this.comboTimer <= 0) this.combo = 0;

        const hpK = 1 - Math.exp(-real * 12);
        this.hudHpVisual += (this.playerHp - this.hudHpVisual) * hpK;
        if (Math.abs(this.playerHp - this.hudHpVisual) < 0.15) this.hudHpVisual = this.playerHp;
        if (this.buffRegen() > 0 && this.playerHp < this.maxHp) this.playerHp = Math.min(this.maxHp, this.playerHp + this.buffRegen() * sim);

        if (this.onlineStarted) this.updateOnlineInterpolation(sim);

        if (!this.onlineStarted && this.elapsed >= TOTAL_TIME && !this.runEndless) { this.finishRun(true); return; }
        if (!guestOnline) {
            if (this.elapsed >= 180 && this.bossNext === 0) { this.bossNext = 1; this.spawnBoss(false); }
            if (this.elapsed >= 420 && this.bossNext === 1 && !this.bossActive) { this.bossNext = 2; this.spawnBoss(true); }
            if (this.nextWave < 5 && this.elapsed >= this.waveTimes[this.nextWave]) { this.triggerWave(this.nextWave); this.nextWave++; }
            if (this.elapsed >= this.nextCrate) {
                this.nextCrate += 90 + Math.random() * 40;
                this.dropPickup('crate', this.px + (Math.random() - 0.5) * 240, this.py + (Math.random() - 0.5) * 240);
            }
            if (this.elapsed >= this.nextBuffAt) {
                this.nextBuffAt += 24 + Math.random() * 10;
                if (this.pickups.filter(p => p.kind === 'buff').length < 3) this.spawnRandomBuff();
            }
            if (this.spawnTimer <= 0) {
                const endlessPush = this.runEndless ? Math.min(0.55, Math.max(0, this.elapsed - 60) * 0.0007) : 0;
                const interval = Math.max(0.12, (this.runEndless ? 1.7 : 1.28) - this.elapsed * 0.0022 - endlessPush);
                this.spawnEnemy();
                if (this.elapsed > 45 && this.enemies.length < (this.elapsed > 150 ? 14 : 10)) this.spawnEnemy();
                this.spawnTimer = interval;
            }
        }

        this.updatePlayer(sim);
        this.updateAim(real);
        // 神技无限核弹 is a 7 shots/s automatic barrage, not just a removed
        // reload. It keeps firing even when the field is momentarily empty so
        // the effect is immediately visible and covers the next spawn.
        if (this.mode === 'playing' && !this.onlineStarted && !background && this.infiniteNukeTime > 0) {
            if (this.infiniteNukeVolleyTimer <= 0) {
                this.infiniteNukeVolleyTimer = 0.14;
                this.fireNukeNow(true, true);
            }
        }
        if (!background) {
            if (this.controlMode === 'auto') {
                if (this.shotTimer <= 0) this.autoFire();
            } else if (this.manualFiring && this.shotTimer <= 0 && WEAPONS[this.weaponIndex].kind !== 'nuke') {
                this.fireAt(this.aimAngle);
            }
        }
        this.updateBullets(sim);
        if (!guestOnline) {
            this.updateEnemies(sim);
            this.updateGuestAuthority(sim);
        } else {
            this.checkGuestContact(sim);
        }
        this.updateOrbs(sim);
        this.updatePickups(sim);
        this.updateEffects(sim);
        this.updateCamera(real, false);
        this.updateOnlineComms(real);

        if (this.bossActive != null) {
            if (!this.bossActive.used || this.enemies.indexOf(this.bossActive) < 0) { this.bossActive = null; this.bossName = ''; }
        }

        this.worldDrawTick++;
        // Extremely slow devices redraw the world every other frame. Simulation
        // still runs every frame, so collisions, hit detection and networking are
        // unaffected; only the expensive Graphics repaint is halved.
        if (this.fxQuality >= 0.28 || (this.worldDrawTick & 1) === 0) this.drawWorldFx();
        this.drawHud();
        // String rebuilding was previously paid every frame. Ten updates per
        // second is still instant for the player, but removes dozens of temporary
        // strings and label layout hits from the low-end frame budget.
        this.hudLabelTimer += real;
        if (this.hudLabelTimer >= 0.10) {
            this.hudLabelTimer = 0;
            this.refreshHudLabels();
        }
    }

    private waveTimes = [45, 110, 240, 360, 480];

    private updateMenu(dt: number) {
        this.toastTimer = Math.max(0, this.toastTimer - dt);
        this.bustPulse = Math.sin(this.menuTime * 2.2);
        const kinds: ('char' | 'map' | 'meta')[] = ['char', 'map', 'meta'];
        let refreshCards = false;
        for (const kind of kinds) {
            const target = this.menuScrollTarget[kind];
            const pos = this.menuScroll[kind];
            if (Math.abs(target - pos) > 0.002) {
                this.menuScroll[kind] = pos + (target - pos) * Math.min(1, dt * 14);
            } else {
                this.menuScroll[kind] = target;
            }
            if (this.menuStart(kind) !== this.menuCardBase[kind]) refreshCards = true;
        }
        if (refreshCards) this.refreshMenu();
        for (let i = 0; i < this.menuBusts.length; i++) {
            const b = this.menuBusts[i];
            if (!b.active) continue;
            const cx = (i - this.menuScroll.char - 1) * MENU_CARD_STEP;
            b.setPosition(cx + Math.sin(this.menuTime * 1.5 + i) * 2, 156 + Math.sin(this.menuTime * 2 + i) * 3, 0);
            b.angle = Math.sin(this.menuTime * 1.8 + i) * 2;
        }
        const menuMap = this.mapDef(this.mapId);
        if (this.frameMap[menuMap.ground]) {
            // Keep the selected map visible behind the menu.
            const fr = this.frameMap[menuMap.ground];
            if (this.groundSprite.spriteFrame !== fr) {
                this.setFrame({ node: this.groundNode, sprite: this.groundSprite, ut: this.groundUt }, fr);
            }
            this.groundSprite.color = this.hexColor(menuMap.tint);
        }
        this.groundUt.setContentSize(ARENA.w, ARENA.h);
        this.text('mTrialBtn', this.hasTrial() ? '畅玩 ' + fmtTime(this.trialRemaining()) + ' +10' : '广告畅玩 +10分');
        const before = this.charId + '/' + this.mapId + '/' + this.weaponIndex;
        this.normalizeSelection();
        if (before !== this.charId + '/' + this.mapId + '/' + this.weaponIndex) this.refreshMenu();
    }
    private bustPulse = 0;

    private updatePlayer(dt: number) {
        let mx = 0, my = 0;
        if (this.joystickActive) { mx = this.joyX; my = this.joyY; }
        else {
            if (this.keys.has(KeyCode.KEY_A)) mx -= 1;
            if (this.keys.has(KeyCode.KEY_D)) mx += 1;
            if (this.keys.has(KeyCode.KEY_S)) my -= 1;
            if (this.keys.has(KeyCode.KEY_W)) my += 1;
            const l = len(mx, my);
            if (l > 1) { mx /= l; my /= l; }
            this.joyKnobX = mx * 30; this.joyKnobY = my * 30;
        }
        const moveLen = len(mx, my);
        this.playerMoving = moveLen > 0.06;
        if (this.playerMoving) {
            const oldX = this.px, oldY = this.py;
            this.px += mx * 180 * this.buffMoveMult() * dt;
            this.py += my * 180 * this.buffMoveMult() * dt;
            this.dashDirX = mx / (moveLen || 1); this.dashDirY = my / (moveLen || 1);
            this.resolvePlayerObstacles(oldX, oldY, false);
        }
        this.px = clamp(this.px, PLAY.x, PLAY.x + PLAY.w);
        this.py = clamp(this.py, PLAY.y, PLAY.y + PLAY.h);
        this.playerNode.setPosition(this.px - Math.cos(this.aimAngle) * this.recoil, this.py - Math.sin(this.aimAngle) * this.recoil, 0);
        const flip = Math.cos(this.aimAngle) >= -0.05 ? 1 : -1;
        const ps = this.playerScale();
        this.playerNode.setScale(ps * flip, ps, 1);
    }

    private resolvePlayerObstacles(oldX: number, oldY: number, dash: boolean) {
        const r = 17;
        for (const o of this.obstacles) {
            const left = o.x - o.w / 2 - r, right = o.x + o.w / 2 + r;
            const bottom = o.y - o.h / 2 - r, top = o.y + o.h / 2 + r;
            if (this.px <= left || this.px >= right || this.py <= bottom || this.py >= top) continue;
            const pushL = this.px - left, pushR = right - this.px;
            const pushB = this.py - bottom, pushT = top - this.py;
            const minPush = Math.min(pushL, pushR, pushB, pushT);
            if (dash) {
                // A dash is a short teleport; hitting a solid object stops it and
                // nudges the player back along the incoming direction.
                const dx = oldX - this.px, dy = oldY - this.py;
                const l = len(dx, dy) || 1;
                this.px += dx / l * 34;
                this.py += dy / l * 34;
                this.spawnRing(this.px, this.py, C(255, 190, 100, 220), 24);
                this.shake = Math.max(this.shake, 0.16);
                this.playSfx('hit', 0.6);
            } else {
                if (minPush === pushL) this.px = left;
                else if (minPush === pushR) this.px = right;
                else if (minPush === pushB) this.py = bottom;
                else this.py = top;
            }
        }
    }

    protected segmentObstacle(ax: number, ay: number, bx: number, by: number): { x: number; y: number; nx: number; ny: number } | null {
        let bestT = 2, bestNx = 0, bestNy = 0, best: Obstacle | null = null;
        const dx = bx - ax, dy = by - ay;
        for (const o of this.obstacles) {
            const minX = o.x - o.w / 2, maxX = o.x + o.w / 2;
            const minY = o.y - o.h / 2, maxY = o.y + o.h / 2;
            let t0 = 0, t1 = 1, nx = 0, ny = 0;
            if (Math.abs(dx) < 0.0001) {
                if (ax < minX || ax > maxX) continue;
            } else {
                let ta = (minX - ax) / dx, tb = (maxX - ax) / dx;
                if (ta > tb) { const tmp = ta; ta = tb; tb = tmp; }
                if (ta > t0) { t0 = ta; nx = dx > 0 ? -1 : 1; ny = 0; }
                if (tb < t1) t1 = tb;
                if (t0 > t1) continue;
            }
            if (Math.abs(dy) < 0.0001) {
                if (ay < minY || ay > maxY) continue;
            } else {
                let ta = (minY - ay) / dy, tb = (maxY - ay) / dy;
                if (ta > tb) { const tmp = ta; ta = tb; tb = tmp; }
                if (ta > t0) { t0 = ta; nx = 0; ny = dy > 0 ? -1 : 1; }
                if (tb < t1) t1 = tb;
                if (t0 > t1) continue;
            }
            if (t0 < 0 || t0 > 1) continue;
            if (t0 < bestT) { bestT = t0; bestNx = nx; bestNy = ny; best = o; }
        }
        if (!best || bestT > 1) return null;
        return { x: ax + dx * bestT, y: ay + dy * bestT, nx: bestNx, ny: bestNy };
    }

    private updateCamera(dt: number, menuMode: boolean) {
        let tx: number, ty: number;
        if (menuMode) {
            tx = Math.sin(this.menuTime * 0.09) * 150;
            ty = Math.cos(this.menuTime * 0.06) * 70;
        } else {
            const frame = view.getFrameSize();
            const aspect = frame.height > 0 ? frame.width / frame.height : W / H;
            const halfH = this.camera ? this.camera.orthoHeight : H / 2;
            const halfW = halfH * aspect;
            // Let the camera overscan a little so the player never sits under the HUD
            // or half-offscreen when standing at the real map edge.
            const overX = 80, overY = 340;
            const minX = ARENA.x + halfW - overX, maxX = ARENA.x + ARENA.w - halfW + overX;
            const minY = ARENA.y + halfH - overY, maxY = ARENA.y + ARENA.h - halfH + overY;
            // Each player owns the camera: co-op and 1v1 both follow the local
            // character only. A teammate leaving the view must not drag the
            // local camera, and the peer's own screen is independent of ours.
            const focusX = this.px, focusY = this.py;
            tx = minX <= maxX ? clamp(focusX, minX, maxX) : ARENA.x + ARENA.w / 2;
            ty = minY <= maxY ? clamp(focusY, minY, maxY) : ARENA.y + ARENA.h / 2;
        }
        const k = Math.min(1, dt * (menuMode ? 2.5 : 9));
        this.camX += (tx - this.camX) * k;
        this.camY += (ty - this.camY) * k;
        let sx = 0, sy = 0;
        if (this.shake > 0.001) {
            const amount = this.shake * this.shake * 18;
            sx = (Math.random() * 2 - 1) * amount;
            sy = (Math.random() * 2 - 1) * amount;
            this.shake = Math.max(0, this.shake - dt * 1.7);
        } else {
            this.shake = Math.max(0, this.shake - dt * 1.7);
        }
        this.world.setPosition(-this.camX + sx, -this.camY + sy, 0);
    }

    protected nearestEnemy(maxDistance: number): Enemy | null {
        let target: Enemy | null = null;
        let best = maxDistance;
        for (const e of this.enemies) {
            if (!e.used) continue;
            const d = Math.max(0, dist(this.px, this.py, e.x, e.y) - e.radius);
            if (d < best) { best = d; target = e; }
        }
        return target;
    }

    private updateAim(dt = 1 / 60) {
        const w = WEAPONS[this.weaponIndex];
        if (this.controlMode === 'manual') {
            // While the fire button is held, the drag stick owns the aim; moving
            // the character must not pull the gun away from the finger direction.
            if (this.manualFiring) {
                if (this.manualAimHasDirection) {
                    // The first drag direction applies instantly (a flick must
                    // never feel laggy); subsequent finger motion is gently
                    // filtered so thumb tremor does not shake the muzzle.
                    const diff = angleDelta(this.manualAimTargetAngle, this.aimAngle);
                    if (Math.abs(diff) < 0.002) this.aimAngle = this.manualAimTargetAngle;
                    else this.aimAngle += diff * (1 - Math.exp(-dt * 28));
                }
                return;
            }
            if (this.playerMoving) this.aimAngle = Math.atan2(this.dashDirY, this.dashDirX);
            return;
        }
        const target = this.nearestEnemy(w.range * this.rangeMult);
        if (target) {
            this.aimAngle = Math.atan2(target.y - this.py, target.x - this.px);
        } else if (this.playerMoving) {
            this.aimAngle = Math.atan2(this.dashDirY, this.dashDirX);
        }
    }

    private toggleControlMode() {
        if (this.mode !== 'playing' || this.ended) return;
        if (this.onlineStarted) { this.showToast('联机模式强制手动瞄准 · 不可切换自动开火', COL_GOLD); return; }
        this.controlMode = this.controlMode === 'auto' ? 'manual' : 'auto';
        this.save.controlMode = this.controlMode;
        this.manualFiring = false;
        this.manualFireId = -1;
        this.manualAimKnobX = 0; this.manualAimKnobY = 0;
        this.manualAimDragDist = 0; this.manualAimHasDirection = false;
        this.manualAimTargetAngle = this.aimAngle;
        this.writeSave();
        this.playSfx('ui_click', 0.85);
        this.haptic(45);
        this.showToast(this.controlMode === 'manual'
            ? '手动模式 · 按住开火键拖动转向 · 轻吸附辅助'
            : '自动模式 · 自动锁定射程内最近敌人', this.controlMode === 'manual' ? C(139, 211, 255) : C(139, 211, 180));
        this.refreshHudLabels();
    }

    private updateManualAimFromTouch(x: number, y: number) {
        // Relative to where the thumb pressed, not to the button's fixed center.
        // A press on the rim is a valid anchor and never becomes an accidental
        // "shoot sideways" input.
        const dx = x - this.manualAimStartX;
        const dy = y - this.manualAimStartY;
        const l = len(dx, dy);
        this.manualAimDragDist = l;
        if (l < 10) {
            this.manualAimKnobX = 0;
            this.manualAimKnobY = 0;
            return;
        }
        const k = Math.min(1, 44 / l);
        this.manualAimKnobX = dx * k;
        this.manualAimKnobY = dy * k;
        const raw = Math.atan2(dy, dx);
        const assisted = this.assistedManualAngle(raw);
        this.manualAimTargetAngle = assisted;
        if (!this.manualAimHasDirection) {
            // First meaningful drag: snap the actual aim immediately. The
            // filtered path only starts once the player is already aiming.
            this.manualAimHasDirection = true;
            this.aimAngle = assisted;
            this.haptic(16);
        }
    }

    protected manualAimAssistTarget(raw: number): Enemy | null {
        const w = WEAPONS[this.weaponIndex];
        if (!w || w.kind === 'nuke') return null;
        const maxRange = w.range * this.rangeMult;
        let best: Enemy | null = null;
        let bestDiff = 0.24; // ~13.7 degrees; wider than this is not "aim assist"
        for (const e of this.enemies) {
            if (!e.used) continue;
            const d = dist(this.px, this.py, e.x, e.y);
            if (d > maxRange + e.radius || d < 1) continue;
            if (this.segmentObstacle(this.px, this.py, e.x, e.y)) continue;
            const aimToEnemy = Math.atan2(e.y - this.py, e.x - this.px);
            const diff = Math.abs(angleDelta(aimToEnemy, raw));
            if (diff < bestDiff) {
                bestDiff = diff;
                best = e;
            }
        }
        return best;
    }

    private assistedManualAngle(raw: number): number {
        const target = this.manualAimAssistTarget(raw);
        if (!target) return raw;
        const aimToEnemy = Math.atan2(target.y - this.py, target.x - this.px);
        const diff = angleDelta(aimToEnemy, raw);
        const d = dist(this.px, this.py, target.x, target.y);
        const maxRange = Math.max(1, WEAPONS[this.weaponIndex].range * this.rangeMult);
        // Gentle magnetism: at most a few degrees, weaker at long range. Once
        // the finger leaves the cone the assist simply disappears, so the
        // player can always drag off a target without fighting the stick.
        const strength = 0.42 * (1 - clamp(d / maxRange, 0, 1) * 0.45);
        return raw + diff * strength;
    }

    private manualFirePress() {
        const upgradeOverlay = this.mode === 'upgrade' && this.onlineStarted;
        if ((this.mode !== 'playing' && !upgradeOverlay) || this.ended) return;
        const w = WEAPONS[this.weaponIndex];
        if (this.controlMode !== 'manual' && w.kind !== 'nuke') return;
        if (w.kind === 'nuke') { this.fireNukeNow(); return; }
        if (this.shotTimer > 0) return;
        this.fireAt(this.aimAngle);
    }

    private autoFire() {
        if (!this.enemies.length) return;
        const w = WEAPONS[this.weaponIndex];
        if (w.kind === 'nuke') return; // nuke is a deliberate manual launch, never auto-fired
        const target = this.nearestEnemy(w.range * this.rangeMult);
        if (!target) return;
        const aim = Math.atan2(target.y - this.py, target.x - this.px);
        this.aimAngle = aim;
        this.fireAt(aim);
    }

    private fireAt(aim: number) {
        const w = WEAPONS[this.weaponIndex];
        if (!w || w.kind === 'nuke') return;
        let raw = w.damage * this.buffDamageMult();
        const crit = Math.random() < this.buffCritChance();
        if (crit) raw *= 2;
        const mx = this.px + Math.cos(aim) * this.gunLenFor(w);
        const my = this.py + Math.sin(aim) * this.gunLenFor(w);
        for (let i = 0; i < w.pellets; i++) {
            let dir = aim;
            if (w.pellets > 1) dir = aim + (Math.random() * 2 - 1) * w.spread;
            else if (w.spread > 0) dir = aim + (Math.random() * 2 - 1) * w.spread;
            this.bullets.push({
                id: this.nextPlayerBulletId++,
                x: mx, y: my, px: mx, py: my, sx: this.px, sy: this.py, fresh: true,
                vx: Math.cos(dir) * w.speed * this.bulletSpeedMult,
                vy: Math.sin(dir) * w.speed * this.bulletSpeedMult,
                damage: raw, life: Math.max(1, w.range * this.rangeMult - 30) / Math.max(1, w.speed) + 0.02,
                crit, explosive: w.explosive, pierce: w.pierce + this.pierceExtra, kind: w.kind, hit: [],
            });
        }
        this.muzzleFlash(mx, my, aim, w);
        if (this.fireBoostTime <= 0 || Math.floor(this.elapsed * 24) % 2 === 0) {
            this.playSfx(w.sfx, w.kind === 'shotgun' || w.kind === 'rocket' ? 1.0 : 0.72);
        }
        this.recoil = w.recoil;
        this.shake = Math.max(this.shake, w.shake);
        this.shotTimer = this.fireBoostTime > 0
            ? Math.max(0.04, w.rate * 0.16)
            : w.rate / Math.max(0.2, this.buffFireMult());
        if (w.kind === 'pistol' || w.kind === 'rifle' || w.kind === 'smg' || w.kind === 'shotgun') this.ejectShell(mx, my, aim);
        if (w.kind === 'sniper' || w.kind === 'rail') {
            const fx = this.weaponFx(w.id);
            this.tracers.push({ ax: mx, ay: my, bx: this.px + Math.cos(aim) * w.range * this.rangeMult, by: this.py + Math.sin(aim) * w.range * this.rangeMult, life: 0.14, maxLife: 0.14, color: fx.glow });
            if (w.kind === 'rail') {
                for (let k = 0; k < 2; k++) this.tracers.push({ ax: mx, ay: my, bx: this.px + Math.cos(aim) * w.range * this.rangeMult, by: this.py + Math.sin(aim) * w.range * this.rangeMult, life: 0.11 + k * 0.03, maxLife: 0.14, color: fx.core });
            }
        }
    }

    private muzzleFlash(x: number, y: number, angle: number, w: WeaponDef, rapid = false) {
        const fx = this.weaponFx(w.id);
        const heavy = w.kind === 'nuke';
        const baseCount = heavy ? (rapid ? 12 : 28) : (w.kind === 'shotgun' ? 13 : (w.kind === 'rail' ? 7 : (w.kind === 'sniper' ? 8 : 4)));
        const n = Math.max(2, Math.round(baseCount * this.fxQuality));
        for (let i = 0; i < n; i++) {
            const a = angle + (Math.random() * 2 - 1) * (heavy ? 1.1 : 0.58);
            const sp = 26 + Math.random() * (heavy ? 190 : (w.kind === 'shotgun' ? 85 : 44));
            this.particles.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 0.10 + Math.random() * 0.08, maxLife: 0.18, color: i % 3 === 0 ? fx.glow : C(fx.core.r, fx.core.g, fx.core.b, 245), size: (heavy ? 4 : 2.2) + Math.random() * (heavy ? 6 : 3.4), drag: 0 });
        }
        this.ghosts.push({ x, y, rot: angle, life: heavy ? 0.2 : 0.1, maxLife: heavy ? 0.2 : 0.1, flash: true });
        this.tracers.push({ ax: x, ay: y, bx: x + Math.cos(angle) * (heavy ? 112 : (w.kind === 'shotgun' ? 64 : 44)), by: y + Math.sin(angle) * (heavy ? 112 : (w.kind === 'shotgun' ? 64 : 44)), life: heavy ? 0.16 : 0.08, maxLife: heavy ? 0.16 : 0.08, color: fx.glow });
        for (let k = 0; k < (heavy ? (rapid ? 2 : 5) : 3); k++) {
            const a = angle + (k - (heavy ? 2 : 1)) * (heavy ? 0.3 : 0.22);
            const len = (heavy ? 42 : 15) + k * (heavy ? 8 : 5);
            this.tracers.push({ ax: x, ay: y, bx: x + Math.cos(a) * len, by: y + Math.sin(a) * len, life: 0.055, maxLife: 0.055, color: fx.glow });
        }
        if (heavy) {
            this.spawnRing(x, y, C(255, 238, 174, 220), 52);
            if (!rapid) this.spawnRing(x, y, C(255, 172, 82, 120), 76);
            this.shake = Math.max(this.shake, rapid ? 0.22 : 0.85);
            this.screenFlash = Math.max(this.screenFlash, rapid ? 0.06 : 0.3);
            this.screenFlashColor = C(255, 210, 120);
            if (!rapid) this.haptic(120);
        } else if (w.kind === 'rail') {
            this.spawnRing(x, y, C(150, 238, 255, 180), 30);
        } else if (w.kind === 'shotgun') {
            this.spawnRing(x, y, C(255, 178, 96, 160), 26);
        }
    }

    private ejectShell(x: number, y: number, angle: number) {
        const side = angle + Math.PI * 0.5;
        this.shells.push({ x, y, vx: Math.cos(side) * (30 + Math.random() * 30), vy: Math.sin(side) * (30 + Math.random() * 30) - 30, rot: 0, spin: (Math.random() * 2 - 1) * 12, life: 0.75 });
    }

    private fireNukeNow(silent = false, force = false): boolean {
        if (this.mode !== 'playing' || this.ended) return false;
        const w = WEAPONS[this.weaponIndex];
        if (!w || w.kind !== 'nuke') return false;
        if (this.onlineStarted && this.onlineKind === 'pvp') {
            if (!silent) this.showToast('1v1 对战禁用核弹发射装置', COL_RED);
            return false;
        }
        const infinite = this.infiniteNukeTime > 0;
        const nukeReloadSec = this.onlineStarted && this.onlineKind === 'coop' ? 300 : (w.reload || 180);
        if (!infinite) {
            if (this.nukeReload > 0) {
                if (!silent) this.showToast('核弹装填中 · 还需 ' + fmtTime(Math.ceil(this.nukeReload)), COL_MUTED);
                return false;
            }
            if (this.nukeAmmo <= 0) {
                if (!silent) this.showToast('核弹已用完 · 等待装填', COL_MUTED);
                return false;
            }
        }
        const target = this.nearestEnemy(w.range * this.rangeMult);
        if (!target && !force) {
            if (!silent) this.showToast('射程内没有目标 · 靠近后再发射', COL_GOLD);
            return false;
        }
        // The 7 shots/s 神技 fires at the nearest target; if the field is empty
        // it keeps firing along the current aim so the barrage stays visible.
        const aim = target
            ? (this.controlMode === 'manual' && !silent ? this.aimAngle : Math.atan2(target.y - this.py, target.x - this.px))
            : this.aimAngle;
        if (silent || this.controlMode !== 'manual') this.aimAngle = aim;
        const mx = this.px + Math.cos(aim) * this.gunLenFor(w);
        const my = this.py + Math.sin(aim) * this.gunLenFor(w);
        this.bullets.push({
            id: this.nextPlayerBulletId++,
            x: mx, y: my, px: mx, py: my, sx: this.px, sy: this.py, fresh: true,
            vx: Math.cos(aim) * w.speed * this.bulletSpeedMult,
            vy: Math.sin(aim) * w.speed * this.bulletSpeedMult,
            damage: w.damage, life: Math.max(1, w.range * this.rangeMult - 20) / Math.max(1, w.speed) + 0.02,
            crit: false, explosive: true, pierce: 0, kind: 'nuke', hit: [],
        });
        if (infinite) this.infiniteNukeVolleyShots++;
        this.nukeAmmo = infinite ? 1 : 0;
        this.nukeReload = infinite ? 0 : Math.max(30, nukeReloadSec);
        // Do not touch shotTimer here: it belongs to regular weapons. Reusing the
        // 180 s nuke cooldown there previously froze every other weapon after a shot.
        this.muzzleFlash(mx, my, aim, w, silent || infinite);
        this.recoil = w.recoil;
        this.shake = Math.max(this.shake, silent ? 0.28 : w.shake);
        this.playSfx(w.sfx, silent ? 0.62 : 1.0);
        if (!silent) {
            if (infinite) {
                this.showBanner('无限核弹 · 极速连发 ' + Math.ceil(this.infiniteNukeTime) + 's', C(255, 214, 112));
                this.showToast('核弹极速连发 · 7发/秒', C(255, 220, 150));
            } else {
                this.showBanner('核弹发射 · 下次 ' + Math.round(nukeReloadSec / 60) + ':00', C(255, 210, 94));
                this.showToast('核弹已发射 · ' + fmtTime(nukeReloadSec) + ' 后可再次发射', C(255, 210, 94));
            }
            this.refreshHudLabels();
            this.haptic(160);
        }
        return true;
    }

    private cycleWeapon() {
        if (this.mode !== 'playing') return;
        const av = this.availableWeaponIndexes();
        if (av.length <= 1) { this.showToast('军备库可解锁更多枪械', COL_GOLD); return; }
        const old = WEAPONS[this.weaponIndex];
        const pos = Math.max(0, av.indexOf(this.weaponIndex));
        this.weaponIndex = av[(pos + 1) % av.length];
        // Nuke cooldown lives in nukeReload only; switching must never inherit it.
        if (old && old.kind === 'nuke') this.shotTimer = 0;
        this.save.weapon = WEAPONS[this.weaponIndex].id; this.writeSave();
        this.playSfx('ui_click', 0.7);
        this.showToast('切换武器 · ' + WEAPONS[this.weaponIndex].name, COL_GOLD);
        this.refreshHudLabels();
    }

    private selectWeapon(i: number) {
        if (this.mode !== 'playing' || i < 0 || i >= WEAPONS.length || !this.canUseWeaponForRun(i)) return;
        const old = WEAPONS[this.weaponIndex];
        this.weaponIndex = i; this.save.weapon = WEAPONS[i].id; this.writeSave();
        if (old && old.kind === 'nuke') this.shotTimer = 0;
        this.playSfx('ui_click', 0.7);
        this.refreshHudLabels();
    }

    // ------------------------------------------------------------ bullets
    private updateBullets(dt: number) {
        for (let i = this.bullets.length - 1; i >= 0; i--) {
            const b = this.bullets[i];
            // On the first step, sweep from the player centre to the muzzle.
            // Point-blank shots used to start at the muzzle, already past an
            // adjacent enemy, so their segment missed even at contact range.
            const sx = b.fresh && b.sx != null ? b.sx : b.px;
            const sy = b.fresh && b.sy != null ? b.sy : b.py;
            b.fresh = false;
            b.px = b.x; b.py = b.y;
            b.x += b.vx * dt; b.y += b.vy * dt; b.life -= dt;
            let remove = false;
            if (b.life <= 0 || b.x < ARENA.x - 120 || b.x > ARENA.x + ARENA.w + 120 || b.y < ARENA.y - 120 || b.y > ARENA.y + ARENA.h + 120) {
                if (b.kind === 'nuke') this.detonateNuke(b.x, b.y);
                remove = true;
            } else {
                const ohit = this.segmentObstacle(sx, sy, b.x, b.y);
                if (ohit) {
                    const dot = b.vx * ohit.nx + b.vy * ohit.ny;
                    b.vx -= 2 * dot * ohit.nx;
                    b.vy -= 2 * dot * ohit.ny;
                    b.x = ohit.x + ohit.nx * 2;
                    b.y = ohit.y + ohit.ny * 2;
                    b.bounce = (b.bounce || 0) + 1;
                    this.impact(ohit.x, ohit.y, C(210, 210, 200), 6, 0.7);
                    if (b.bounce > 3) remove = true;
                } else {
                    if (this.onlineStarted && this.onlineKind === 'pvp' && this.tryPvpBulletHit(b)) {
                        remove = true;
                    } else {
                        for (let j = this.enemies.length - 1; j >= 0; j--) {
                            const e = this.enemies[j];
                            if (!e.used || b.hit.indexOf(e.id) >= 0) continue;
                            if (segDist(e.x, e.y, sx, sy, b.x, b.y) <= e.radius + 5) {
                                b.hit.push(e.id);
                                if (b.kind === 'nuke') {
                                    this.detonateNuke(b.x, b.y);
                                    remove = true;
                                    break;
                                }
                                if (this.onlineStarted && this.onlineRole === 'guest') {
                                    if (this.onlineHitQueue.length < 32) {
                                        this.onlineHitQueue.push({ id: e.id, d: Math.round(b.damage) });
                                    }
                                    // The host owns HP, but waiting 200 ms for a snapshot
                                    // made guest shots look like they passed through.
                                    // Apply a visible local prediction (never a local kill)
                                    // and let the next snapshot correct it.
                                    this.onlineGuestHitFeedback(e, b.damage, b.crit, b.x, b.y, b.kind);
                                    this.impact(b.x, b.y, C(255, 190, 100), 7, 0.7);
                                    remove = true;
                                    break;
                                }
                                this.hitEnemy(e, b.damage, b.crit, b.x, b.y, b.kind);
                                if (b.explosive) { this.explode(b.x, b.y, b.damage * 0.6, 104, b.kind); remove = true; break; }
                                if (b.pierce > 0) b.pierce--;
                                else { remove = true; break; }
                            }
                        }
                    }
                }
            }
            if (remove) this.bullets.splice(i, 1);
        }

        // Remote PvP tracers: local dead reckoning for smooth 60 FPS motion,
        // refreshed by the peer's 5 Hz rows. They never collide or deal damage
        // locally; a row stops being refreshed shortly after the shot is spent.
        for (let i = this.onlineRemoteBullets.length - 1; i >= 0; i--) {
            const b = this.onlineRemoteBullets[i];
            const bx = b.x, by = b.y;
            b.px = bx; b.py = by;
            b.x += b.vx * dt; b.y += b.vy * dt; b.life -= dt;
            let gone = b.life <= 0
                || b.x < ARENA.x - 160 || b.x > ARENA.x + ARENA.w + 160
                || b.y < ARENA.y - 160 || b.y > ARENA.y + ARENA.h + 160
                || this.uiTime - (b.netStamp || 0) > 0.45;
            if (!gone) {
                const ohit = this.segmentObstacle(bx, by, b.x, b.y);
                if (ohit) {
                    const dot = b.vx * ohit.nx + b.vy * ohit.ny;
                    b.vx -= 2 * dot * ohit.nx;
                    b.vy -= 2 * dot * ohit.ny;
                    b.x = ohit.x + ohit.nx * 2;
                    b.y = ohit.y + ohit.ny * 2;
                    b.bounce = (b.bounce || 0) + 1;
                    if (b.bounce > 2) gone = true;
                }
            }
            if (gone) this.onlineRemoteBullets.splice(i, 1);
        }

        for (let i = this.enemyBullets.length - 1; i >= 0; i--) {
            const eb = this.enemyBullets[i];
            const ex = eb.x, ey = eb.y;
            eb.px = ex; eb.py = ey;
            eb.x += eb.vx * dt; eb.y += eb.vy * dt; eb.life -= dt;
            let gone = false;
            const ohit = this.segmentObstacle(ex, ey, eb.x, eb.y);
            if (ohit) {
                const dot = eb.vx * ohit.nx + eb.vy * ohit.ny;
                eb.vx -= 2 * dot * ohit.nx;
                eb.vy -= 2 * dot * ohit.ny;
                eb.x = ohit.x + ohit.nx * 2;
                eb.y = ohit.y + ohit.ny * 2;
                eb.bounce = (eb.bounce || 0) + 1;
                this.impact(ohit.x, ohit.y, C(214, 120, 86), 4, 0.6);
                if (eb.bounce > 2) gone = true;
            } else if (dist(eb.x, eb.y, this.px, this.py) <= 16 + eb.radius) {
                // Do not let the next 5 Hz snapshot resurrect a round already
                // spent on the guest; host projectiles keep flying host-side.
                if (eb.id) this.onlineBulletHitIds.add(eb.id);
                this.damagePlayer(eb.damage);
                this.impact(eb.x, eb.y, C(214, 64, 51), 4, 0.7);
                gone = true;
            } else if (eb.life <= 0 || eb.x < ARENA.x - 200 || eb.x > ARENA.x + ARENA.w + 200 || eb.y < ARENA.y - 200 || eb.y > ARENA.y + ARENA.h + 200) {
                gone = true;
            }
            if (gone) this.enemyBullets.splice(i, 1);
        }
    }

    protected hitStyle(kind: string, critical: boolean) {
        let color = C(255, 224, 150), particles = 12, shake = 0.28, stop = 0.028, knock = 5, size = 22, hapticMs = 18;
        if (kind === 'rifle') { color = C(255, 206, 118); particles = 10; shake = 0.20; stop = 0.018; knock = 4; size = 21; hapticMs = 12; }
        else if (kind === 'smg') { color = C(255, 236, 160); particles = 7; shake = 0.15; stop = 0.014; knock = 3; size = 20; hapticMs = 8; }
        else if (kind === 'shotgun') { color = C(255, 147, 82); particles = 24; shake = 0.44; stop = 0.05; knock = 13; size = 24; hapticMs = 30; }
        else if (kind === 'sniper') { color = C(176, 235, 255); particles = 24; shake = 0.50; stop = 0.064; knock = 16; size = 28; hapticMs = 40; }
        else if (kind === 'rocket' || kind === 'grenade') { color = C(255, 124, 62); particles = 30; shake = 0.52; stop = 0.050; knock = 18; size = 26; hapticMs = 40; }
        else if (kind === 'rail') { color = C(112, 232, 255); particles = 22; shake = 0.42; stop = 0.060; knock = 14; size = 27; hapticMs = 36; }
        if (critical) { color = C(255, 196, 56); particles += 10; shake *= 1.35; stop *= 1.35; size += 8; hapticMs += 18; }
        return { color, particles, shake, stop, knock, size, hapticMs };
    }

    protected hitEnemy(e: Enemy, damage: number, critical: boolean, atX: number, atY: number, kind = 'pistol'): boolean {
        if (!e.used) return false;
        e.hp -= damage;
        e.flashMax = critical ? 0.32 : 0.22;
        e.flash = e.flashMax;
        let hx = e.x - atX, hy = e.y - atY;
        if (hx * hx + hy * hy < 0.01) { hx = e.x - this.px; hy = e.y - this.py; }
        const hl = len(hx, hy) || 1; hx /= hl; hy /= hl;
        const hs = this.hitStyle(kind, critical);
        const fx = this.weaponFxForKind(kind);
        const sparkColor = this.currentWeaponSkin() ? fx.glow : hs.color;
        if (e.boss === 0 && e.used) {
            let kb = hs.knock;
            if (e.kind === 'brute') kb *= 0.45;
            if (KINDS[e.kind] && KINDS[e.kind].behavior === 'tank') kb *= 0.45;
            e.x += hx * kb; e.y += hy * kb;
        }
        this.playSfx(critical ? 'crit' : 'hit', critical ? 1.05 : 0.92);
        this.impact(atX, atY, sparkColor, hs.particles, critical ? 1.55 : 1.15);
        const pulse: HitPulse = { x: atX, y: atY, life: critical ? 0.42 : 0.32, maxLife: critical ? 0.42 : 0.32, crit: critical, angle: Math.atan2(hy, hx), color: sparkColor };
        this.pulses.push(pulse);
        this.weaponSparks(atX, atY, Math.atan2(hy, hx), kind, sparkColor, critical ? 8 : 4);
        this.screenFlash = Math.max(this.screenFlash, critical ? 0.16 : 0.075);
        this.screenFlashColor = sparkColor;
        let headX = e.x, headY = e.y - e.radius - 30;
        let stack = 0;
        for (const other of this.floaters) {
            if (Math.abs(other.x - headX) < 24 && Math.abs(other.y - headY) < 20) stack += 14;
        }
        headY -= stack;
        this.floaters.push({
            x: headX + (Math.random() * 10 - 5), y: headY, text: String(Math.floor(damage)),
            life: 0.78, maxLife: 0.78, color: critical ? C(255, 199, 56) : C(255, 242, 204),
            size: hs.size, punch: critical ? 1.75 : 1.6,
        });
        this.shake = Math.max(this.shake, hs.shake);
        this.hitStop = Math.max(this.hitStop, hs.stop);
        this.haptic(hs.hapticMs);
        if (e.hp <= 0) this.killEnemy(e);
        return e.hp <= 0;
    }

    private onlineGuestHitFeedback(e: Enemy, damage: number, critical: boolean, atX: number, atY: number, kind = 'pistol') {
        if (!e.used) return;
        const shown = Math.max(1, Math.round(damage));
        // Prediction only: leave at least 1 HP so a guest cannot trigger local
        // kill rewards/economy before the authoritative host snapshot arrives.
        e.hp = Math.max(1, e.hp - shown);
        e.flashMax = critical ? 0.32 : 0.22;
        e.flash = e.flashMax;
        const hs = this.hitStyle(kind, critical);
        const fx = this.weaponFxForKind(kind);
        const sparkColor = this.currentWeaponSkin() ? fx.glow : hs.color;
        this.pulses.push({
            x: atX, y: atY, life: critical ? 0.42 : 0.32, maxLife: critical ? 0.42 : 0.32,
            crit: critical, angle: Math.atan2(e.y - atY, e.x - atX), color: sparkColor,
        });
        this.weaponSparks(atX, atY, Math.atan2(e.y - atY, e.x - atX), kind, sparkColor, critical ? 8 : 4);
        let headY = e.y - e.radius - 30;
        let stack = 0;
        for (const other of this.floaters) {
            if (Math.abs(other.x - e.x) < 24 && Math.abs(other.y - headY) < 20) stack += 14;
        }
        headY -= stack;
        this.floaters.push({
            x: e.x + (Math.random() * 10 - 5), y: headY, text: String(shown),
            life: 0.72, maxLife: 0.72, color: critical ? C(255, 199, 56) : C(255, 242, 204),
            size: hs.size, punch: critical ? 1.65 : 1.45,
        });
        this.screenFlash = Math.max(this.screenFlash, critical ? 0.16 : 0.075);
        this.screenFlashColor = sparkColor;
        this.shake = Math.max(this.shake, hs.shake * 0.8);
    }

    private weaponSparks(x: number, y: number, angle: number, kind: string, color: Color, n: number) {
        const spread = kind === 'shotgun' ? 0.9 : (kind === 'rail' ? 0.18 : 0.55);
        const speed = kind === 'sniper' || kind === 'rail' ? 90 : 55;
        const count = Math.max(2, Math.floor(n * this.fxQuality));
        for (let i = 0; i < count; i++) {
            const a = angle + (Math.random() * 2 - 1) * spread;
            const sp = speed * (0.45 + Math.random() * 0.8);
            this.particles.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 0.14 + Math.random() * 0.12, maxLife: 0.26, color: C(color.r, color.g, color.b, 240), size: 1.5 + Math.random() * 2.5, drag: 0 });
        }
    }

    private killEnemy(e: Enemy, silent = false) {
        if (!e.used) return;
        if (!this.batchKilling) {
            const idx = this.enemies.indexOf(e);
            if (idx < 0) return;
            this.enemies.splice(idx, 1);
        }
        e.node.active = false; e.used = false;
        if (this.enemyFree.indexOf(e) < 0) this.enemyFree.push(e);
        this.kills++; this.combo++; this.comboTimer = 2.6;
        if (!silent) {
            this.playSfx('kill', 0.8);
            this.shake = Math.max(this.shake, e.boss === 0 ? 0.30 : 0.55);
            if (e.elite) this.shake = Math.max(this.shake, 0.38);
            this.spawnRing(e.x, e.y, C(255, 209, 89, 190), e.boss === 0 ? 36 : 70);
            this.impact(e.x, e.y, C(242, 191, 77), 12, 1.3);
            this.pulses.push({ x: e.x, y: e.y, life: 0.42, maxLife: 0.42, crit: true, angle: Math.random() * Math.PI * 2 });
        }
        const drops = e.elite ? 3 : 1;
        for (let i = 0; i < drops; i++) {
            this.orbs.push({ x: e.x + (Math.random() * 24 - 12), y: e.y + (Math.random() * 24 - 12), value: e.elite ? 6 : 4 + Math.random() * 3, seed: Math.random() * Math.PI * 2, life: 30 });
        }
        if (!silent) {
            this.bloodBurst(e.x, e.y, e.boss > 0 ? 10 : 5);
            this.bloodDecal(e.x, e.y);
        }
        const beh = KINDS[e.kind] ? KINDS[e.kind].behavior : '';
        if (!silent && beh === 'bomb') {
            this.explode(e.x, e.y, 0, 88, 'grenade');
            if (len(this.px - e.x, this.py - e.y) < 100) this.damagePlayer(16 * this.mapDmgMult);
        }
        if (!silent && beh === 'split' && e.gen === 0 && this.enemies.length < MAX_ENEMIES) {
            this.spawnEnemy('core_fission', { x: e.x - 20, y: e.y + 8 }, 1);
            this.spawnEnemy('core_fission', { x: e.x + 20, y: e.y - 6 }, 1);
        }
        this.coinsEarned += (beh === 'tank' || beh === 'ranged') ? 2 : 1;
        if (e.elite) { this.coinsEarned += 6; this.dropPickup('crate', e.x, e.y); if (!silent) this.showToast('精英感染者被清除 · 补给箱掉落', COL_GOLD); }
        if (this.buffLifesteal() > 0) this.playerHp = Math.min(this.maxHp, this.playerHp + this.buffLifesteal());
        if (!silent && this.combo > 0 && this.combo % 10 === 0) {
            const heal = Math.min(8, this.maxHp - this.playerHp);
            if (heal > 0.5) { this.playerHp += heal; this.showToast('连杀 ×' + this.combo + ' · 生命 +' + Math.floor(heal), COL_GREEN); this.playSfx('heal', 0.7); }
        }
        if (e.boss > 0) this.onBossDeath(e);
    }

    private onBossDeath(e: Enemy) {
        this.bossActive = null; this.bossName = '';
        if (e.boss === 1) this.boss1Done = true; else this.boss2Done = true;
        this.coinsEarned += 80; this.shake = 0.5;
        this.showBanner(this.bossName ? this.bossName + ' 已被清除' : '巨型感染体已被清除', COL_GOLD);
        this.bossName = '';
        this.playSfx('victory', 0.9);
        this.playBgm(this.mapBgmName());
        for (let i = 0; i < 6; i++) this.dropPickup('crate', e.x + (Math.random() * 160 - 80), e.y + (Math.random() * 160 - 80));
        for (let i = 0; i < 10; i++) this.orbs.push({ x: e.x + (Math.random() * 80 - 40), y: e.y + (Math.random() * 80 - 40), value: 12, seed: Math.random() * Math.PI * 2, life: 30 });
        this.explode(e.x, e.y, 0, 140);
    }

    private detonateNuke(cx: number, cy: number) {
        if (this.nukeDetonating) return;
        this.nukeDetonating = true;
        const volley = this.infiniteNukeTime > 0;
        this.nukeFlash = volley ? 0.46 : 1.0;
        this.screenFlash = volley ? 0.12 : 0.50;
        this.screenFlashColor = C(255, 246, 210);
        this.shake = Math.max(this.shake, volley ? 0.62 : 1.85);
        // A 7 shots/s volley must not enter 0.26 s hit-stop for every shell,
        // otherwise the game spends most of the buff in slow motion.
        this.hitStop = volley ? 0 : Math.max(this.hitStop, 0.26);
        if (volley) {
            if (this.infiniteNukeSfxCd <= 0) {
                this.infiniteNukeSfxCd = 0.8;
                this.playSfx('nuke_explosion', 0.92);
                this.scheduleOnce(() => this.playSfx('explosion', 0.5), 0.05);
                this.haptic(170);
            }
        } else {
            this.playSfx('nuke_explosion', 1.0);
            this.scheduleOnce(() => this.playSfx('explosion', 0.72), 0.05);
            this.haptic(360);
            this.showBanner('核爆 · 清场', C(255, 235, 160));
            this.showToast('核弹命中 · 小怪全灭，精英/BOSS 受创 70%', C(255, 210, 94));
        }
        const blastColors = [C(255, 250, 225), C(255, 212, 120), C(255, 140, 66), C(150, 122, 84)];
        this.blasts.push({ x: cx, y: cy, radius: 170, life: 0.58, maxLife: 0.58, color: C(255, 196, 96), core: C(255, 252, 228) });
        this.blasts.push({ x: cx, y: cy, radius: 110, life: 0.44, maxLife: 0.44, color: C(255, 128, 58), core: C(255, 236, 170) });
        this.shockwaves.push({ x: cx, y: cy, maxR: 430, life: 0.72, maxLife: 0.72, color: C(255, 250, 224), width: 11 });
        this.shockwaves.push({ x: cx, y: cy, maxR: 650, life: 1.05, maxLife: 1.05, color: C(255, 184, 92), width: 8 });
        this.shockwaves.push({ x: cx, y: cy, maxR: 920, life: 1.55, maxLife: 1.55, color: C(255, 120, 58), width: 5 });
        this.spawnRing(cx, cy, C(255, 246, 214, 245), 460);
        this.spawnRing(cx, cy, C(255, 180, 96, 220), 310);
        if (!volley) {
            this.spawnRing(cx, cy, C(255, 246, 214, 245), 460);
            this.spawnRing(cx, cy, C(255, 180, 96, 220), 310);
        }
        const normal: Enemy[] = [];
        const tough: Enemy[] = [];
        for (let i = this.enemies.length - 1; i >= 0; i--) {
            const e = this.enemies[i];
            if (!e.used) continue;
            if (e.boss > 0 || e.elite) tough.push(e); else normal.push(e);
        }
        this.batchKilling = true;
        try {
            for (const e of normal) this.killEnemy(e, true);
            for (const e of tough) {
                const dmg = e.maxHp * 0.7;
                e.hp -= dmg;
                if (e.hp <= 0) {
                    this.floaters.push({
                        x: e.x, y: e.y - e.radius - 34, text: '-' + Math.floor(dmg),
                        life: 1.25, maxLife: 1.25, color: C(255, 172, 86), size: e.boss > 0 ? 34 : 28, punch: 2.2,
                    });
                    this.killEnemy(e, true);
                    continue;
                }
                e.flashMax = 0.65; e.flash = 0.65;
                this.floaters.push({
                    x: e.x, y: e.y - e.radius - 34, text: '-' + Math.floor(dmg),
                    life: 1.25, maxLife: 1.25, color: C(255, 172, 86), size: e.boss > 0 ? 34 : 28, punch: 2.2,
                });
                this.spawnRing(e.x, e.y, C(255, 180, 92, 210), e.radius + 36);
            }
        } finally {
            this.batchKilling = false;
            this.enemies = this.enemies.filter(e => e.used);
        }
        const count = Math.floor((volley ? 70 : 140) * this.fxQuality);
        for (let i = 0; i < count; i++) {
            const a = Math.random() * Math.PI * 2;
            const sp = 60 + Math.random() * 380;
            this.particles.push({
                x: cx + (Math.random() * 30 - 15), y: cy + (Math.random() * 30 - 15),
                vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
                life: 0.55 + Math.random() * 0.9, maxLife: 1.45,
                color: blastColors[i % blastColors.length], size: 3 + Math.random() * 7, drag: 3,
            });
        }
        const smokeCount = Math.floor((volley ? 26 : 64) * this.fxQuality);
        for (let i = 0; i < smokeCount; i++) {
            const a = Math.random() * Math.PI * 2;
            const rad = Math.random() * 55;
            this.particles.push({
                x: cx + Math.cos(a) * rad, y: cy + Math.sin(a) * rad,
                vx: Math.cos(a) * (16 + Math.random() * 50), vy: -18 - Math.random() * 95,
                life: 1.9 + Math.random() * 1.3, maxLife: 3.2,
                color: C(58, 52, 45, i % 3 === 0 ? 135 : 95), size: 7 + Math.random() * 15, drag: 1.1,
            });
        }
        for (let i = 0; i < (volley ? 6 : 22); i++) {
            this.decals.push({ x: cx + (Math.random() * 460 - 230), y: cy + (Math.random() * 460 - 230), rot: Math.random() * Math.PI * 2, life: 22, maxLife: 22 });
        }
        this.nukeDetonating = false;
    }

    private explode(cx: number, cy: number, damage: number, radius: number, kind = 'rocket') {
        const fx = this.weaponFxForKind(kind);
        this.blasts.push({ x: cx, y: cy, radius, life: 0.34, maxLife: 0.34, color: fx.core, core: fx.glow });
        this.shake = Math.max(this.shake, kind === 'rocket' || kind === 'grenade' ? 0.52 : 0.24);
        this.screenFlash = Math.max(this.screenFlash, kind === 'rocket' || kind === 'grenade' ? 0.22 : 0.1);
        this.screenFlashColor = fx.glow;
        this.playSfx('explosion', 1.0);
        this.haptic(kind === 'rocket' || kind === 'grenade' ? 110 : 90);
        if (damage > 0) {
            for (let i = this.enemies.length - 1; i >= 0; i--) {
                const e = this.enemies[i];
                if (!e.used) continue;
                if (dist(e.x, e.y, cx, cy) <= radius + e.radius) this.hitEnemy(e, damage, false, e.x, e.y, kind);
            }
        }
        const n = Math.max(5, Math.floor(18 * this.fxQuality));
        for (let i = 0; i < n; i++) {
            const a = Math.PI * 2 * i / n;
            this.particles.push({ x: cx, y: cy, vx: Math.cos(a) * (70 + Math.random() * 130), vy: Math.sin(a) * (70 + Math.random() * 130), life: 0.3 + Math.random() * 0.25, maxLife: 0.55, color: i % 3 === 0 ? fx.glow : fx.core, size: 4.5, drag: 5 });
        }
    }

    protected impact(x: number, y: number, color: Color, count: number, power: number) {
        const n = Math.max(3, Math.floor(count * this.fxQuality));
        for (let i = 0; i < n; i++) {
            const a = Math.random() * Math.PI * 2;
            const s = (45 + Math.random() * 95) * power;
            this.particles.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 0.22 + Math.random() * 0.18, maxLife: 0.4, color: i % 4 === 0 ? C(255, 251, 210, 242) : color, size: 3 * power, drag: 9 });
        }
    }

    private bloodBurst(x: number, y: number, count: number) {
        const n = Math.max(2, Math.floor(count * this.fxQuality));
        for (let i = 0; i < n; i++) {
            const a = Math.random() * Math.PI * 2;
            const s = 20 + Math.random() * 80;
            this.particles.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 0.25 + Math.random() * 0.25, maxLife: 0.5, color: C(115, 26, 23, 230), size: 2.5, drag: 4 });
        }
    }

    private bloodDecal(x: number, y: number) {
        if (this.decals.length > 36) this.decals.shift();
        this.decals.push({ x, y, rot: Math.random() * Math.PI * 2, life: 18, maxLife: 18 });
    }

    // ------------------------------------------------------------ enemies
    private pickKind(): string {
        const def = this.mapDef();
        const pool: { kind: string; w: number }[] = [];
        let total = 0;
        for (const r of def.roster) {
            if (this.elapsed >= r.from) {
                pool.push({ kind: r.kind, w: r.weight });
                total += r.weight;
            }
        }
        if (!pool.length) return def.roster[0].kind;
        let roll = Math.random() * total;
        for (const p of pool) {
            roll -= p.w;
            if (roll <= 0) return p.kind;
        }
        return pool[pool.length - 1].kind;
    }

    private spawnPoint(): { x: number; y: number } {
        const a = Math.random() * Math.PI * 2;
        const d = 560 + Math.random() * 160;
        let x = this.px + Math.cos(a) * d;
        let y = this.py + Math.sin(a) * d;
        x = clamp(x, ARENA.x + 60, ARENA.x + ARENA.w - 60);
        y = clamp(y, ARENA.y + 60, ARENA.y + ARENA.h - 60);
        return { x, y };
    }

    private getEnemyEntity(): Enemy {
        let e = this.enemyFree.pop();
        if (!e) {
            const node = this.node2('Enemy', this.enemyLayer);
            const body = this.makeSprite('Body', node, null);
            const flashSp = this.makeSprite('Flash', node, null);
            flashSp.node.active = false;
            e = {
                id: 0, x: 0, y: 0, hp: 1, maxHp: 1, speed: 60, radius: 14, kind: 'walker', elite: false, boss: 0,
                attack: 0, flash: 0, flashMax: 0.2, spawnAnim: 0, chargeCd: 0, chargeTime: 0, chargeX: 0, chargeY: 0,
                spiral: 0, spiralTimer: 0, summonCd: 0, phase: 1, flip: 1, tint: COL_RED, gen: 0,
                node, body, flashSp, used: false,
            };
            e.node.active = false;
        }
        e.used = true;
        e.node.active = true;
        e.flashSp.node.active = false;
        e.node.setScale(1, 1, 1);
        e.node.angle = 0;
        return e;
    }

    protected spawnEnemy(kind = '', at?: { x: number; y: number }, gen = 0) {
        if (this.enemies.length >= MAX_ENEMIES) return;
        if (!kind) kind = this.pickKind();
        const pos = at || this.spawnPoint();
        const timeScale = this.runEndless
            ? 1 + this.elapsed * 0.0078
                + Math.max(0, this.elapsed - 120) * 0.009
                + Math.pow(Math.max(0, this.elapsed - 120) / 60, 1.4) * 0.12
            : 1 + this.elapsed * 0.0078;
        const scaleHp = timeScale * this.mapHpMult;
        const kd = KINDS[kind] || KINDS[this.mapDef().roster[0].kind];
        const e = this.getEnemyEntity();
        e.id = this.nextEnemyId++; e.kind = kind; e.x = pos.x; e.y = pos.y;
        e.attack = 0.4 + Math.random() * 0.8; e.spawnAnim = 0; e.boss = 0; e.elite = false; e.gen = gen;
        e.target = 0; e.targetAt = 0;
        e.tint = COL_RED;
        e.hp = kd.hp * scaleHp * (gen > 0 ? 0.45 : 1);
        e.speed = kd.speed + Math.random() * 16;
        e.radius = kd.radius * (gen > 0 ? 0.78 : 1);
        e.maxHp = e.hp;
        if (gen === 0 && this.elapsed > 40 && Math.random() < 0.09) {
            e.elite = true; e.hp *= 3.0; e.maxHp = e.hp; e.radius *= 1.24; e.speed *= 0.92;
        }
        this.enemies.push(e);
        this.resolveEnemyObstacles(e);
        this.spawnRing(pos.x, pos.y, C(140, 158, 115, 128), 26);
    }

    private spawnBoss(second: boolean) {
        const def = this.mapDef();
        const e = this.getEnemyEntity();
        e.id = this.nextEnemyId++;
        e.boss = second ? 2 : 1; e.kind = def.boss; e.elite = false; e.gen = 0;
        e.x = clamp(this.px, ARENA.x + 80, ARENA.x + ARENA.w - 80);
        e.y = clamp(this.py - 430, ARENA.y + 80, ARENA.y + ARENA.h - 80);
        e.radius = second ? 54 : 46;
        e.hp = (second ? 7000 : 4200) * this.mapHpMult * (this.runEndless ? (1 + this.elapsed / 240) : 1); e.maxHp = e.hp;
        e.speed = 50; e.attack = 1.4; e.chargeCd = 3; e.summonCd = 4; e.spawnAnim = 0; e.phase = 1;
        e.tint = second ? C(139, 100, 210) : this.hexColor(def.bossTint);
        this.enemies.push(e);
        this.bossActive = e;
        this.bossTint = e.tint;
        this.bossName = second ? `${def.bossName} · 狂暴体` : def.bossName;
        this.showBanner('警告 · ' + this.bossName, second ? C(177, 139, 224) : this.hexColor(def.bossTint));
        this.playSfx('boss_roar', 1.2);
        this.playBgm('bgm_boss');
        this.shake = 0.35;
        this.spawnRing(e.x, e.y, C(204, 77, 64, 180), 70);
    }

    protected spawnRing(x: number, y: number, color: Color, radius = 26) {
        for (let i = 0; i < 10; i++) {
            const a = Math.PI * 2 * i / 10;
            this.particles.push({ x, y, vx: Math.cos(a) * (40 + Math.random() * 40), vy: Math.sin(a) * (40 + Math.random() * 40), life: 0.35, maxLife: 0.35, color, size: 3, drag: 8 });
        }
    }

    private enemyTargetPoint(e: Enemy) {
        if (!this.onlineStarted || this.onlineRole !== 'host') return { x: this.px, y: this.py };
        if (this.onlineRemoteHp <= 0) { e.target = 0; return { x: this.px, y: this.py }; }
        const g = this.onlineRemoteHitPoint();
        const dh = dist(this.px, this.py, e.x, e.y);
        const dg = dist(g.x, g.y, e.x, e.y);
        let target = e.target === 1 ? 1 : 0;
        // Comparable distances are split by enemy id so a co-op pair standing
        // close together both draw aggro instead of every enemy dogpiling the host.
        if (Math.abs(dh - dg) < 90) target = e.id % 2;
        else if (target === 0 && dh > dg + 50) target = 1;
        else if (target === 1 && dg > dh + 50) target = 0;
        e.target = target;
        return target === 1 ? g : { x: this.px, y: this.py };
    }

    private resolveEnemyObstacles(e: Enemy) {
        const r = Math.max(10, e.radius * 0.74);
        for (const o of this.obstacles) {
            const left = o.x - o.w / 2 - r, right = o.x + o.w / 2 + r;
            const bottom = o.y - o.h / 2 - r, top = o.y + o.h / 2 + r;
            if (e.x <= left || e.x >= right || e.y <= bottom || e.y >= top) continue;
            const pushL = e.x - left, pushR = right - e.x;
            const pushB = e.y - bottom, pushT = top - e.y;
            const minPush = Math.min(pushL, pushR, pushB, pushT);
            if (minPush === pushL) e.x = left;
            else if (minPush === pushR) e.x = right;
            else if (minPush === pushB) e.y = bottom;
            else e.y = top;
        }
    }

    private updateEnemies(dt: number) {
        for (const e of this.enemies) {
            if (!e.used) continue;
            e.flash = Math.max(0, e.flash - dt);
            e.spawnAnim = Math.min(1, e.spawnAnim + dt * 3.5);
            const target = this.enemyTargetPoint(e);
            const tox = target.x - e.x, toy = target.y - e.y;
            const d = len(tox, toy), dirX = tox / (d || 1), dirY = toy / (d || 1);
            e.flip = e.boss > 0 ? (dirX >= -0.35 ? 1 : -1) : (dirX >= 0 ? 1 : -1);
            if (e.boss > 0) {
                if (this.mapDef().bossStyle === 'weaver') this.boss2AI(e, dirX, dirY, d, dt);
                else this.boss1AI(e, dirX, dirY, d, dt);
            } else this.normalAI(e, dirX, dirY, d, dt);
            this.resolveEnemyObstacles(e);
            const targetsGuest = this.onlineStarted && this.onlineRole === 'host' && e.target === 1;
            if (!targetsGuest && d < e.radius + 16 && !this.segmentObstacle(e.x, e.y, this.px, this.py)) {
                let contact = KINDS[e.kind] && KINDS[e.kind].behavior === 'tank' ? 15 : 8;
                if (e.boss > 0) contact = 24;
                if (e.attack <= 0) {
                    const extra = this.runEndless ? Math.max(0, this.elapsed - 120) * 0.0015 : 0;
                    this.damagePlayer(contact * (1 + this.elapsed * 0.0015 + extra) * this.mapDmgMult);
                    e.attack = 0.9;
                    e.x -= dirX * 24; e.y -= dirY * 24;
                }
            }
        }
        this.separateEnemies();
        for (const e of this.enemies) {
            this.resolveEnemyObstacles(e);
            e.x = clamp(e.x, ARENA.x + 20, ARENA.x + ARENA.w - 20);
            e.y = clamp(e.y, ARENA.y + 20, ARENA.y + ARENA.h - 20);
        }
    }

    private normalAI(e: Enemy, dx: number, dy: number, d: number, dt: number) {
        e.attack = Math.max(0, e.attack - dt);
        const kd = KINDS[e.kind];
        const beh = kd ? kd.behavior : 'chase';
        if (beh === 'ranged') {
            if (d < 210) { e.x -= dx * e.speed * dt * 0.8; e.y -= dy * e.speed * dt * 0.8; }
            else if (d > 330) { e.x += dx * e.speed * dt; e.y += dy * e.speed * dt; }
            if (e.attack <= 0 && d < 420) { this.enemyShoot(e); e.attack = 2.1; }
        } else if (beh === 'dash') {
            e.chargeCd -= dt;
            if (e.chargeTime > 0) {
                e.x += e.chargeX * 300 * dt; e.y += e.chargeY * 300 * dt;
                e.chargeTime -= dt;
            } else {
                e.x += dx * e.speed * dt; e.y += dy * e.speed * dt;
                if (e.chargeCd <= 0 && d < 340) {
                    e.chargeTime = 0.32; e.chargeX = dx; e.chargeY = dy; e.chargeCd = 2.6;
                    this.playSfx('alert', 0.35);
                }
            }
        } else {
            e.x += dx * e.speed * dt; e.y += dy * e.speed * dt;
        }
        if (e.elite) {
            e.x += -dy * Math.sin(this.elapsed * 3 + e.id) * 12 * dt;
            e.y += dx * Math.sin(this.elapsed * 3 + e.id) * 12 * dt;
        }
    }

    private enemyShoot(e: Enemy) {
        const target = this.enemyTargetPoint(e);
        const a = Math.atan2(target.y - e.y, target.x - e.x);
        this.enemyBullets.push({ id: this.nextEnemyBulletId++, x: e.x, y: e.y, vx: Math.cos(a) * 230, vy: Math.sin(a) * 230, life: 3, damage: 10 * (1 + this.elapsed * 0.0011 + (this.runEndless ? Math.max(0, this.elapsed - 120) * 0.0012 : 0)) * this.mapDmgMult, radius: 5, boss: false });
        this.playSfx('hit', 0.4);
    }

    private boss1AI(e: Enemy, dx: number, dy: number, d: number, dt: number) {
        e.attack -= dt; e.chargeCd -= dt;
        if (e.phase === 1 && e.hp < e.maxHp * 0.5) {
            e.phase = 2; this.showBanner(this.bossName + ' · 狂暴化', C(224, 123, 98));
            this.playSfx('boss_roar', 1.0); this.shake = 0.3;
        }
        if (e.chargeTime > 0) {
            e.x += e.chargeX * 260 * dt; e.y += e.chargeY * 260 * dt;
            e.chargeTime -= dt;
            this.spawnRing(e.x, e.y, C(230, 89, 77, 90), 20);
        } else {
            e.x += dx * e.speed * (e.phase === 2 ? 1.4 : 1) * dt;
            e.y += dy * e.speed * (e.phase === 2 ? 1.4 : 1) * dt;
            if (e.chargeCd <= 0 && d < 520) {
                e.chargeTime = 0.55; e.chargeX = dx; e.chargeY = dy; e.chargeCd = e.phase === 2 ? 4 : 5.5;
                this.playSfx('alert', 0.8);
            }
        }
        if (e.attack <= 0) {
            const count = e.phase === 2 ? 18 : 12;
            const speed = e.phase === 2 ? 200 : 175;
            for (let k = 0; k < count; k++) {
                const a = Math.PI * 2 * k / count + this.elapsed * 0.2;
                this.spawnEnemyOrb(e.x, e.y, Math.cos(a) * speed, Math.sin(a) * speed, 15, true);
            }
            e.attack = e.phase === 2 ? 1.8 : 2.5;
            this.playSfx('boss_roar', 0.6);
        }
        e.x = clamp(e.x, ARENA.x + 60, ARENA.x + ARENA.w - 60);
        e.y = clamp(e.y, ARENA.y + 60, ARENA.y + ARENA.h - 60);
    }

    private boss2AI(e: Enemy, dx: number, dy: number, d: number, dt: number) {
        if (e.phase === 1 && e.hp < e.maxHp * 0.5) {
            e.phase = 2; this.showBanner(this.bossName + ' · 形态解放', C(177, 139, 224));
            this.playSfx('boss_roar', 1.0); this.shake = 0.3;
        }
        if (d < 260) { e.x -= dx * e.speed * dt; e.y -= dy * e.speed * dt; }
        else if (d > 400) { e.x += dx * e.speed * dt; e.y += dy * e.speed * dt; }
        const ta = this.uiTime * 0.0006;
        e.x += Math.cos(ta) * 18 * dt; e.y += Math.sin(ta) * 18 * dt;
        e.spiralTimer -= dt;
        if (e.spiralTimer <= 0) {
            e.spiral += e.phase === 1 ? 0.32 : 0.22;
            const count = e.phase === 1 ? 2 : 3;
            for (let k = 0; k < count; k++) {
                const a = e.spiral + Math.PI * 2 * k / count;
                const s = e.phase === 1 ? 185 : 215;
                this.spawnEnemyOrb(e.x, e.y, Math.cos(a) * s, Math.sin(a) * s, 13, true);
            }
            e.spiralTimer = 0.14;
        }
        e.summonCd -= dt;
        if (e.summonCd <= 0) {
            const roster = this.mapDef().roster;
            const addKind = roster.length > 1 ? roster[1].kind : roster[0].kind;
            for (let k = 0; k < (e.phase === 1 ? 4 : 5); k++) {
                const a = Math.PI * 2 * k / 4;
                this.spawnEnemy(addKind, { x: e.x + Math.cos(a) * 70, y: e.y + Math.sin(a) * 70 });
            }
            e.summonCd = e.phase === 2 ? 8.5 : 10.5;
            this.playSfx('alert', 0.7);
        }
        e.x = clamp(e.x, ARENA.x + 60, ARENA.x + ARENA.w - 60);
        e.y = clamp(e.y, ARENA.y + 60, ARENA.y + ARENA.h - 60);
    }

    private spawnEnemyOrb(x: number, y: number, vx: number, vy: number, damage: number, boss: boolean) {
        this.enemyBullets.push({ id: this.nextEnemyBulletId++, x, y, vx, vy, life: 3.6, damage: damage * (1 + this.elapsed * 0.0004) * this.mapDmgMult * (this.runEndless ? (1 + this.elapsed * 0.0015) : 1), radius: boss ? 7 : 5, boss });
    }

    private separateEnemies() {
        const n = this.enemies.length;
        if (n < 2) return;
        for (let i = 0; i < n; i++) {
            const a = this.enemies[i];
            for (let j = i + 1; j < n; j++) {
                const b = this.enemies[j];
                if (a.boss > 0 || b.boss > 0) continue;
                const dx = b.x - a.x, dy = b.y - a.y;
                const d = len(dx, dy);
                const minD = (a.radius + b.radius) * 0.85;
                if (d > 0.001 && d < minD) {
                    const push = (minD - d) * 0.5;
                    a.x -= dx / d * push; a.y -= dy / d * push;
                    b.x += dx / d * push; b.y += dy / d * push;
                }
            }
        }
    }

    private triggerWave(index: number) {
        const counts = [12, 16, 20, 24, 28];
        for (let i = 0; i < (counts[index] || 20); i++) this.spawnEnemy();
        this.showBanner('敌潮来袭 · 第 ' + (index + 1) + ' 波', C(232, 176, 98));
        this.playSfx('alert', 1.0);
        this.shake = Math.max(this.shake, 0.14);
    }

    // ------------------------------------------------------------ damage / pickups
    private damagePlayer(amount: number) {
        if (this.invuln > 0 || this.ended) return;
        const finalDamage = amount * (1 - this.buffArmorReduction());
        this.playerHp = Math.max(0, this.playerHp - finalDamage);
        if (this.onlineStarted && this.onlineKind === 'coop' && this.onlineRole === 'guest') {
            // The guest owns its local damage feel, the host owns the co-op
            // health total. Report the exact lost HP so the host mirror matches.
            this.onlineHurtQueue += finalDamage;
        }
        this.invuln = 0.55;
        this.hurtFlash = 0.42;
        this.shake = Math.max(this.shake, 0.16);
        this.playSfx('hurt', 0.9);
        this.haptic(70);
        if (this.playerHp <= 0) {
            if (this.onlineStarted) { this.handleOnlinePlayerDown(); return; }
            if (!this.offerRevive()) this.finishRun(false);
        }
    }

    protected handleOnlinePlayerDown() {
        if (!this.onlineStarted || this.onlineResultSent || this.mode === 'revive') return;
        this.localDownEffect();
        if (this.onlineKind === 'pvp' && !this.reviveUsed) {
            this.offerRevive();
            return;
        }
        if (this.onlineRole === 'guest') this.sendOnline({ t: 'dead' });
        this.finishOnline(false, this.onlineKind === 'pvp' ? '无法复活' : '队友倒下');
    }

    private offerRevive(): boolean {
        if (this.ended) return false;
        if (!this.runEndless && this.reviveUsed) return false;
        this.ended = false;
        this.joystickActive = false; this.joyX = 0; this.joyY = 0;
        this.setMode('revive');
        this.text('vTitle', '你 倒 下 了');
        this.text('vSub', this.onlineStarted && this.onlineKind === 'pvp'
            ? '1v1 对战 · 每人仅一次广告复活机会\n放弃或已经用过，本局立即结束'
            : (this.runEndless
                ? '无尽模式 · 生存 ' + fmtTime(this.elapsed) + ' · 击杀 ' + this.kills + '\n广告复活不限次数，直到你主动放弃'
                : '普通模式 · 生存 ' + fmtTime(this.elapsed) + ' · 击杀 ' + this.kills + '\n本局可看广告复活 1 次，也可以直接结算'));
        this.text('vAd', this.onlineStarted && this.onlineKind === 'pvp'
            ? '看广告 · 本局唯一一次复活'
            : (this.runEndless ? '看广告 · 立即复活（不限次数）' : '看广告 · 立即复活（本局 1 次）'));
        this.text('vHint', '复活后恢复 55% 生命 · 获得 3 秒无敌 · 保留当前金币与进度');
        this.playSfx('alert', 0.7);
        return true;
    }

    private reviveTap(x: number, y: number) {
        if (this.inRect({ x, y }, 0, -52, 340, 58)) {
            this.beginAd('revive', this.runEndless ? '无尽模式复活' : '普通模式复活');
            return;
        }
        if (this.inRect({ x, y }, 0, -145, 250, 44)) {
            if (this.onlineStarted) {
                if (this.onlineKind === 'pvp' && this.onlineRole === 'guest') this.sendOnline({ t: 'dead' });
                this.finishOnline(false, '放弃复活');
            } else this.finishRun(false);
        }
    }

    private doRevive() {
        if (this.mode !== 'revive') return;
        this.playerHp = Math.max(24, this.maxHp * 0.55);
        this.invuln = 3.0;
        this.onlineReviveHoldUntil = this.uiTime + 0.8;
        this.hurtFlash = 0;
        this.reviveUsed = true;
        this.reviveCount++;
        this.onlineLocalDownFx = false;
        this.enemyBullets.length = 0;
        for (const e of this.enemies) {
            if (!e.used) continue;
            const dx = e.x - this.px, dy = e.y - this.py;
            const d = len(dx, dy) || 1;
            if (d < 300) { e.x += dx / d * 120; e.y += dy / d * 120; }
        }
        this.setMode('playing');
        if (this.onlineStarted && this.onlineKind === 'pvp') {
            this.sendOnline({ t: 'revive', hp: Math.round(this.playerHp) });
        }
        this.playSfx('heal', 1.0);
        this.haptic(90);
        this.showBanner(this.runEndless ? '复活 · 第 ' + this.reviveCount + ' 次' : '复活 · 本局仅此一次', COL_GOLD);
        this.shake = 0.2;
    }

    private updateOrbs(dt: number) {
        for (let i = this.orbs.length - 1; i >= 0; i--) {
            const o = this.orbs[i];
            o.life -= dt;
            const d = dist(this.px, this.py, o.x, o.y);
            if (d < this.buffMagnetRange()) {
                const pull = 240 + (this.buffMagnetRange() - d) * 2.2;
                o.x += (this.px - o.x) / (d || 1) * pull * dt;
                o.y += (this.py - o.y) / (d || 1) * pull * dt;
            }
            if (d < 22 || o.life <= 0) {
                if (o.life > 0) { this.gainXp(o.value); this.playSfx('pickup', 0.6); }
                this.orbs.splice(i, 1);
            }
        }
    }

    private updatePickups(dt: number) {
        for (let i = this.pickups.length - 1; i >= 0; i--) {
            const p = this.pickups[i];
            p.life -= dt;
            if (dist(this.px, this.py, p.x, p.y) < 28) { this.collectPickup(p); this.pickups.splice(i, 1); }
            else if (p.life <= 0) this.pickups.splice(i, 1);
        }
    }

    private dropPickup(kind: string, x: number, y: number, buff?: string) {
        this.pickups.push({
            id: this.pickupSeq++, x, y, kind, buff,
            seed: Math.random() * Math.PI * 2,
            life: kind === 'buff' ? 20 : 28,
        });
    }

    private spawnRandomBuff() {
        const point = this.randomBuffPoint();
        if (!point) return;
        const def = BUFFS[Math.floor(Math.random() * BUFFS.length)];
        this.dropPickup('buff', point.x, point.y, def.id);
        this.showBanner('战场增益 · ' + def.name, this.hexColor(def.color));
        this.playSfx('alert', 0.28);
    }

    private randomBuffPoint() {
        const margin = 54;
        for (let tries = 0; tries < 26; tries++) {
            const x = PLAY.x + margin + Math.random() * Math.max(1, PLAY.w - margin * 2);
            const y = PLAY.y + margin + Math.random() * Math.max(1, PLAY.h - margin * 2);
            if (dist(x, y, this.px, this.py) < 90) continue;
            if (this.onlineStarted && this.onlineRole === 'host') {
                const rp = this.onlineRemoteHitPoint();
                if (dist(x, y, rp.x, rp.y) < 80) continue;
            }
            let blocked = false;
            for (const o of this.obstacles) {
                if (Math.abs(x - o.x) < o.w / 2 + 34 && Math.abs(y - o.y) < o.h / 2 + 34) { blocked = true; break; }
            }
            if (!blocked) return { x, y };
        }
        return null;
    }

    private collectPickup(p: Pickup) {
        if (p.kind === 'crate') {
            this.coinsEarned += 14; this.playerHp = Math.min(this.maxHp, this.playerHp + 12);
            this.showToast('补给箱 · 废土币 +14 · 生命 +12', COL_GOLD);
            this.playSfx('crate', 0.9);
        } else if (p.kind === 'buff') {
            this.applyBuff(p.buff || 'power');
            if (this.onlineStarted && this.onlineRole === 'guest') this.sendOnline({ t: 'buff', id: p.id });
        } else {
            this.playerHp = Math.min(this.maxHp, this.playerHp + 28);
            this.showToast('医疗包 · 生命 +28', COL_GREEN);
            this.playSfx('heal', 0.9);
        }
    }

    private applyBuff(id: string) {
        const def = BUFFS.find(b => b.id === id) || BUFFS[0];
        this.buffTimers[def.id] = 10;
        if (def.id === 'heal') this.playerHp = Math.min(this.maxHp, this.playerHp + 30);
        this.showToast('获得 ' + def.name + ' · ' + def.short + ' · 10秒', this.hexColor(def.color));
        this.playSfx(def.id === 'heal' ? 'heal' : 'levelup', 0.85);
        this.haptic(18);
        this.refreshHudLabels();
    }

    private gainXp(value: number) {
        this.xp += value;
        while (this.xp >= this.xpNext) {
            this.xp -= this.xpNext; this.level++; this.xpNext = 26 + this.level * 13; this.pendingLevels++;
        }
        if (this.pendingLevels > 0 && this.mode === 'playing') this.openUpgrade();
    }

    private resizeLabel(key: string, w: number, h: number, size: number, line?: number) {
        const l = this.labels[key];
        if (!l) return;
        l.fontSize = size;
        l.lineHeight = line || size + 4;
        const ut = l.node.getComponent(UITransform);
        if (ut) ut.setContentSize(w, h);
    }

    private openUpgrade() {
        if (this.mode === 'upgrade' || this.ended) return;
        const pool: { id: string; name: string; desc: string; icon: string; level: number }[] = [];
        for (const u of UPGRADES) {
            const lv = this.upgradeLevels[u.id] || 0;
            if (lv < u.max) pool.push({ id: u.id, name: u.name, desc: u.desc, icon: u.icon, level: lv });
        }
        pool.sort(() => Math.random() - 0.5);
        this.upgradeChoices = pool.slice(0, 3);
        while (this.upgradeChoices.length < 3) this.upgradeChoices.push({ id: 'heal', name: '应急医疗包', desc: '立即恢复 45 点生命', icon: 'heal', level: this.upgradeLevels['heal'] || 0 });
        this.tutorialTimer = 0;
        this.setMode('upgrade');
        const side = this.onlineStarted;
        if (side) {
            this.resizeLabel('uTitle', 214, 30, 21, 26);
            this.resizeLabel('uSub', 214, 20, 10, 14);
            this.resizeLabel('uName', 158, 22, 14, 18);
            this.resizeLabel('uDesc', 158, 36, 10, 13);
            this.resizeLabel('uLv', 158, 18, 9, 13);
            this.text('uTitle', '升级 · Lv.' + this.level);
            this.text('uSub', '选择一项 · 战场继续，可移动开火');
        } else {
            this.resizeLabel('uTitle', 460, 40, 30, 40);
            this.resizeLabel('uSub', 460, 24, 13, 24);
            this.resizeLabel('uName', 330, 28, 20, 28);
            this.resizeLabel('uDesc', 330, 22, 13, 22);
            this.resizeLabel('uLv', 90, 22, 12, 22);
            this.text('uTitle', '战术升级 · Lv.' + this.level);
            this.text('uSub', '选择一项强化 · 已累积 ' + this.pendingLevels + ' 次升级');
        }
        for (let i = 0; i < 3; i++) {
            const c = this.upgradeChoices[i];
            this.text('uIcon' + i, '');
            this.text('uName' + i, c.name);
            this.text('uDesc' + i, c.desc);
            this.text('uLv' + i, c.level > 0 ? 'Lv.' + c.level + ' → ' + (c.level + 1) : '新强化');
            if (side) {
                this.put('uIcon' + i, 80, 180 - i * 100);
                this.put('uName' + i, 168, 199 - i * 100);
                this.put('uDesc' + i, 168, 174 - i * 100);
                this.put('uLv' + i, 168, 148 - i * 100);
            } else {
                this.put('uIcon' + i, -178, 182 - i * 125);
                this.put('uName' + i, 34, 200 - i * 125);
                this.put('uDesc' + i, 34, 168 - i * 125);
                this.put('uLv' + i, 170, 200 - i * 125);
            }
        }
        if (side) {
            this.put('uTitle', 154, 277); this.put('uSub', 154, 250);
        } else {
            this.put('uTitle', 0, 300); this.put('uSub', 0, 264);
        }
        this.playSfx('levelup', 1.0);
    }

    private chooseUpgrade(i: number) {
        if (this.mode !== 'upgrade') return;
        const c = this.upgradeChoices[i];
        if (!c) return;
        const lv = this.upgradeLevels[c.id] || 0;
        this.upgradeLevels[c.id] = lv + 1;
        if (c.id === 'damage') this.damageMult *= 1.24;
        else if (c.id === 'fire_rate') this.fireMult *= 1.18;
        else if (c.id === 'move') this.moveMult *= 1.12;
        else if (c.id === 'max_hp') { this.maxHp += 26; this.playerHp = Math.min(this.maxHp, this.playerHp + 26); }
        else if (c.id === 'magnet') this.magnetRange += 70;
        else if (c.id === 'crit') this.critChance = Math.min(0.7, this.critChance + 0.07);
        else if (c.id === 'range') this.rangeMult *= 1.10;
        else if (c.id === 'bullet_speed') this.bulletSpeedMult *= 1.2;
        else if (c.id === 'heal') this.playerHp = Math.min(this.maxHp, this.playerHp + 45);
        else if (c.id === 'lifesteal') this.lifesteal += 2;
        else if (c.id === 'pierce') this.pierceExtra += 1;
        else if (c.id === 'armor') this.armorReduction = Math.min(0.5, this.armorReduction + 0.1);
        else if (c.id === 'dash') this.dashCdMax = Math.max(0.9, this.dashCdMax * 0.86);
        this.pendingLevels = Math.max(0, this.pendingLevels - 1);
        this.playSfx('ui_confirm', 0.9);
        this.setMode('playing');
        this.showToast('已强化 · ' + c.name, COL_GOLD);
        if (this.pendingLevels > 0) this.scheduleOnce(() => { if (this.mode === 'playing' && this.pendingLevels > 0) this.openUpgrade(); }, 0.25);
    }

    private updateEffects(dt: number) {
        for (let i = this.particles.length - 1; i >= 0; i--) {
            const p = this.particles[i];
            p.life -= dt; p.x += p.vx * dt; p.y += p.vy * dt;
            const k = Math.max(0, 1 - p.drag * dt); p.vx *= k; p.vy *= k;
            if (p.life <= 0) this.particles.splice(i, 1);
        }
        for (let i = this.floaters.length - 1; i >= 0; i--) {
            const f = this.floaters[i];
            f.life -= dt; f.y -= 38 * dt; f.punch = Math.max(1, f.punch - dt * 8);
            if (f.life <= 0) this.floaters.splice(i, 1);
        }
        for (let i = this.pulses.length - 1; i >= 0; i--) { this.pulses[i].life -= dt; if (this.pulses[i].life <= 0) this.pulses.splice(i, 1); }
        for (let i = this.decals.length - 1; i >= 0; i--) { this.decals[i].life -= dt; if (this.decals[i].life <= 0) this.decals.splice(i, 1); }
        for (let i = this.tracers.length - 1; i >= 0; i--) { this.tracers[i].life -= dt; if (this.tracers[i].life <= 0) this.tracers.splice(i, 1); }
        for (let i = this.shells.length - 1; i >= 0; i--) {
            const s = this.shells[i]; s.life -= dt; s.x += s.vx * dt; s.y += s.vy * dt; s.vy += 90 * dt; s.vx *= 0.9; s.vy *= 0.9; s.rot += s.spin * dt;
            if (s.life <= 0) this.shells.splice(i, 1);
        }
        for (let i = this.ghosts.length - 1; i >= 0; i--) { this.ghosts[i].life -= dt; if (this.ghosts[i].life <= 0) this.ghosts.splice(i, 1); }
        for (let i = this.blasts.length - 1; i >= 0; i--) { this.blasts[i].life -= dt; if (this.blasts[i].life <= 0) this.blasts.splice(i, 1); }
        for (let i = this.shockwaves.length - 1; i >= 0; i--) { this.shockwaves[i].life -= dt; if (this.shockwaves[i].life <= 0) this.shockwaves.splice(i, 1); }
        const fxCap = Math.floor((this.fxQuality < 0.8 ? LOW_PARTICLE_CAP : PARTICLE_CAP) * this.fxQuality);
        if (this.particles.length > fxCap) this.particles.splice(0, this.particles.length - fxCap);
        if (this.floaters.length > 26) this.floaters.splice(0, this.floaters.length - 26);
        if (this.pulses.length > 20) this.pulses.splice(0, this.pulses.length - 20);
        if (this.tracers.length > 24) this.tracers.splice(0, this.tracers.length - 24);
        if (this.shells.length > 30) this.shells.splice(0, this.shells.length - 30);
        if (this.ghosts.length > 24) this.ghosts.splice(0, this.ghosts.length - 24);
    }

    // ------------------------------------------------------------ flow
    private onDash() {
        if (this.mode !== 'playing' || (this.ghostBoostTime <= 0 && this.dashCd > 0)) return;
        const ghostMode = this.ghostBoostTime > 0;
        let dx = 0, dy = 0;
        if (len(this.joyX, this.joyY) > 0.2) { dx = this.joyX; dy = this.joyY; }
        else {
            if (this.keys.has(KeyCode.KEY_A)) dx -= 1;
            if (this.keys.has(KeyCode.KEY_D)) dx += 1;
            if (this.keys.has(KeyCode.KEY_S)) dy -= 1;
            if (this.keys.has(KeyCode.KEY_W)) dy += 1;
        }
        const l = len(dx, dy);
        if (l < 0.1) { dx = Math.cos(this.aimAngle); dy = Math.sin(this.aimAngle); }
        else { dx /= l; dy /= l; }
        const oldX = this.px, oldY = this.py;
        this.px = clamp(this.px + dx * 128, PLAY.x, PLAY.x + PLAY.w);
        this.py = clamp(this.py + dy * 128, PLAY.y, PLAY.y + PLAY.h);
        this.resolvePlayerObstacles(oldX, oldY, true);
        this.px = clamp(this.px, PLAY.x, PLAY.x + PLAY.w);
        this.py = clamp(this.py, PLAY.y, PLAY.y + PLAY.h);
        this.invuln = Math.max(this.invuln, 0.5);
        this.dashCd = ghostMode ? 0 : this.dashCdMax;
        const skin = this.currentCharSkin();
        const skinIdx = skin ? Math.max(0, CHAR_SKINS.findIndex(s => s.id === skin.id)) : 0;
        const ghosts = (ghostMode ? 8 : 5) + (skin ? skinIdx % 3 : 0);
        for (let i = 0; i < ghosts; i++) this.ghosts.push({ x: this.px - dx * i * 16, y: this.py - dy * i * 16, rot: 0, life: 0.28, maxLife: 0.28, flash: false, color: this.charFxColor() });
        this.spawnRing(this.px, this.py, this.charFxColor(), 22 + skinIdx % 3 * 6);
        this.playSfx('dash', 0.9); this.haptic(30); this.shake = Math.max(this.shake, 0.06);
    }

    private togglePause() {
        if (this.mode === 'playing' || (this.mode === 'upgrade' && this.onlineStarted)) {
            if (this.onlineStarted) {
                this.onlinePaused = true;
                this.onlinePauseOwner = this.onlineRole;
                this.sendOnline({ t: 'pause', on: true, who: this.onlineRole });
                this.openPauseOverlay(false);
                this.playSfx('ui_click', 0.8);
                return;
            }
            if (this.mode === 'upgrade') return;
            this.openPauseOverlay(false);
            this.playSfx('ui_click', 0.8);
        } else if (this.mode === 'paused') {
            this.resumeFromPause();
        }
    }

    protected openPauseOverlay(remote: boolean) {
        if (this.mode !== 'paused') this.pauseResumeMode = this.mode === 'upgrade' ? 'upgrade' : 'playing';
        this.setMode('paused');
        if (this.onlineStarted) {
            this.text('pTitle', remote ? '对 手 已 暂 停' : '联 机 暂 停');
            this.text('pBody', '战场已冻结 · ' + fmtTime(this.elapsed) + '  ·  击杀 ' + this.kills);
            this.text('pResume', '继 续 对 局');
            this.text('pRestart', '');
            this.text('pQuit', this.onlineKind === 'coop' ? '退 出 合 作' : '投 降 退 出');
        } else {
            this.text('pTitle', this.runEndless ? '无 尽 暂 停' : '战术暂停');
            this.text('pBody', '存活 ' + fmtTime(this.elapsed) + '  ·  击杀 ' + this.kills + '  ·  等级 ' + this.level);
            this.text('pResume', '继 续 作 战');
            this.text('pRestart', this.runEndless ? '再 战 一 次' : '重 新 行 动');
            this.text('pQuit', this.runEndless ? '返回无尽大厅' : '返 回 基 地');
        }
    }

    protected resumeFromPause(broadcast = true) {
        if (this.mode !== 'paused') return;
        if (this.onlineStarted) {
            this.onlinePaused = false;
            this.onlinePauseOwner = '';
            if (broadcast) this.sendOnline({ t: 'pause', on: false });
            if (this.pauseResumeMode === 'upgrade' && this.upgradeChoices.length) this.setMode('upgrade');
            else this.setMode('playing');
        } else {
            this.setMode('playing');
        }
        this.pauseResumeMode = 'playing';
        this.playSfx('ui_click', 0.8);
    }

    private surrenderOnline() {
        if (!this.onlineStarted) { this.leaveRun(); return; }
        this.onlinePaused = false;
        this.onlinePauseOwner = '';
        this.sendOnline({ t: 'pause', on: false });
        this.finishOnline(false, this.onlineKind === 'coop' ? '主动退出合作' : '主动投降');
    }

    private computeRunReward(victory: boolean) {
        // Every completed run pays a 100-coin participation base. Performance
        // adds on top, but the extra part is capped at 30 coins per minute so
        // repeated short runs cannot farm the economy.
        const minutes = Math.max(1 / 60, this.elapsed / 60);
        const perf = this.kills * 0.85 + this.elapsed / 60 * 7 + (victory ? 12 : 0) + this.coinsEarned * 0.12;
        const bonus = Math.min(perf, minutes * 30);
        return clamp(Math.floor(100 + bonus), 100, 200);
    }

    protected finishRun(victory: boolean) {
        if (this.ended) return;
        this.ended = true;
        this.setMode('result');
        this.stopBgm();
        this.playSfx(victory ? 'victory' : 'defeat', 1.2);
        this.bossActive = null; this.bossName = '';
        const reward = this.computeRunReward(victory);
        this.save.coins = Math.max(0, this.save.coins + reward);
        this.save.runs++;
        if (victory && !this.runEndless) this.save.wins++;
        this.save.totalKills += this.kills;
        if (!this.runEndless) this.save.bestTime = Math.max(this.save.bestTime, this.elapsed);
        const onlineSubmit = this.runEndless && this.elapsed > 0 && !this.onlineStarted ? this.submitOnlineScore(this.elapsed) : 'disabled';
        if (this.runEndless && this.elapsed > 0 && !this.onlineStarted) this.recordEndless(this.mapId, this.elapsed);
        this.writeSave();
        if (this.runEndless) {
            const md = this.mapDef(this.mapId);
            this.text('rTitle', '无 尽 终 结');
            const onlineLine = onlineSubmit === 'disabled' ? '本地榜已记录 · 联网榜未配置'
                : onlineSubmit === 'offline' ? '本地榜已记录 · 当前不在 TapTap 环境'
                : onlineSubmit === 'error' ? '本地榜已记录 · 联网榜提交失败'
                : '本地榜已记录 · 正在提交 TapTap 联网榜…';
            this.text('rSub', md.name + ' · ' + onlineLine);
            const best = this.endlessBest(this.mapId);
            const rows = [
                ['生存时间', fmtTime(this.elapsed)],
                ['击杀数量', String(this.kills)],
                ['作战等级', 'Lv.' + this.level],
                ['废土币', '+' + reward],
                ['本图最佳', fmtTime(best)],
            ];
            for (let i = 0; i < 5; i++) { this.text('rRow' + i, rows[i][0] + '      ' + rows[i][1]); this.put('rRow' + i, 0, 140 - i * 52); }
            this.text('rRestart', '再 战 一 次'); this.text('rMenu', '返回无尽大厅');
            this.put('rTitle', 0, 248); this.put('rSub', 0, 208);
            this.put('rRestart', -112, -218); this.put('rMenu', 112, -218);
            this.shake = 0.5;
            return;
        }
        this.text('rTitle', victory ? '行 动 完 成' : '行 动 终 止');
        this.text('rSub', victory ? '你在废土中坚守了整整十分钟 · 无尽模式已解锁' : '信号中断 · 但废土仍记得你的战斗');
        const rows = [
            ['生存时间', fmtTime(this.elapsed)],
            ['击杀数量', String(this.kills)],
            ['作战等级', 'Lv.' + this.level],
            ['废土币', '+' + reward],
            ['历史最佳', fmtTime(this.save.bestTime)],
        ];
        for (let i = 0; i < 5; i++) { this.text('rRow' + i, rows[i][0] + '      ' + rows[i][1]); this.put('rRow' + i, 0, 140 - i * 52); }
        this.text('rRestart', '再 次 行 动'); this.text('rMenu', '返 回 基 地');
        this.put('rTitle', 0, 248); this.put('rSub', 0, 208);
        this.put('rRestart', -112, -218); this.put('rMenu', 112, -218);
        this.shake = 0.5;
    }

    protected showBanner(text: string, color: Color) { this.bannerText = text; this.bannerColor = color; this.bannerTimer = 2.4; this.text('hBanner', text); }
    protected showToast(text: string, color: Color) { this.toastText = text; this.toastTimer = 1.8; this.text('hToast', text); this.text('mToast', text); }

    private refreshHudLabels() {
        const w = WEAPONS[this.weaponIndex];
        this.text('hHp', Math.ceil(this.hudHpVisual) + ' / ' + Math.ceil(this.maxHp));
        this.text('hTimer', fmtTime(this.elapsed));
        this.text('hKills', '击杀 ' + this.kills);
        this.text('hLevel', 'Lv.' + this.level);
        this.text('hWeapon', (w.kind === 'nuke' ? '核弹' : w.name) + '  ' + this.weaponSlotText());
        this.text('hCombo', this.combo > 1 ? '连杀 ×' + this.combo : '');
        this.text('hBoss', this.bossActive ? this.bossName : '');
        this.text('hMode', this.runEndless ? '无尽 · ' + this.mapDef(this.mapId).name : '');
        this.text('hBuff', this.activeBuffText());
        this.text('hTutorial', '');
    }

    protected buffOn(id: string) { return (this.buffTimers[id] || 0) > 0; }
    protected activeBuffText() {
        const all: string[] = [];
        for (const b of BUFFS) if (this.buffOn(b.id)) all.push(b.short + ' ' + Math.ceil(this.buffTimers[b.id]) + 's');
        if (this.fireBoostTime > 0) all.push('火力 ' + Math.ceil(this.fireBoostTime) + 's');
        if (this.ghostBoostTime > 0) all.push('鬼影 ' + Math.ceil(this.ghostBoostTime) + 's');
        if (this.infiniteNukeTime > 0) all.push('核弹 ' + Math.ceil(this.infiniteNukeTime) + 's');
        if (!all.length) return '';
        return all.slice(0, 3).join(' · ') + (all.length > 3 ? '  +' + (all.length - 3) : '');
    }
    private buffDamageMult() { return this.damageMult * (this.buffOn('power') ? 1.5 : 1); }
    private buffFireMult() { return this.fireMult * (this.buffOn('rapid') ? 1.8 : 1); }
    private buffMoveMult() { return this.moveMult * (this.buffOn('haste') ? 1.35 : 1); }
    private buffCritChance() { return Math.min(0.8, this.critChance + (this.buffOn('crit') ? 0.25 : 0)); }
    private buffMagnetRange() { return this.magnetRange + (this.buffOn('magnet') ? 120 : 0); }
    private buffArmorReduction() { return Math.min(0.65, this.armorReduction + (this.buffOn('armor') ? 0.3 : 0)); }
    private buffLifesteal() { return this.lifesteal + (this.buffOn('vamp') ? 4 : 0); }
    private buffRegen() { return this.regen + (this.buffOn('heal') ? 3 : 0); }

    // ------------------------------------------------------------ audio
    protected playSfx(name: string, volume = 0.8) {
        if (!this.audioReady || !this.sfxSource) return;
        const clip = this.audioMap[name];
        if (!clip) { this.requestAudio(name); return; }
        try { this.sfxSource.playOneShot(clip, volume); } catch (e) { /* ignore */ }
    }

    private mapBgmName(mapId = this.mapId): string {
        switch (String(mapId || '').toLowerCase()) {
            case 'industrial': return 'bgm_industrial';
            case 'ruins': return 'bgm_ruins';
            case 'metro': return 'bgm_metro';
            case 'core': return 'bgm_core';
            default: return 'bgm_wasteland';
        }
    }

    private currentBgmName(): string {
        if (this.mode === 'playing') return this.bossActive ? 'bgm_boss' : this.mapBgmName();
        return 'bgm_menu';
    }

    private bgmVolume(name: string): number {
        if (name === 'bgm_menu') return 0.62;
        if (name === 'bgm_boss') return 0.52;
        return 0.48;
    }

    private playBgm(name: string) {
        if (!this.ready || !this.audioReady) return;
        if (this.bgmName === name && this.bgmSource && this.bgmSource.clip === this.audioMap[name]) {
            if (!this.bgmSource.playing) { try { this.bgmSource.play(); } catch (e) { /* ignore */ } }
            return;
        }
        const clip = this.audioMap[name];
        if (!clip) {
            this.bgmName = name;
            this.requestAudio(name, (loaded) => {
                if (loaded && this.audioReady && this.bgmName === name) this.playBgm(name);
            });
            return;
        }
        if (!this.bgmSource) this.createAudioSources();
        this.bgmName = name;
        this.bgmSource.stop();
        this.bgmSource.clip = clip;
        this.bgmSource.loop = true;
        this.bgmSource.volume = this.bgmVolume(name);
        this.releaseBgmCache(name);
        if (this.audioReady) { try { this.bgmSource.play(); } catch (e) { /* ignore */ } }
    }

    private stopBgm() { this.bgmName = ''; if (this.bgmSource) this.bgmSource.stop(); }

    private unlockAudio() {
        if (!this.audioReady) {
            this.audioReady = true;
            this.createAudioSources();
            this.bgmName = '';
            this.loadAudio();
            if (this.mode === 'menu' || this.mode === 'playing') this.playBgm(this.currentBgmName());
        }
    }

    private createAudioSources(): boolean {
        if (this.bgmSource && this.sfxSource) return true;
        const n1 = this.node2('Bgm', this.node);
        const n2 = this.node2('Sfx', this.node);
        this.bgmSource = n1.addComponent(AudioSource);
        this.sfxSource = n2.addComponent(AudioSource);
        return true;
    }

    protected haptic(ms: number) {
        try {
            const api = (globalThis as any).tap;
            if (api && typeof api.vibrateShort === 'function') {
                if (ms >= 180 && typeof api.vibrateLong === 'function') {
                    api.vibrateLong({});
                    setTimeout(() => { try { api.vibrateShort({ type: 'heavy' }); } catch (e) { /* ignore */ } }, 140);
                } else {
                    api.vibrateShort({ type: ms >= 45 ? 'heavy' : (ms >= 20 ? 'medium' : 'light') });
                }
                return;
            }
            const nav: any = navigator;
            if (nav && nav.vibrate) nav.vibrate(Math.max(15, ms));
        } catch (e) { /* ignore */ }
    }

    // ------------------------------------------------------------ input
    private touchLocal(e: EventTouch): { x: number; y: number } {
        const ui = e.getUILocation();
        const p = new Vec3(ui.x, ui.y, 0);
        const local = this.rootUt.convertToNodeSpaceAR(p);
        return { x: local.x, y: local.y };
    }

    private tryCombatBoost(kind: 'fire' | 'ghost') {
        if (this.adTimer > 0) return;
        if (this.onlineStarted) { this.showToast('联机模式禁用无限火力与鬼影迷踪', COL_RED); return; }
        const active = kind === 'fire' ? this.fireBoostTime : this.ghostBoostTime;
        const cd = kind === 'fire' ? this.fireBoostCd : this.ghostBoostCd;
        if (active > 0) {
            this.showToast((kind === 'fire' ? '无限火力' : '鬼影迷踪') + '生效中 · 剩余 ' + Math.ceil(active) + ' 秒', COL_GOLD);
            return;
        }
        if (cd > 0) {
            this.showToast((kind === 'fire' ? '无限火力' : '鬼影迷踪') + '冷却中 · 还需 ' + Math.ceil(cd) + ' 秒', COL_MUTED);
            return;
        }
        this.beginAd(kind === 'fire' ? 'fireBoost' : 'ghostBoost', '');
    }

    private onTouchStart(e: EventTouch) {
        this.unlockAudio();
        this.playBgm(this.currentBgmName());
        if (this.adTimer > 0) return;
        const p = this.touchLocal(e);
        if (this.boostMenuOpen && this.mode === 'playing') {
            this.boostMenuTap(p);
            return;
        }
        const id = (e as any).getID ? (e as any).getID() : 0;
        if (this.mode === 'armory') {
            if (this.armoryTouchId >= 0) return;
            this.armoryTouchId = id;
            this.armoryTouchX = p.x; this.armoryTouchY = p.y;
            this.armorySwiped = false; this.armoryDragOffset = 0;
            return;
        }
        if (this.mode === 'endlessMenu') { this.endlessTap(p.x, p.y); return; }
        if (this.mode === 'onlineMenu') { this.onlineTap(p.x, p.y); return; }
        if (this.mode === 'friendRoom') { this.friendTap(p.x, p.y); return; }
        if (this.mode === 'friendJoin') { this.friendJoinTap(p.x, p.y); return; }
        if (this.mode === 'settings') { this.settingsTap(p.x, p.y); return; }
        if (this.mode === 'revive') { this.reviveTap(p.x, p.y); return; }
        if (this.mode === 'menu') {
            this.menuTouchId = id;
            this.menuTouchX = p.x; this.menuTouchY = p.y;
            this.menuLastX = p.x; this.menuLastY = p.y;
            this.menuSwiped = false;
            if (Math.abs(p.y - 130) <= 80) this.menuTouchSection = 'char';
            else if (Math.abs(p.y + 48) <= 48) this.menuTouchSection = 'map';
            else if (Math.abs(p.y + 305) <= 48) this.menuTouchSection = 'meta';
            else this.menuTouchSection = '';
            return;
        }
        if (this.mode === 'playing') {
            if (!this.onlineStarted && dist(p.x, p.y, -224, 210) <= 54) { this.openBoostMenu(); return; }
            if (dist(p.x, p.y, 228, -190) <= 32) { this.toggleControlMode(); return; }
            const nukeMode = WEAPONS[this.weaponIndex].kind === 'nuke';
            if ((this.controlMode === 'manual' || nukeMode) && dist(p.x, p.y, 172, -300) <= (nukeMode ? 70 : 64)) {
                if (this.manualFiring) return;
                this.manualFiring = true;
                this.manualFireId = id;
                // Anchor the aim stick at the actual press point. Do not feed
                // this press position into the aim angle: pressing near the rim
                // must not rotate the gun before the thumb has moved.
                this.manualAimStartX = p.x;
                this.manualAimStartY = p.y;
                this.manualAimKnobX = 0; this.manualAimKnobY = 0;
                this.manualAimDragDist = 0;
                this.manualAimHasDirection = false;
                this.manualAimTargetAngle = this.aimAngle;
                this.manualFirePress();
                return;
            }
            if (len(p.x + 170, p.y + 350) <= 100) {
                this.joystickActive = true;
                this.joystickId = id;
                this.updateJoystick(p.x, p.y);
                return;
            }
            if (dist(p.x, p.y, 70, -405) <= 48) { this.onDash(); return; }
            if (dist(p.x, p.y, 230, -405) <= 34 || (Math.abs(p.x - 230) <= 32 && Math.abs(p.y + 447) <= 14)) { this.cycleWeapon(); return; }
            if (dist(p.x, p.y, 238, 450) <= 32) { this.togglePause(); return; }
        } else if (this.mode === 'upgrade') {
            if (this.onlineStarted) {
                // Co-op / 1v1 upgrade is a non-blocking side tray: the normal
                // fire, movement, dash and weapon controls stay available
                // outside the three card rows.
                const nukeMode = WEAPONS[this.weaponIndex].kind === 'nuke';
                if ((this.controlMode === 'manual' || nukeMode) && dist(p.x, p.y, 172, -300) <= (nukeMode ? 70 : 64)) {
                    if (!this.manualFiring) {
                        this.manualFiring = true;
                        this.manualFireId = id;
                        this.manualAimStartX = p.x;
                        this.manualAimStartY = p.y;
                        this.manualAimKnobX = 0; this.manualAimKnobY = 0;
                        this.manualAimDragDist = 0;
                        this.manualAimHasDirection = false;
                        this.manualAimTargetAngle = this.aimAngle;
                        this.manualFirePress();
                    }
                    return;
                }
                if (len(p.x + 170, p.y + 350) <= 100) {
                    this.joystickActive = true;
                    this.joystickId = id;
                    this.updateJoystick(p.x, p.y);
                    return;
                }
                if (dist(p.x, p.y, 70, -405) <= 48) { this.onDash(); return; }
                if (dist(p.x, p.y, 230, -405) <= 34 || (Math.abs(p.x - 230) <= 32 && Math.abs(p.y + 447) <= 14)) { this.cycleWeapon(); return; }
                if (dist(p.x, p.y, 238, 450) <= 32) { this.togglePause(); return; }
                for (let i = 0; i < 3; i++) if (Math.abs(p.y - (180 - i * 100)) <= 46 && p.x >= 52 && p.x <= 256) { this.chooseUpgrade(i); return; }
            } else {
                for (let i = 0; i < 3; i++) if (Math.abs(p.y - (182 - i * 125)) <= 56 && Math.abs(p.x) <= 225) { this.chooseUpgrade(i); return; }
            }
        } else if (this.mode === 'paused') {
            if (this.onlineStarted) {
                if (this.inRect(p, 0, 20, 300, 50)) { this.resumeFromPause(); return; }
                if (this.inRect(p, 0, -60, 300, 50)) { this.surrenderOnline(); return; }
                return;
            }
            if (this.inRect(p, 0, 20, 300, 50)) { this.resumeFromPause(); return; }
            if (this.inRect(p, 0, -60, 300, 50)) { this.startRun(this.runEndless); return; }
            if (this.inRect(p, 0, -140, 300, 50)) { this.leaveRun(); return; }
        } else if (this.mode === 'result') {
            if (this.inRect(p, -112, -218, 200, 52)) {
                if (this.onlineStarted || this.onlineKind) {
                    this.closeOnline();
                    this.openOnline();
                } else this.startRun(this.runEndless);
                return;
            }
            if (this.inRect(p, 112, -218, 200, 52)) { this.leaveRun(); return; }
        }
    }

    private onTouchMove(e: EventTouch) {
        const p = this.touchLocal(e);
        const id = (e as any).getID ? (e as any).getID() : 0;
        if (this.mode === 'armory' && id === this.armoryTouchId) {
            if (this.armoryDetail) return;
            const dx = p.x - this.armoryTouchX;
            const dy = p.y - this.armoryTouchY;
            if (Math.abs(dx) > 10 || Math.abs(dy) > 10) this.armorySwiped = true;
            this.armoryDragOffset = Math.abs(dy) > Math.abs(dx) ? clamp(dy, -30, 30) : 0;
            return;
        }
        if (this.mode === 'menu' && id === this.menuTouchId && this.menuTouchSection) {
            const dx = p.x - this.menuLastX;
            const dy = p.y - this.menuLastY;
            this.menuLastX = p.x; this.menuLastY = p.y;
            if (Math.abs(dx) > 1 || Math.abs(p.x - this.menuTouchX) > 8) {
                const sec = this.menuTouchSection as 'char' | 'map' | 'meta';
                const lim = this.menuLimit(sec);
                this.menuScroll[sec] = clamp(this.menuScroll[sec] - dx / MENU_CARD_STEP, 0, lim);
                this.menuScrollTarget[sec] = this.menuScroll[sec];
                if (Math.abs(p.x - this.menuTouchX) > 7 || Math.abs(dy) > 7) this.menuSwiped = true;
            }
            return;
        }
        if (this.manualFiring && id === this.manualFireId) {
            if (WEAPONS[this.weaponIndex].kind !== 'nuke') this.updateManualAimFromTouch(p.x, p.y);
            return;
        }        if (!this.joystickActive) return;
        if (id !== this.joystickId) return;
        this.updateJoystick(p.x, p.y);
    }

    private onTouchEnd(e: EventTouch) {
        const id = (e as any).getID ? (e as any).getID() : 0;
        if (this.mode === 'armory' && id === this.armoryTouchId) {
            const p = this.touchLocal(e);
            const dx = p.x - this.armoryTouchX;
            const dy = p.y - this.armoryTouchY;
            this.armoryTouchId = -1;
            if (this.armorySwiped) {
                this.armorySwiped = false;
                const ax = Math.abs(dx), ay = Math.abs(dy);
                if (Math.max(ax, ay) >= 46) {
                    const dir = ax >= ay ? (dx < 0 ? 1 : -1) : (dy < 0 ? 1 : -1);
                    this.flipArmoryPage(dir);
                }
                // A drag that did not cross the page threshold springs back instead of tapping.
                return;
            }
            this.armoryDragOffset = 0;
            if (dist(p.x, p.y, this.armoryTouchX, this.armoryTouchY) <= 18) this.armoryTap(p.x, p.y);
            return;
        }
        if (this.mode === 'menu' && id === this.menuTouchId) {
            const p = this.touchLocal(e);
            if (this.menuSwiped && this.menuTouchSection) {
                const sec = this.menuTouchSection as 'char' | 'map' | 'meta';
                this.menuScrollTarget[sec] = clamp(Math.round(this.menuScroll[sec]), 0, this.menuLimit(sec));
            } else if (!this.menuSwiped) {
                // 使用按下时的坐标判定，避免鼠标/触摸抬起坐标偏移导致按钮点不中
                this.menuTap(this.menuTouchX, this.menuTouchY);
            }
            this.menuTouchId = -1;
            this.menuTouchSection = '';
            return;
        }
        if (this.joystickActive && id === this.joystickId) {
            this.joystickActive = false; this.joyX = 0; this.joyY = 0; this.joyKnobX = 0; this.joyKnobY = 0;
        }
        if (this.manualFiring && id === this.manualFireId) {
            this.manualFiring = false; this.manualFireId = -1;
            this.manualAimKnobX = 0; this.manualAimKnobY = 0;
            this.manualAimDragDist = 0; this.manualAimHasDirection = false;
            this.manualAimTargetAngle = this.aimAngle;
        }
    }

    private updateJoystick(x: number, y: number) {
        const dx = x + 170, dy = y + 350;
        const l = len(dx, dy);
        const maxR = 72;
        const k = l > maxR ? maxR / l : 1;
        this.joyKnobX = dx * k; this.joyKnobY = dy * k;
        this.joyX = clamp(dx / maxR, -1, 1);
        this.joyY = clamp(dy / maxR, -1, 1);
        const jl = len(this.joyX, this.joyY);
        if (jl > 1) { this.joyX /= jl; this.joyY /= jl; }
    }

    protected inRect(p: { x: number; y: number }, cx: number, cy: number, w: number, h: number) {
        return Math.abs(p.x - cx) <= w / 2 && Math.abs(p.y - cy) <= h / 2;
    }

    protected menuCardX(kind: 'char' | 'map' | 'meta', index: number) {
        return (index - this.menuScroll[kind] - 1) * MENU_CARD_STEP;
    }

    private menuTap(x: number, y: number) {
        if (Math.abs(x - 240) <= 34 && Math.abs(y - 448) <= 16) { this.openSettings(); return; }
        if (this.inRect({ x, y }, 192, -155, 110, 100)) { this.openOnline(); return; }
        const charBase = this.menuStart('char');
        const mapBase = this.menuStart('map');
        const metaBase = this.menuStart('meta');
        for (let i = 0; i < 4; i++) {
            const ci = charBase + i, mi = mapBase + i, metaI = metaBase + i;
            const charX = this.menuCardX('char', ci);
            const mapX = this.menuCardX('map', mi);
            const metaX = this.menuCardX('meta', metaI);
            if (Math.abs(x - charX) <= 76 && Math.abs(y - 130) <= 80 && ci < CHARS.length) {
                this.selectCharacter(CHARS[ci].id);
                return;
            }
            if (Math.abs(x - metaX) <= 76 && Math.abs(y + 305) <= 48 && metaI < META_DEFS.length) {
                this.buyMeta(metaI);
                return;
            }
            if (Math.abs(x - mapX) <= 76 && Math.abs(y + 48) <= 46 && mi < MAPS.length) {
                this.selectMap(MAPS[mi].id);
                return;
            }
        }
        if (this.inRect({ x, y }, -170, -417, 160, 46)) { this.openArmory('char'); return; }
        if (this.inRect({ x, y }, 0, -417, 160, 46)) {
            if (this.endlessUnlocked()) this.openEndless();
            else this.showToast('先完成任意战区的 10 分钟挑战，才能开启无尽模式', COL_RED);
            return;
        }
        if (this.inRect({ x, y }, 127, -417, 76, 46)) {
            this.beginAd('trial', '');
            return;
        }
        if (this.inRect({ x, y }, 209, -417, 82, 46)) {
            this.beginAd('nuke', '');
            return;
        }
        if (this.inRect({ x, y }, 0, -155, 270, 64)) { this.unlockAudio(); this.startRun(); }
    }

    private openSettings() {
        if (!this.cloudInitDone) this.initTapCloudSave();
        this.setMode('settings');
        this.updateTapProfileLabels();
        this.initTapProfile(false);
        this.playSfx('ui_click', 0.65);
    }

    protected updateTapProfileLabels() {
        const hasTap = !!this.tapApi();
        let nameText = this.tapName;
        if (!nameText) {
            if (this.tapProfileLoading) nameText = '正在读取 TapTap 资料…';
            else if (!hasTap) nameText = '浏览器预览 · 无 TapTap';
            else if (this.tapProfileStatus === 'login_failed') nameText = 'TapTap 登录失败';
            else if (this.tapProfileStatus === 'auth_required') nameText = this.tapLoginFailed ? 'TapTap 授权读取失败' : 'TapTap 未授权';
            else if (this.tapProfileStatus === 'error') nameText = 'TapTap 资料读取失败';
            else nameText = '未登录 TapTap';
        }
        this.text('sNameValue', nameText);
        this.text('sIdValue', this.tapUserId || (this.tapProfileStatus === 'ready' ? '需服务端换取' : '—'));
        let msg = 'TapTap 账号资料 · 自动读取';
        let color = C(171, 219, 255);
        if (this.tapProfileStatus === 'loading') { msg = '正在连接 TapTap…'; color = C(171, 219, 255); }
        else if (this.tapProfileStatus === 'ready' && this.tapUserId) { msg = '已连接 TapTap · 昵称与 ID 不可修改'; color = C(139, 211, 180); }
        else if (this.tapProfileStatus === 'ready') { msg = '已读取昵称 · TapTap ID 需服务端换取'; color = C(255, 214, 128); }
        else if (this.tapProfileStatus === 'auth_required') { msg = '首次显示昵称需点下方“授权读取”'; color = C(255, 214, 128); }
        else if (this.tapProfileStatus === 'error') { msg = 'TapTap 资料读取失败 · 点下方重试'; color = C(236, 132, 112); }
        else if (this.tapProfileStatus === 'login_failed') { msg = 'TapTap 登录失败 · 点下方重试'; color = C(236, 132, 112); }
        else if (this.tapProfileStatus === 'off') { msg = '当前不是 TapTap 小游戏环境 · 仅显示本机资料'; color = C(144, 160, 158); }
        else if (this.tapUserId) { msg = 'TapTap 资料已缓存 · 点下方刷新'; color = C(171, 219, 255); }
        this.text('sPreview', msg);
        this.text('sSave', this.tapProfileStatus === 'auth_required' ? '授 权 读 取' : '刷 新 资 料');
        let hint = '昵称与 ID 由 TapTap 账号提供 · 不可修改';
        if (!hasTap) hint = 'TapTap 账号只在 TapTap 小游戏客户端内可用';
        else if (this.tapProfileStatus === 'auth_required') hint = this.tapLoginFailed ? '授权后仍无昵称时，请确认 TapTap 已登录账号' : '第一次读取昵称需要你在授权弹窗中同意';
        else if (this.tapProfileStatus === 'ready' && !this.tapUserId) hint = '昵称已读取 · OpenID 需要服务端换取';
        else if (this.tapProfileStatus === 'error') hint = '点“刷新资料”重试 · 若仍失败请检查 TapTap 登录';
        else if (this.tapProfileStatus === 'login_failed') hint = '请确认 TapTap 客户端已登录账号后重试';
        this.text('sHint', hint);
        const lab = this.label('sPreview');
        if (lab) lab.color = color;
        const nameLab = this.label('sNameValue');
        if (nameLab) nameLab.color = this.tapName ? COL_TEXT : COL_MUTED;
        const idLab = this.label('sIdValue');
        if (idLab) idLab.color = this.tapUserId ? C(171, 219, 255) : COL_MUTED;
    }

    private shortTapId(id: string) {
        const clean = (id || '').trim();
        return clean.length <= 14 ? clean : 'TT-' + clean.slice(-11);
    }

    protected tapApi(): any {
        try { return (globalThis as any).tap; } catch (e) { return null; }
    }

    protected ensureTapLogin(onReady?: () => void): boolean {
        if (this.tapLoginReady) { if (onReady) onReady(); return true; }
        if (this.tapLoginFailed) return false;
        const api = this.tapApi();
        if (!api || typeof api.login !== 'function') return false;
        if (onReady) this.tapLoginWaiters.push(onReady);
        if (this.tapLoginPending) return true;
        this.tapLoginPending = true;
        try {
            api.login({
                timeout: 10000,
                success: (res: any) => {
                    this.tapLoginReady = true;
                    this.tapLoginPending = false;
                    this.tapLoginFailed = false;
                    // The mini-game SDK normally returns only a code here, but some
                    // client versions also include the account ID. Keep it when present.
                    const loginId = String((res && (res.openId || res.openid || res.unionId || res.unionid || res.userId)) || '').trim().slice(0, 64);
                    if (loginId && !this.tapUserId) {
                        this.tapUserId = loginId;
                        this.save.tapId = loginId;
                        this.writeSave();
                        if (this.mode === 'settings') this.updateTapProfileLabels();
                    }
                    const waiters = this.tapLoginWaiters.slice();
                    this.tapLoginWaiters.length = 0;
                    for (const fn of waiters) { try { fn(); } catch (e) { console.warn('tap login waiter failed', e); } }
                },
                fail: (err: any) => {
                    this.tapLoginPending = false;
                    this.tapLoginFailed = true;
                    this.tapLoginWaiters.length = 0;
                    this.tapLastError = String((err && (err.errMsg || err.message || err.code)) || 'login failed').slice(0, 80);
                    console.warn('[TapTap] login failed:', this.tapLastError);
                    // Keep the native user-info button alive: profile authorization
                    // may still work even when the login-code call fails.
                    if (!this.tapInfoButton && (this.tapProfileStatus === 'loading' || this.tapProfileStatus === 'auth_required')) {
                        this.tapProfileLoading = false;
                        this.tapProfileStatus = 'login_failed';
                        this.updateTapProfileLabels();
                    }
                    if (this.mode === 'endlessMenu') {
                        this.lbStatus = 'offline';
                        this.lbMessage = 'TapTap 登录失败 · 当前为本机记录';
                        this.renderLocalBoard();
                        this.updateOnlineLabels();
                    }
                },
            });
            return true;
        } catch (e) {
            this.tapLoginPending = false;
            this.tapLoginFailed = true;
            this.tapLoginWaiters.length = 0;
            return false;
        }
    }

    private initTapProfile(force = false) {
        if (this.tapProfileLoading && !force) return;
        if (force) {
            this.tapLoginFailed = false;
            this.tapProfileTouched = false;
            this.tapLastError = '';
            this.tapAuthorizeTried = false;
            this.destroyTapInfoButton();
        }
        if (!force && this.tapProfileTouched && (this.tapProfileStatus === 'ready' || this.tapProfileStatus === 'idle')) {
            this.updateTapProfileLabels();
            return;
        }
        const api = this.tapApi();
        if (!api || typeof api.getUserInfo !== 'function') {
            this.tapProfileStatus = this.tapUserId ? 'idle' : 'off';
            this.tapProfileLoading = false;
            this.updateTapProfileLabels();
            return;
        }
        this.tapProfileTouched = true;
        this.tapProfileLoading = true;
        this.tapProfileStatus = 'loading';
        this.updateTapProfileLabels();
        // Login is used by leaderboards/cloud save, but user profile authorization
        // is independent. Never let a login failure block the settings page.
        this.ensureTapLogin();
        this.prepareTapUserInfo();
    }

    private prepareTapUserInfo() {
        if (this.mode !== 'settings') return;
        const api = this.tapApi();
        if (!api) {
            this.tapProfileLoading = false;
            this.tapProfileStatus = 'off';
            this.updateTapProfileLabels();
            return;
        }
        // Try the direct read first. On clients where the player is already
        // authorized this returns immediately; if it fails we expose a native
        // TapTap user-info button over the same refresh area.
        this.fetchTapUserInfo();
    }

    private fetchTapUserInfo() {
        const api = this.tapApi();
        if (!api || typeof api.getUserInfo !== 'function') {
            this.onTapProfileFail({ errMsg: 'getUserInfo unavailable' });
            return;
        }
        this.tapProfileLoading = true;
        this.tapProfileStatus = 'loading';
        this.updateTapProfileLabels();
        try {
            api.getUserInfo({
                withCredentials: true,
                success: (res: any) => this.applyTapUserInfo(res),
                fail: (err: any) => this.onTapProfileFail(err),
            });
        } catch (e) {
            this.onTapProfileFail(e);
        }
    }

    private applyTapUserInfo(res: any) {
        this.destroyTapInfoButton();
        this.tapProfileLoading = false;
        const u = (res && res.userInfo) ? res.userInfo : (res || {});
        let name = String(u.name || u.nickName || u.nickname || u.userName || u.nick || '').trim().slice(0, 24);
        let id = String(u.openId || u.openid || u.unionId || u.unionid || u.userId || u.id || '').trim().slice(0, 64);
        if (!id && res) {
            id = String(res.openId || res.openid || res.unionId || res.unionid || '').trim().slice(0, 64);
        }
        if (!id && res && typeof res.rawData === 'string' && res.rawData.indexOf('{') >= 0) {
            try {
                const raw = JSON.parse(res.rawData);
                id = String(raw.openId || raw.openid || raw.unionId || raw.unionid || '').trim().slice(0, 64);
                if (!name) name = String(raw.name || raw.nickName || raw.nickname || '').trim().slice(0, 24);
            } catch (e) {
                // rawData is only a fallback.
            }
        }
        if (!name && !id) {
            this.onTapProfileFail({ errMsg: 'empty userInfo' });
            return;
        }
        if (name) this.tapName = name;
        if (id) this.tapUserId = id;
        if (name) this.save.profileName = name.slice(0, 12);
        if (id) this.save.profileId = this.shortTapId(id);
        this.save.tapName = this.tapName;
        this.save.tapId = this.tapUserId;
        this.tapProfileStatus = 'ready';
        this.tapLastError = '';
        this.tapAuthorizeTried = false;
        this.writeSave();
        this.updateTapProfileLabels();
    }

    private onTapProfileFail(err: any) {
        this.destroyTapInfoButton();
        this.tapProfileLoading = false;
        this.tapLastError = String((err && (err.errMsg || err.message || err.code)) || 'unknown').slice(0, 80);
        console.warn('[TapTap] profile read failed:', this.tapLastError);
        this.tapProfileStatus = 'auth_required';
        this.updateTapProfileLabels();
        if (!this.ensureTapInfoButton() && !this.requestTapAuthorize()) {
            this.tapProfileStatus = 'error';
            this.updateTapProfileLabels();
        }
    }

    private requestTapAuthorize(): boolean {
        if (this.tapAuthorizeTried) return false;
        const api = this.tapApi();
        if (!api || typeof api.authorize !== 'function') return false;
        this.tapAuthorizeTried = true;
        try {
            api.authorize({
                scope: 'scope.userInfo',
                success: () => this.fetchTapUserInfo(),
                fail: (err: any) => {
                    this.tapProfileLoading = false;
                    this.tapProfileStatus = 'error';
                    this.tapLastError = String((err && (err.errMsg || err.message || err.code)) || 'authorize failed').slice(0, 80);
                    console.warn('[TapTap] authorize failed:', this.tapLastError);
                    this.updateTapProfileLabels();
                },
            });
            return true;
        } catch (e) {
            this.tapAuthorizeTried = false;
            return false;
        }
    }

    private ensureTapInfoButton(): boolean {
        if (this.tapInfoButton) return true;
        if (this.mode !== 'settings') return false;
        const api = this.tapApi();
        if (!api || typeof api.createUserInfoButton !== 'function') return false;
        const sysInfo = typeof api.getSystemInfoSync === 'function' ? api.getSystemInfoSync() : null;
        const winW = (sysInfo && Number(sysInfo.windowWidth)) || 412;
        const winH = (sysInfo && Number(sysInfo.windowHeight)) || 915;
        const scale = Math.min(winW / W, winH / H);
        const ox = (winW - W * scale) / 2;
        const oy = (winH - H * scale) / 2;
        // The refresh button occupies x -150..150 and y -46..8 in the 540x960 UI.
        const left = ox + (W / 2 - 150) * scale;
        const top = oy + (H / 2 - 8) * scale;
        const width = 300 * scale;
        const height = 54 * scale;
        try {
            const btn = api.createUserInfoButton({
                type: 'text',
                text: '授 权 读 取',
                withCredentials: true,
                style: {
                    left, top, width, height,
                    // TapTap's native button does not accept rgba() alpha here;
                    // an unsupported color falls back to a solid red block. Use
                    // the same opaque teal as the in-game refresh button instead.
                    backgroundColor: '#1E3641',
                    borderColor: '#8BD3FF',
                    color: '#8BD3FF',
                    borderWidth: 1,
                    borderRadius: 10,
                    textAlign: 'center',
                    fontSize: Math.max(12, Math.round(17 * scale)),
                    lineHeight: Math.round(height),
                },
            });
            if (!btn) return false;
            this.tapInfoButton = btn;
            if (typeof btn.onTap === 'function') {
                btn.onTap((res: any) => {
                    this.destroyTapInfoButton();
                    if (res && res.errMsg && String(res.errMsg).indexOf(':ok') < 0 && !res.userInfo) {
                        this.tapProfileStatus = 'auth_required';
                        this.tapLastError = String(res.errMsg).slice(0, 80);
                        this.updateTapProfileLabels();
                        this.ensureTapInfoButton();
                        this.showToast('没有获得 TapTap 授权，可再点一次', C(236, 132, 112));
                        return;
                    }
                    if (res && res.userInfo) {
                        this.applyTapUserInfo(res);
                    } else {
                        // Some TapTap clients return only an auth success code from
                        // the native button; read the profile again after the tap.
                        this.fetchTapUserInfo();
                    }
                });
            }
            if (typeof btn.show === 'function') btn.show();
            return true;
        } catch (e) {
            console.warn('[TapTap] createUserInfoButton failed', e);
            this.tapInfoButton = null;
            return false;
        }
    }

    private destroyTapInfoButton() {
        const btn = this.tapInfoButton;
        this.tapInfoButton = null;
        if (!btn) return;
        try { if (typeof btn.hide === 'function') btn.hide(); } catch (e) { /* ignore */ }
        try { if (typeof btn.destroy === 'function') btn.destroy(); } catch (e) { /* ignore */ }
    }

    private settingsTap(x: number, y: number) {
        if (Math.abs(x) <= 210 && Math.abs(y - 85) <= 15) {
            if (this.cloudStatus === 'off') {
                this.showToast('云存档未连接 · 当前为本机存档', COL_MUTED);
            } else {
                this.cloudSyncNow(true);
                this.showToast('正在同步云存档…', C(171, 219, 255));
            }
            return;
        }
        if (Math.abs(x) <= 160 && Math.abs(y + 20) <= 29) {
            if ((this.tapProfileStatus === 'auth_required' || this.tapProfileStatus === 'error') && !this.tapInfoButton) {
                this.tapAuthorizeTried = false;
                if (this.requestTapAuthorize()) {
                    this.showToast('正在请求 TapTap 账号授权…', C(171, 219, 255));
                    return;
                }
            }
            this.initTapProfile(true);
            this.showToast('正在读取 TapTap 账号资料…', C(171, 219, 255));
            return;
        }
        if (Math.abs(x) <= 90 && Math.abs(y + 90) <= 21) {
            this.closeSettings(false);
        }
    }

    private closeSettings(saved: boolean) {
        this.setMode('menu');
        this.refreshMenu();
        if (!saved) this.showToast('已关闭设置', COL_MUTED);
    }


    private onKeyDown(e: EventKeyboard) {
        this.unlockAudio();
        if (this.adTimer > 0) return;
        if (this.mode === 'armory' && e.keyCode === KeyCode.ESCAPE) { this.closeArmory(); return; }
        if (this.mode === 'endlessMenu' && e.keyCode === KeyCode.ESCAPE) { this.closeEndless(); return; }
        if (this.mode === 'settings' && e.keyCode === KeyCode.ESCAPE) { this.closeSettings(false); return; }
        if (this.mode === 'revive' && e.keyCode === KeyCode.ESCAPE) { this.finishRun(false); return; }
        this.keys.add(e.keyCode);
        if (e.keyCode === KeyCode.ESCAPE || e.keyCode === KeyCode.KEY_P) { this.togglePause(); return; }
        if (this.mode !== 'playing') return;
        if (e.keyCode === KeyCode.KEY_Q || e.keyCode === KeyCode.TAB) this.cycleWeapon();
        else if (e.keyCode === KeyCode.SPACE || e.keyCode === KeyCode.SHIFT_LEFT) this.onDash();
        else if (e.keyCode === KeyCode.KEY_F) this.manualFirePress();
        else if (e.keyCode === KeyCode.KEY_M) this.toggleControlMode();
        else if (e.keyCode === KeyCode.DIGIT_1) this.selectWeapon(0);
        else if (e.keyCode === KeyCode.DIGIT_2) this.selectWeapon(1);
        else if (e.keyCode === KeyCode.DIGIT_3) this.selectWeapon(2);
        else if (e.keyCode === KeyCode.DIGIT_4) this.selectWeapon(3);
        else if (e.keyCode === KeyCode.DIGIT_5) this.selectWeapon(4);
        else if (e.keyCode === KeyCode.DIGIT_6) this.selectWeapon(5);
        else if (e.keyCode === KeyCode.DIGIT_7) this.selectWeapon(6);
        else if (e.keyCode === KeyCode.DIGIT_8) this.selectWeapon(7);
    }

    private onKeyUp(e: EventKeyboard) { this.keys.delete(e.keyCode); }

    // ------------------------------------------------------------ drawing helpers
    // ------------------------------------------------------------ character models


    // Thin compatibility wrappers around render/GraphicsPainter and render/*Art.
    // Gameplay/UI code keeps calling these instance methods; the drawing itself lives in modules.







    // ------------------------------------------------------------ menu





    // ------------------------------------------------------------ hud

    // ------------------------------------------------------------ world



    protected syncEnemies() {
        for (const e of this.enemies) {
            if (!e.used) { e.node.active = false; continue; }
            let key = e.kind;
            if (e.boss > 0) key = e.kind;
            const frames = [this.frameMap[key + '_0'] || this.frameMap['walker_0'], this.frameMap[key + '_1'] || this.frameMap['walker_1']];
            const flashFrames = [this.frameMap[key + '_0_flash'] || this.frameMap['walker_0_flash'], this.frameMap[key + '_1_flash'] || this.frameMap['walker_1_flash']];
            const fi = ((Math.floor(this.elapsed * 6 + e.id) % 2) + 2) % 2;
            const fr = frames[fi]; if (fr) this.setFrame(e.body, fr);
            const ff = flashFrames[fi];
            if (ff) this.setFrame(e.flashSp, ff);
            e.node.setPosition(e.x, e.y, 0);
            const art = e.boss > 0 ? 1 : 1.5;
            const pop = 0.7 + 0.3 * easeOut(e.spawnAnim);
            const scale = art * pop;
            e.node.setScale(scale * e.flip, scale, 1);
            if (e.flash > 0) {
                e.flashSp.node.active = true;
                e.flashSp.sprite.color = C(255, 255, 255, Math.floor(255 * clamp(e.flash / e.flashMax, 0, 1)));
            } else e.flashSp.node.active = false;
        }
    }






    // ------------------------------------------------------------ overlays







    // ------------------------------------------------------------ init extras
    private fitCamera() {
        // Cover the 540x960 UI on every phone aspect. Fitting only the height
        // (the old max(480, visibleHeight/2)) cropped ~100px of the 540-wide
        // UI on 9:20 phones, which also made touch targets feel shifted.
        const frame = view.getFrameSize();
        const aspect = frame.height > 0 ? frame.width / frame.height : W / H;
        const widthFitOrtho = W / (2 * Math.max(0.0001, aspect));
        if (this.camera) this.camera.orthoHeight = Math.max(H / 2, widthFitOrtho);
        this.drawBackdrop();
    }

    protected onDestroy() {
        input.off(Input.EventType.TOUCH_START, this.onTouchStart, this);
        input.off(Input.EventType.TOUCH_MOVE, this.onTouchMove, this);
        input.off(Input.EventType.TOUCH_END, this.onTouchEnd, this);
        input.off(Input.EventType.TOUCH_CANCEL, this.onTouchEnd, this);
        input.off(Input.EventType.KEY_DOWN, this.onKeyDown, this);
        input.off(Input.EventType.KEY_UP, this.onKeyUp, this);
    }
}

import {
    _decorator, AudioClip, AudioSource, Camera, Color, EventKeyboard, EventTouch, Graphics,
    ImageAsset, Input, input, JsonAsset, KeyCode, Label, Layers, Node, Rect, resources,
    ResolutionPolicy, Size, Sprite, SpriteFrame, sys, Texture2D, UITransform, UIOpacity,
    Vec2, Vec3, view,
} from 'cc';
import { C, COL_BG, COL_BLUE, COL_GOLD, COL_GOLD_DIM, COL_GREEN, COL_LINE, COL_MUTED, COL_PANEL, COL_PANEL2, COL_RED, COL_TEXT } from '../config/Palette';
import { W, H, ARENA, PLAY, TOTAL_TIME, MAX_ENEMIES } from '../config/GameConstants';
import { WEAPONS, UPGRADES, BUFFS, CHARS, MAPS, KINDS, CHAR_SKINS, WEAPON_SKINS, ALL_SKINS, META_DEFS } from '../config/GameData';
import type {
    WeaponDef, UpgradeDef, BuffDef, CharLook, MapDef, KindDef, SkinDef, ArmoryItem,
    Enemy, Bullet, EBullet, Orb, Pickup, Particle, Floater, HitPulse, Decal, Tracer,
    Shell, Ghost, Blast, Prop, Dust, Sp, Mode, SaveData, ArmoryTab,
} from '../core/GameTypes';
import { GameOnlineBase } from '../online/GameOnlineBase';
import {
    fill as fillRect, round as roundRect, strokeRound as strokeRoundRect,
    circle as fillCircle, ring as strokeRing, line as drawLine, poly as drawPoly,
    cross as drawCrossMark, parseHexColor,
} from '../render/GraphicsPainter';
import { drawCharacterModel as drawCharacterModelArt } from '../render/CharacterArt';
import { drawUpgradeIcon as drawUpgradeIconArt } from '../render/UpgradeIcon';
import { drawWeaponIcon as drawWeaponIconArt, drawWeaponModel as drawWeaponModelArt, gunLenFor as gunLenForArt } from '../render/WeaponArt';
import { clamp, dist, easeOut, fmtTime, len, rad } from '../utils/MathUtils';

const { ccclass } = _decorator;

/**
 * Drawing-only layer of the component chain. Every method here paints into
 * Graphics/Label nodes; gameplay and online systems stay out of this file.
 */
@ccclass('ZFGameViewBase')
export abstract class GameViewBase extends GameOnlineBase {
    protected node2(name: string, parent: Node): Node {
        const n = new Node(name);
        n.layer = Layers.Enum.UI_2D;
        parent.addChild(n);
        return n;
    }
    protected makeSprite(name: string, parent: Node, frame: SpriteFrame | null): Sp {
        const node = this.node2(name, parent);
        const ut = node.addComponent(UITransform);
        ut.setAnchorPoint(0.5, 0.5);
        const sp = node.addComponent(Sprite);
        sp.sizeMode = Sprite.SizeMode.CUSTOM;
        sp.type = Sprite.Type.SIMPLE;
        sp.trim = false;
        if (frame) {
            sp.spriteFrame = frame;
            ut.setContentSize(frame.rect.width, frame.rect.height);
        } else {
            ut.setContentSize(1, 1);
        }
        return { node, sprite: sp, ut };
    }
    protected setFrame(sp: Sp, frame: SpriteFrame | null) {
        if (!frame) return;
        sp.sprite.spriteFrame = frame;
        sp.ut.setContentSize(frame.rect.width, frame.rect.height);
    }
    protected drawArmoryDetail() {
        const g = this.armoryDetailGfx;
        const det = this.armoryDetail;
        if (!g) return;
        g.clear();
        if (!det || this.mode !== 'armory') {
            g.node.active = false;
            if (this.armoryPreviewGfx && this.armoryPreviewGfx.node) this.armoryPreviewGfx.node.active = false;
            this.setArmoryDetailLabelsVisible(false);
            return;
        }
        g.node.active = true;
        this.screenFill(g, C(2, 4, 5, 246));
        this.round(g, -230, -300, 460, 660, 16, C(14, 20, 22, 255));
        this.strokeRound(g, -230, -300, 460, 660, 16, C(242, 193, 92, 150), 1.4);
        this.fill(g, -230, 260, 460, 2, C(242, 193, 92, 75));
        this.round(g, -212, 55, 180, 180, 10, C(18, 25, 28, 255));
        this.strokeRound(g, -212, 55, 180, 180, 10, C(120, 140, 136, 120), 1);
        this.circle(g, -122, 145, 82, C(242, 193, 92, 12));
        // Action and close buttons.
        this.round(g, -180, -238, 200, 46, 10, C(242, 193, 92, 245));
        this.strokeRound(g, -180, -238, 200, 46, 10, C(255, 226, 160, 220), 1);
        this.round(g, 40, -238, 140, 46, 10, C(30, 41, 43, 245));
        this.strokeRound(g, 40, -238, 140, 46, 10, C(90, 110, 106, 180), 1);

        const labels = this.labels;
        const put = (key: string, x: number, y: number) => { const l = labels[key]; if (l) l.node.setPosition(x, y, 0); };
        put('aDTitle', 0, 318); put('aDSub', 0, 292); put('aDPreview', -122, 245);
        put('aDDesc', 0, 24); put('aDNote', 0, -86);
        for (let i = 0; i < 4; i++) put('aDStat' + i, 103, 218 - i * 30);
        put('aDAction', -80, -215); put('aDClose', 110, -215);

        let title = det.title;
        let sub = det.status;
        let desc = det.desc;
        let note = '';
        const stats = ['', '', '', ''];
        let previewKind = '素材预览';
        const pv = this.armoryPreviewGfx;
        pv.node.active = true;
        pv.clear();
        if (det.kind === 'char') {
            const c = CHARS.find(x => x.id === det.id);
            if (!c) return;
            title = c.name;
            sub = '人物 · ' + (det.owned ? '已拥有' : '未解锁') + ' · 战力 ' + this.charPower(c.id);
            stats[0] = c.line1;
            stats[1] = c.line2;
            stats[2] = '冲刺 ' + c.dash.toFixed(1) + ' 秒 · 回血 ' + c.regen.toFixed(1) + '/秒';
            const skin = this.skinDef(this.save.charSkin);
            stats[3] = '外观 ' + (skin && skin.target === 'char' && skin.owner === c.id ? skin.name : '默认战术装');
            desc = skin && skin.target === 'char' && skin.owner === c.id ? skin.desc : '默认战术外观 · 进入战斗后仍可手动瞄准';
            note = det.owned ? '已拥有 · 点“使用”切换角色' : (det.trial ? '限时体验中 · 试用期间不消耗废土币，试用结束后再购买' : '未解锁 · 可用 ' + det.price + ' 废土币购买或看广告限时畅玩');
            previewKind = '角色立绘预览';
            pv.node.setPosition(-122, 145, 0);
            pv.node.setScale(2.35, 2.35, 1);
            this.drawCharacterModel(pv, this.lookForChar(c.id));
        } else if (det.kind === 'weapon') {
            const w = WEAPONS[det.index];
            if (!w) return;
            title = w.name;
            sub = '枪械 · ' + (det.owned ? '已拥有' : '未解锁') + ' · 战力 ' + this.weaponPower(w.id);
            stats[0] = '伤害 ' + w.damage + ' · 射速 ' + (1 / w.rate).toFixed(1) + '/秒';
            stats[1] = '射程 ' + w.range + ' · 弹速 ' + w.speed;
            stats[2] = '弹丸 ' + w.pellets + ' · 穿透 ' + w.pierce + (w.explosive ? ' · 爆炸' : '');
            stats[3] = w.kind === 'nuke' ? '核弹 · 每 3 分钟 1 发' : '自动开火 / 按住开火键拖动转向';
            desc = det.status;
            note = w.kind === 'nuke' ? '广告获取后仅在下一局携带 · 不立即开局' : (det.owned ? '已拥有 · 点“使用”装备该枪械' : (det.trial ? '限时体验中 · 试用期间不消耗废土币，试用结束后再购买' : '未解锁 · 可用 ' + det.price + ' 废土币购买或看广告限时畅玩'));
            previewKind = '枪械模型预览';
            pv.node.setPosition(-122, 145, 0);
            pv.node.setScale(1, 1, 1);
            this.drawWeaponIcon(pv, w, 0, 0, 3.0);
        } else if (det.kind === 'charSkin') {
            const s = det.skin;
            const owner = s ? CHARS.find(c => c.id === s.owner) : null;
            if (!s || !owner) return;
            const progress = Math.min(3, Number(this.save.adProgress[s.id]) || 0);
            title = s.name;
            sub = '人物装 · ' + (det.owned ? '已拥有' : '未解锁') + ' · 战力 +30';
            stats[0] = '所属 ' + owner.name;
            stats[1] = det.owned ? '已解锁' : '广告进度 ' + progress + '/3';
            stats[2] = '战力 +30 · 外观专属';
            stats[3] = det.selected ? '当前装备' : '未装备';
            desc = s.desc;
            note = det.owned ? '装备后角色外观变化 · 战力 +30' : '看完 3 次广告解锁该人物装';
            previewKind = '皮肤外观预览';
            pv.node.setPosition(-122, 145, 0);
            pv.node.setScale(2.2, 2.2, 1);
            this.drawCharacterModel(pv, this.previewSkinLook(s));
        } else {
            return;
        }

        this.text('aDTitle', title);
        this.text('aDSub', sub);
        this.text('aDPreview', previewKind);
        this.text('aDDesc', desc);
        for (let i = 0; i < 4; i++) this.text('aDStat' + i, stats[i]);
        this.text('aDNote', note);
        this.text('aDAction', det.action);
        this.text('aDClose', '关 闭');
    }
    protected drawArmory() {
        const g = this.uiGfx;
        g.clear();
        this.screenFill(g, C(5, 8, 10, 218));
        this.fill(g, -270, 466, 540, 3, C(204, 82, 67, 210));
        this.fill(g, -270, 390, 540, 1, C(242, 193, 92, 50));
        this.fill(g, -270, 300, 540, 1, C(242, 193, 92, 35));
        const tabIds: ArmoryTab[] = ['char', 'weapon', 'charSkin', 'weaponSkin', 'map', 'base'];
        for (let i = 0; i < 6; i++) {
            const x = -210 + i * 84;
            const active = tabIds[i] === this.armoryTab;
            this.round(g, x - 39, 312, 78, 34, 8, active ? C(58, 48, 31, 245) : C(18, 25, 28, 230));
            this.strokeRound(g, x - 39, 312, 78, 34, 8, active ? COL_GOLD : C(62, 76, 76, 120), active ? 1.5 : 1);
        }
        const items = this.armoryItems();
        const shift = this.armorySlideOffset + this.armoryDragOffset;
        for (let i = 0; i < 3; i++) {
            const cy = 218 - i * 130 + shift;
            const it = items[this.armoryPage * 3 + i];
            this.round(g, -235, cy - 56, 470, 112, 11, it ? C(20, 27, 30, 245) : C(14, 19, 21, 210));
            this.strokeRound(g, -235, cy - 56, 470, 112, 11, it && it.selected ? COL_GOLD : C(63, 78, 77, 110), it && it.selected ? 2 : 1);
            if (it) {
                this.fill(g, -235, cy - 56, 4, 112, it.owned ? C(111, 207, 122, 160) : C(204, 82, 67, 140));
                this.round(g, 98, cy - 24, 128, 40, 8, it.owned ? C(34, 48, 40, 235) : C(47, 37, 26, 235));
                this.strokeRound(g, 98, cy - 24, 128, 40, 8, it.owned ? C(111, 207, 122, 100) : C(242, 193, 92, 90), 1);
            }
        }
        // page controls
        this.circle(g, -150, -330, 20, C(20, 27, 30, 230));
        this.circle(g, 150, -330, 20, C(20, 27, 30, 230));
        this.round(g, -90, -422, 180, 44, 10, C(30, 41, 43, 240));
        this.strokeRound(g, -90, -422, 180, 44, 10, C(242, 193, 92, 80), 1);
        if (this.toastTimer > 0) {
            this.round(g, -220, -310, 440, 26, 13, C(8, 12, 14, 220));
            this.strokeRound(g, -220, -310, 440, 26, 13, C(242, 193, 92, 80), 1);
        }
        // label positions
        this.put('aTitle', 0, 432); this.put('aCoins', -188, 432); this.put('aPower', 188, 432);
        for (let i = 0; i < 6; i++) this.put('aTab' + i, -210 + i * 84, 329);
        for (let i = 0; i < 3; i++) {
            const cy = 218 - i * 130 + shift;
            this.put('aName' + i, -115, cy + 32);
            this.put('aDesc' + i, -115, cy + 4);
            this.put('aStatus' + i, -115, cy - 24);
            this.put('aAction' + i, 162, cy - 4);
        }
        this.put('aPage', 0, -330); this.put('aPrev', -150, -330); this.put('aNext', 150, -330);
        this.put('aBack', 0, -400); this.put('aHint', 0, -452); this.put('aToast', 0, -298);
        this.drawArmoryDetail();
    }
    protected drawEndless() {
        const g = this.uiGfx;
        g.clear();
        this.screenFill(g, C(5, 8, 10, 222));
        this.fill(g, -270, 466, 540, 3, C(204, 82, 67, 210));
        this.fill(g, -270, 400, 540, 1, C(242, 193, 92, 45));
        // character cards
        for (let i = 0; i < 6; i++) {
            const c = CHARS[i];
            const cx = ((i % 3) - 1) * 170;
            const cy = i < 3 ? 318 : 256;
            const owned = this.isCharOwned(c.id);
            this.round(g, cx - 75, cy - 27, 150, 54, 8, owned ? C(20, 28, 31, 242) : C(13, 18, 20, 215));
            this.strokeRound(g, cx - 75, cy - 27, 150, 54, 8, this.endlessChar === c.id ? COL_GOLD : C(62, 78, 76, 90), this.endlessChar === c.id ? 1.7 : 1);
            if (this.endlessChar === c.id) this.fill(g, cx - 75, cy - 27, 3, 54, COL_GOLD);
        }
        // map cards
        for (let i = 0; i < 5; i++) {
            const m = MAPS[i];
            const cx = i < 3 ? (i - 1) * 170 : (i === 3 ? -85 : 85);
            const cy = i < 3 ? 174 : 120;
            const owned = this.isMapOwned(m.id);
            this.round(g, cx - 75, cy - 23, 150, 46, 8, owned ? C(20, 28, 31, 242) : C(13, 18, 20, 215));
            this.strokeRound(g, cx - 75, cy - 23, 150, 46, 8, this.endlessMap === m.id ? COL_GOLD : C(62, 78, 76, 90), this.endlessMap === m.id ? 1.7 : 1);
            if (!owned) this.fill(g, cx - 75, cy - 23, 3, 46, C(204, 82, 67, 130));
        }
        // leaderboard panel
        this.round(g, -240, -100, 480, 178, 12, C(16, 23, 26, 238));
        this.strokeRound(g, -240, -100, 480, 178, 12, C(242, 193, 92, 70), 1);
        this.fill(g, -215, 56, 430, 1, C(242, 193, 92, 45));
        for (let i = 0; i < 5; i++) this.fill(g, -215, 24 - i * 28, 430, 1, C(78, 94, 90, 35));
        // TapTap online leaderboard button
        this.round(g, -118, -177, 236, 38, 9, C(18, 33, 40, 238));
        this.strokeRound(g, -118, -177, 236, 38, 9, C(103, 166, 194, 95), 1);
        // start / back
        this.round(g, -152, -330, 304, 66, 11, C(194, 69, 55));
        this.strokeRound(g, -152, -330, 304, 66, 11, C(242, 193, 92, 190), 1.5);
        this.round(g, -90, -412, 180, 40, 9, C(27, 38, 40, 235));
        this.strokeRound(g, -90, -412, 180, 40, 9, C(120, 139, 131, 80), 1);
        if (this.toastTimer > 0) {
            this.round(g, -210, -264, 420, 30, 7, C(40, 22, 18, 240));
            this.strokeRound(g, -210, -264, 420, 30, 7, C(204, 82, 67, 150), 1);
        }
        this.fill(g, -270, 458, 540, 12, C(4, 6, 7, 80));
    }
    protected drawOnline() {
        const g = this.uiGfx;
        g.clear();
        this.screenFill(g, C(5, 8, 10, 222));
        this.fill(g, -270, 466, 540, 3, C(59, 142, 126, 210));
        this.fill(g, -270, 400, 540, 1, C(139, 211, 180, 45));
        const cards = [
            { cx: -125, title: 'oCoopTitle', desc: 'oCoopDesc', btn: 'oCoopBtn', accent: C(139, 211, 180) },
            { cx: 125, title: 'oPvpTitle', desc: 'oPvpDesc', btn: 'oPvpBtn', accent: C(255, 210, 94) },
        ];
        for (const c of cards) {
            this.round(g, c.cx - 108, 150, 216, 250, 14, C(16, 26, 28, 242));
            this.strokeRound(g, c.cx - 108, 150, 216, 250, 14, c.accent, 1.4);
            this.fill(g, c.cx - 108, 150, 216, 4, c.accent);
            this.round(g, c.cx - 82, 190, 164, 42, 10, C(20, 36, 38, 238));
            this.strokeRound(g, c.cx - 82, 190, 164, 42, 10, c.accent, 1.1);
            this.round(g, c.cx - 82, 146, 164, 36, 9, C(22, 32, 34, 245));
            this.strokeRound(g, c.cx - 82, 146, 164, 36, 9, c.accent, 0.9);
        }
        // Local / online record panel
        this.round(g, -235, -255, 470, 172, 12, C(16, 23, 26, 238));
        this.strokeRound(g, -235, -255, 470, 172, 12, C(139, 211, 180, 60), 1);
        this.fill(g, -205, -75, 410, 1, C(139, 211, 180, 35));
        for (let i = 0; i < 5; i++) this.fill(g, -205, -105 - i * 27, 410, 1, C(78, 94, 90, 30));
        // Dedicated co-op leaderboard entry. The same TapTap board is shared by
        // every co-op map (co-op is endless survival), so one visible TOP5 list
        // plus a native full-board shortcut is enough.
        this.round(g, -95, -240, 190, 32, 8, C(18, 33, 40, 238));
        this.strokeRound(g, -95, -240, 190, 32, 8, C(103, 166, 194, 95), 1);
        this.round(g, -95, -413, 190, 40, 9, C(27, 38, 40, 235));
        this.strokeRound(g, -95, -413, 190, 40, 9, C(120, 139, 131, 80), 1);
        if (this.toastTimer > 0) {
            this.round(g, -210, -315, 420, 30, 7, C(40, 22, 18, 240));
            this.strokeRound(g, -210, -315, 420, 30, 7, C(204, 82, 67, 150), 1);
        }
        this.fill(g, -270, 458, 540, 12, C(4, 6, 7, 80));
        this.text('oStatus', this.onlineStatus || 'TapTap 联机 · 双人房间自动匹配');
        this.put('oTitle', 0, 420); this.put('oSub', 0, 392); this.put('oStatus', 0, 365);
        this.put('oCoopTitle', -125, 330); this.put('oCoopDesc', -125, 282); this.put('oCoopBtn', -125, 204); this.put('oCoopFriend', -125, 160);
        this.put('oPvpTitle', 125, 330); this.put('oPvpDesc', 125, 282); this.put('oPvpBtn', 125, 204); this.put('oPvpFriend', 125, 160);
        this.put('oBoardHead', 0, -45);
        this.put('oBoardOpen', 0, -224);
        this.put('oHint', 0, -365); this.put('oBack', 0, -393);
        this.put('oToast', 0, -300);
        this.refreshOnlineBoard();
    }
    protected drawFriendRoom() {
        const g = this.uiGfx;
        g.clear();
        this.screenFill(g, C(5, 8, 10, 230));
        this.fill(g, -270, 466, 540, 3, C(59, 142, 126, 210));
        this.fill(g, -270, 400, 540, 1, C(139, 211, 180, 45));
        const isCoop = this.friendRoomKind === 'coop';
        const accent = isCoop ? C(139, 211, 180) : C(255, 210, 94);
        this.round(g, -250, 20, 500, 350, 16, C(14, 24, 26, 246));
        this.strokeRound(g, -250, 20, 500, 350, 16, accent, 1.3);
        this.fill(g, -250, 366, 500, 4, accent);
        if (this.friendWaiting) {
            this.round(g, -205, 180, 410, 110, 12, C(20, 34, 36, 245));
            this.strokeRound(g, -205, 180, 410, 110, 12, accent, 1.2);
            this.round(g, -105, 100, 210, 48, 10, C(26, 42, 43, 245));
            this.strokeRound(g, -105, 100, 210, 48, 10, accent, 1.1);
            this.round(g, -105, 34, 210, 44, 9, C(36, 20, 20, 238));
            this.strokeRound(g, -105, 34, 210, 44, 9, C(204, 82, 67, 150), 1);
        } else {
            this.round(g, -135, 170, 270, 62, 11, C(34, 28, 18, 248));
            this.strokeRound(g, -135, 170, 270, 62, 11, COL_GOLD, 1.2);
            this.round(g, -135, 88, 270, 54, 10, C(20, 36, 40, 245));
            this.strokeRound(g, -135, 88, 270, 54, 10, C(139, 211, 180, 120), 1.1);
        }
        this.round(g, -95, -413, 190, 40, 9, C(27, 38, 40, 235));
        this.strokeRound(g, -95, -413, 190, 40, 9, C(120, 139, 131, 80), 1);
        if (this.toastTimer > 0) {
            this.round(g, -225, -330, 450, 30, 7, C(40, 22, 18, 240));
            this.strokeRound(g, -225, -330, 450, 30, 7, C(204, 82, 67, 150), 1);
        }
        this.fill(g, -270, 458, 540, 12, C(4, 6, 7, 80));

        this.text('fTitle', '好 友 房 · ' + (isCoop ? '双人合作' : '1 v 1 对战'));
        this.text('fSub', isCoop ? '邀请一位好友 · 双人无限生存' : '邀请一位好友 · 怪物同场 · 可互相攻击');
        this.text('fCode', this.friendWaiting ? this.friendCodeText(this.friendRoomCode) : '');
        this.text('fStatus', this.friendWaiting
            ? (this.onlineRole === 'host' ? '好友房已创建 · 把房号发给好友' : '已加入好友房 · 等待房主开始')
            : (this.friendCreatePending ? '正在创建好友房…'
                : (this.onlineStatus && /失败|异常|超时|不可用/.test(this.onlineStatus) ? this.onlineStatus : '创建房间后把 6 位房号发给好友')));
        this.text('fToast', this.toastTimer > 0 ? this.toastText : '');
        this.put('fTitle', 0, 420); this.put('fSub', 0, 392);
        this.put('fStatus', 0, 352);
        this.put('fCode', 0, 252);
        this.put('fCreate', 0, 194); this.put('fJoin', 0, 110);
        this.put('fCopy', 0, 116); this.put('fCancel', 0, 50);
        this.put('fBack', 0, -393);
        this.put('fHint', 0, -300);
        this.put('fToast', 0, -315);
        this.setFriendLabelActive('fCode', this.friendWaiting);
        this.setFriendLabelActive('fCreate', !this.friendWaiting && !this.friendCreatePending);
        this.setFriendLabelActive('fJoin', !this.friendWaiting && !this.friendCreatePending);
        this.setFriendLabelActive('fCopy', this.friendWaiting);
        this.setFriendLabelActive('fCancel', this.friendWaiting);
    }
    protected drawFriendJoin() {
        const g = this.uiGfx;
        g.clear();
        this.screenFill(g, C(5, 8, 10, 230));
        this.fill(g, -270, 466, 540, 3, C(59, 142, 126, 210));
        this.fill(g, -270, 400, 540, 1, C(139, 211, 180, 45));
        this.round(g, -225, 210, 450, 90, 13, C(16, 26, 28, 245));
        this.strokeRound(g, -225, 210, 450, 90, 13, C(139, 211, 180, 120), 1.2);
        const cols = [-120, 0, 120];
        const rows = [150, 60, -30, -120];
        for (let i = 0; i < 10; i++) {
            const row = i < 9 ? Math.floor(i / 3) : 3;
            const col = i < 9 ? i % 3 : 1;
            this.round(g, cols[col] - 45, rows[row] - 28, 90, 56, 10, C(22, 36, 38, 245));
            this.strokeRound(g, cols[col] - 45, rows[row] - 28, 90, 56, 10, C(139, 211, 180, 110), 1);
        }
        this.round(g, -165, -148, 90, 56, 10, C(38, 20, 20, 238));
        this.strokeRound(g, -165, -148, 90, 56, 10, C(204, 82, 67, 150), 1);
        this.round(g, 75, -148, 90, 56, 10, C(38, 30, 16, 245));
        this.strokeRound(g, 75, -148, 90, 56, 10, COL_GOLD, 1.2);
        this.round(g, -80, -413, 160, 40, 9, C(27, 38, 40, 235));
        this.strokeRound(g, -80, -413, 160, 40, 9, C(120, 139, 131, 80), 1);
        if (this.toastTimer > 0) {
            this.round(g, -225, -258, 450, 30, 7, C(40, 22, 18, 240));
            this.strokeRound(g, -225, -258, 450, 30, 7, C(204, 82, 67, 150), 1);
        }
        this.fill(g, -270, 458, 540, 12, C(4, 6, 7, 80));

        this.text('jSub', this.friendRoomKind === 'coop' ? '输入好友的 6 位房号 · 加入双人合作' : '输入好友的 6 位房号 · 加入 1v1 对战');
        this.text('jCode', this.friendCodeText(this.friendJoinCode));
        this.text('jStatus', this.friendJoinPending ? '正在查找好友房…' : (this.friendJoinCode.length === 6 ? '房号已填满 · 点“加入”' : '房号 6 位数字'));
        this.text('jDel', '删 除');
        this.text('jJoin', '加 入');
        this.text('jToast', this.toastTimer > 0 ? this.toastText : '');
        this.put('jTitle', 0, 420); this.put('jSub', 0, 392);
        this.put('jCode', 0, 310); this.put('jStatus', 0, 260);
        this.put('jBack', 0, -393); this.put('jToast', 0, -245);
        this.put('jDel', -120, -122); this.put('jJoin', 120, -122);
        for (let i = 0; i < 10; i++) {
            const digit = (i + 1) % 10;
            const row = i < 9 ? Math.floor(i / 3) : 3;
            const col = i < 9 ? i % 3 : 1;
            this.put('jK' + i, cols[col], rows[row] - 10);
            this.text('jK' + i, String(digit));
        }
    }
    protected drawBoostMenu() {
        const g = this.adGfx;
        g.clear();
        this.screenFill(g, C(3, 5, 7, 216));
        this.round(g, -240, -305, 480, 610, 18, C(17, 24, 27, 250));
        this.strokeRound(g, -240, -305, 480, 610, 18, C(242, 193, 92, 130), 1.4);
        this.line(g, -210, 238, 210, 238, C(242, 193, 92, 80), 1);
        this.text('bmTitle', '神技');
        this.put('bmTitle', 0, 274);
        this.text('bmSub', '仅单机模式可用 · 联机不可用');
        this.put('bmSub', 0, 241);
        const rows = [
            { kind: 'fireBoost', name: '无限火力', color: C(255, 150, 64), desc: '30 秒射速拉满 · 冷却 60 秒' },
            { kind: 'ghostBoost', name: '鬼影迷踪', color: C(112, 219, 255), desc: '30 秒瞬移无冷却 · 冷却 60 秒' },
            { kind: 'infiniteNuke', name: '无限核弹', color: C(255, 216, 116), desc: '10 秒自动索敌 · 7 发/秒 · 冷却 120 秒' },
        ];
        for (let i = 0; i < 3; i++) {
            const cy = 160 - i * 100;
            const row = rows[i];
            const ready = this.boostReady(row.kind);
            const active = row.kind === 'fireBoost' ? this.fireBoostTime : (row.kind === 'ghostBoost' ? this.ghostBoostTime : this.infiniteNukeTime);
            this.round(g, -210, cy - 42, 420, 84, 12, active > 0 ? C(25, 37, 32, 244) : (ready ? C(24, 31, 34, 240) : C(19, 24, 26, 236)));
            this.strokeRound(g, -210, cy - 42, 420, 84, 12, active > 0 ? row.color : (ready ? C(242, 193, 92, 110) : C(91, 103, 99, 80)), active > 0 ? 2 : 1);
            this.circle(g, -178, cy, 13, C(row.color.r, row.color.g, row.color.b, 30));
            this.ring(g, -178, cy, 13, row.color, 1.6);
            this.text('bmName' + i, row.name);
            this.put('bmName' + i, -82, cy + 19);
            this.text('bmState' + i, this.boostStateText(row.kind));
            this.put('bmState' + i, -82, cy - 1);
            this.text('bmDesc' + i, row.desc);
            this.put('bmDesc' + i, -82, cy - 23);
            const lab = this.label('bmName' + i);
            if (lab) lab.color = ready || active > 0 ? C(246, 237, 214) : C(158, 168, 162);
            const stateLab = this.label('bmState' + i);
            if (stateLab) stateLab.color = active > 0 ? C(176, 234, 196) : (ready ? C(206, 196, 168) : C(128, 139, 133));
            this.round(g, 112, cy - 16, 88, 32, 8, ready ? C(72, 54, 24, 235) : C(27, 33, 34, 220));
            this.strokeRound(g, 112, cy - 16, 88, 32, 8, ready ? C(242, 193, 92, 190) : C(87, 101, 96, 80), 1);
            this.text('bmBtn' + i, ready ? '看广告' : (active > 0 ? '生效中' : '冷却中'));
            this.put('bmBtn' + i, 156, cy);
            const bLab = this.label('bmBtn' + i);
            if (bLab) bLab.color = ready ? C(255, 226, 160) : C(132, 143, 137);
        }
        this.round(g, -95, -250, 190, 48, 10, C(34, 42, 42, 238));
        this.strokeRound(g, -95, -250, 190, 48, 10, C(159, 170, 162, 100), 1);
        this.text('bmClose', '关闭');
        this.put('bmClose', 0, -226);
        this.text('bmHint', '三个特效均不可在联机使用 · 合作/1v1 均不生效');
        this.put('bmHint', 0, -285);
    }
    protected drawAdOverlay() {
        const g = this.adGfx;
        g.clear();
        this.screenFill(g, C(3, 5, 7, 230));
        this.round(g, -220, -220, 440, 440, 16, C(18, 25, 28, 250));
        this.strokeRound(g, -220, -220, 440, 440, 16, COL_GOLD_DIM, 1);
        this.fill(g, -210, 152, 420, 3, C(204, 82, 67, 220));
        this.circle(g, 0, 110, 46, C(242, 193, 92, 22));
        this.ring(g, 0, 110, 46, C(242, 193, 92, 120), 2);
        this.line(g, -14, 110, -4, 124, COL_GOLD, 3);
        this.line(g, -4, 124, 18, 96, COL_GOLD, 3);
        this.put('adTitle', 0, 178); this.put('adTime', 0, 60); this.put('adHint', 0, -80);
    }
    protected drawSettings() {
        this.uiGfx.clear();
        this.drawDim(190);
        this.round(this.uiGfx, -240, -150, 480, 500, 18, COL_PANEL);
        this.strokeRound(this.uiGfx, -240, -150, 480, 500, 18, C(120, 139, 131, 110), 1);
        this.fill(this.uiGfx, -210, 336, 420, 2, C(204, 82, 67, 200));
        // TapTap identity card — read-only platform data, no editable fields.
        this.round(this.uiGfx, -210, 112, 420, 140, 12, C(17, 27, 32, 242));
        this.strokeRound(this.uiGfx, -210, 112, 420, 140, 12, C(96, 164, 190, 110), 1);
        this.fill(this.uiGfx, -206, 118, 3, 124, C(94, 167, 214, 220));
        this.fill(this.uiGfx, -180, 192, 360, 1, C(96, 164, 190, 45));
        // refresh button
        this.round(this.uiGfx, -150, -46, 300, 54, 10, C(30, 54, 65, 245));
        this.strokeRound(this.uiGfx, -150, -46, 300, 54, 10, C(139, 211, 255, 130), 1.4);
        // cloud save chip
        this.round(this.uiGfx, -210, 72, 420, 26, 8, this.cloudStatus === 'ready' ? C(20, 42, 34, 235) : C(18, 31, 36, 235));
        this.strokeRound(this.uiGfx, -210, 72, 420, 26, 8, this.cloudStatus === 'ready' ? C(111, 207, 122, 110) : C(120, 166, 180, 90), 1);
        // back
        this.round(this.uiGfx, -90, -111, 180, 42, 9, C(27, 38, 40, 235));
        this.strokeRound(this.uiGfx, -90, -111, 180, 42, 9, C(120, 139, 131, 80), 1);
        this.put('sTitle', 0, 310); this.put('sSub', 0, 278);
        this.put('sNameHead', -30, 236);
        this.put('sNameValue', 0, 214);
        this.put('sIdHead', -30, 177);
        this.put('sIdValue', 0, 153);
        this.put('sPreview', 0, 126);
        this.put('sCloud', 0, 85);
        this.put('sBoot', 0, 48);
        this.put('sSave', 0, -20); this.put('sBack', 0, -90); this.put('sHint', 0, -132);
        this.updateCloudLabel();
        this.updateTapProfileLabels();
        this.text('sBoot', this.startupSummary());
    }
    protected poly(g: Graphics, points: number[][], c: Color) { drawPoly(g, points, c); }
    protected drawCross(g: Graphics, x: number, y: number, size: number, c: Color) { drawCrossMark(g, x, y, size, c); }
    protected fill(g: Graphics, x: number, y: number, w: number, h: number, c: Color) { fillRect(g, x, y, w, h, c); }
    protected round(g: Graphics, x: number, y: number, w: number, h: number, r: number, c: Color) { roundRect(g, x, y, w, h, r, c); }
    protected strokeRound(g: Graphics, x: number, y: number, w: number, h: number, r: number, c: Color, width = 1) { strokeRoundRect(g, x, y, w, h, r, c, width); }
    protected circle(g: Graphics, x: number, y: number, r: number, c: Color) { fillCircle(g, x, y, r, c); }
    protected ring(g: Graphics, x: number, y: number, r: number, c: Color, width = 2) { strokeRing(g, x, y, r, c, width); }
    protected line(g: Graphics, ax: number, ay: number, bx: number, by: number, c: Color, width = 2) { drawLine(g, ax, ay, bx, by, c, width); }
    protected hexColor(s: string): Color { return parseHexColor(s); }
    protected drawUpgradeIcon(g: Graphics, id: string, x: number, y: number, s = 40) { drawUpgradeIconArt(g, id, x, y, s); }
    protected drawCharacterModel(g: Graphics, look: CharLook) { drawCharacterModelArt(g, look); }
    protected gunLenFor(w: WeaponDef) { return gunLenForArt(w); }
    protected drawWeaponIcon(g: Graphics, w: WeaponDef, cx: number, cy: number, scale = 1) { drawWeaponIconArt(g, w, cx, cy, this.weaponFx(w.id), scale); }
    protected drawWeaponModel(g: Graphics, w: WeaponDef, x: number, y: number, angle: number, scale = 1, icon = false) {
        drawWeaponModelArt(g, w, x, y, angle, this.weaponFx(w.id), scale, icon);
    }
    protected screenFill(g: Graphics, c: Color) {
        const frame = view.getFrameSize();
        const aspect = frame.height > 0 ? frame.width / frame.height : W / H;
        const camH = this.camera ? this.camera.orthoHeight * 2 : H;
        const vh = Math.max(H, camH);
        const vw = Math.max(W, vh * aspect);
        this.fill(g, -vw / 2, -vh / 2, vw, vh, c);
    }
    protected backdropDrawn = false;
    protected drawBackdrop() {
        const vs = view.getVisibleSize();
        const vw = Math.max(W, vs.width), vh = Math.max(H, vs.height);
        this.bgGfx.clear();
        this.fill(this.bgGfx, -vw / 2, -vh / 2, vw, vh, COL_BG);
        // hazy horizon
        this.circle(this.bgGfx, -vw * 0.28, vh * 0.18, 260, C(120, 55, 38, 20));
        this.circle(this.bgGfx, vw * 0.22, -vh * 0.15, 300, C(50, 82, 92, 16));
        this.backdropDrawn = true;
    }
    protected drawLoading() {
        if (!this.backdropDrawn) this.drawBackdrop();
        this.uiGfx.clear();
        const t = this.uiTime;
        const dots = '·'.repeat(1 + Math.floor(t * 3) % 3);
        this.text('loading', '正在载入战区资源 ' + dots);
        this.put('loading', 0, -20);
        this.fill(this.uiGfx, -270, 470, 540, 3, C(204, 82, 67, 200));
        this.put('loading', 0, -20);
    }
    protected drawCard(cx: number, cy: number, w: number, h: number, selected: boolean, accent: Color, icon: string) {
        const g = this.uiGfx;
        const x = cx - w / 2, y = cy - h / 2;
        if (selected) this.round(g, x - 4, y - 4, w + 8, h + 8, 13, C(242, 193, 92, 22));
        this.round(g, x, y, w, h, 10, selected ? C(33, 43, 44, 248) : C(17, 23, 27, 236));
        this.strokeRound(g, x, y, w, h, 10, selected ? COL_GOLD : C(66, 79, 80, 210), selected ? 2 : 1);
        this.fill(g, x + 10, y + h - 4, w - 20, 3, accent);
        if (selected) {
            this.fill(g, x + 10, y + h - 8, 34, 2, COL_GOLD);
            this.fill(g, x + 10, y + 10, 2, h - 26, C(242, 193, 92, 80));
        }
    }
    protected drawMenu() {
        this.drawMenuAmbient();
        if (!this.backdropDrawn) this.drawBackdrop();
        this.uiGfx.clear();
        this.screenFill(this.uiGfx, C(5, 8, 10, 190));
        // top identity band
        this.fill(this.uiGfx, -270, 466, 540, 3, C(204, 82, 67, 220));
        this.fill(this.uiGfx, -270, 438, 540, 28, C(5, 8, 10, 220));
        this.fill(this.uiGfx, -270, 398, 540, 1, C(242, 193, 92, 70));
        this.fill(this.uiGfx, -270, 270, 540, 1, C(242, 193, 92, 45));
        this.fill(this.uiGfx, -270, 214, 540, 1, C(242, 193, 92, 35));
        this.fill(this.uiGfx, -270, 16, 540, 1, C(242, 193, 92, 28));
        this.fill(this.uiGfx, -270, -250, 540, 1, C(242, 193, 92, 28));
        // title slash
        this.line(this.uiGfx, -250, 302, 250, 302, C(204, 82, 67, 210), 4);
        this.line(this.uiGfx, -250, 296, 250, 296, C(242, 193, 92, 110), 1);
        this.circle(this.uiGfx, 0, 420, 200, C(130, 48, 38, 12));

        const selChar = this.charIndex();
        const selMap = this.mapIndex();
        const charStart = this.menuStart('char');
        const mapStart = this.menuStart('map');
        const metaStart = this.menuStart('meta');
        for (let i = 0; i < 4; i++) {
            const ci = charStart + i;
            if (ci < CHARS.length) {
                const cx = this.menuCardX('char', ci);
                this.drawCard(cx, 130, 150, 158, ci === selChar, this.hexColor(CHARS[ci].tint), '');
            }
            const mi = metaStart + i;
            if (mi < META_DEFS.length) {
                const cx = this.menuCardX('meta', mi);
                this.drawCard(cx, -305, 150, 92, false, C(120, 101, 76), '');
            }
            const mapi = mapStart + i;
            if (mapi < MAPS.length) {
                const cx = this.menuCardX('map', mapi);
                this.drawCard(cx, -48, 150, 88, mapi === selMap, this.hexColor(MAPS[mapi].accent), '');
            }
        }
        // Slim scroll-progress tracks replace the old page arrows / page counters.
        this.scrollTrack(214, this.menuScroll.char, this.menuLimit('char'), 210);
        this.scrollTrack(12, this.menuScroll.map, this.menuLimit('map'), 160);
        this.scrollTrack(-240, this.menuScroll.meta, this.menuLimit('meta'), 210);

        // start button
        this.round(this.uiGfx, -137, -190, 274, 70, 12, C(0, 0, 0, 90));
        this.round(this.uiGfx, -135, -187, 270, 64, 11, C(194, 69, 55));
        this.strokeRound(this.uiGfx, -135, -187, 270, 64, 11, C(242, 193, 92, 200), 1.5);
        this.fill(this.uiGfx, -130, -186, 260, 2, C(255, 195, 118, 150));
        this.line(this.uiGfx, -128, -168, -52, -168, C(242, 193, 92, 60), 1);
        // Online entry sits beside the primary Start button as requested.
        this.round(this.uiGfx, 148, -187, 88, 64, 10, C(18, 44, 42));
        this.strokeRound(this.uiGfx, 148, -187, 88, 64, 10, C(139, 211, 180, 210), 1.5);
        this.fill(this.uiGfx, 154, -186, 76, 2, C(139, 211, 180, 120));

        // armory / endless / rewarded trial
        this.round(this.uiGfx, -250, -440, 160, 46, 9, C(20, 28, 31, 240));
        this.strokeRound(this.uiGfx, -250, -440, 160, 46, 9, C(242, 193, 92, 90), 1);
        this.round(this.uiGfx, -80, -440, 160, 46, 9, this.endlessUnlocked() ? C(42, 31, 22, 245) : C(24, 24, 24, 235));
        this.strokeRound(this.uiGfx, -80, -440, 160, 46, 9, this.endlessUnlocked() ? C(232, 176, 98, 150) : C(120, 120, 120, 80), 1);
        this.round(this.uiGfx, 88, -440, 76, 46, 9, this.hasTrial() ? C(23, 49, 40, 245) : C(20, 28, 31, 240));
        this.strokeRound(this.uiGfx, 88, -440, 76, 46, 9, this.hasTrial() ? C(111, 207, 122, 130) : C(139, 211, 180, 80), 1);
        this.round(this.uiGfx, 168, -440, 82, 46, 9, this.save.nukeNextRun ? C(23, 49, 40, 248) : C(44, 32, 18, 248));
        this.strokeRound(this.uiGfx, 168, -440, 82, 46, 9, this.save.nukeNextRun ? C(111, 207, 122, 170) : C(255, 193, 74, 170), 1.2);
        this.circle(this.uiGfx, 181, -417, 6, this.save.nukeNextRun ? C(139, 211, 180, 220) : C(255, 205, 92, 210));
        this.circle(this.uiGfx, 181, -417, 3.2, C(48, 40, 24, 240));
        this.ring(this.uiGfx, 181, -417, 10, this.save.nukeNextRun ? C(111, 207, 122, 80) : C(255, 205, 92, 70), 1);

        // settings chip (the online entry is now beside Start)
        this.round(this.uiGfx, 214, 436, 52, 24, 12, C(16, 23, 25, 235));
        this.strokeRound(this.uiGfx, 214, 436, 52, 24, 12, C(139, 164, 158, 90), 1);
        this.circle(this.uiGfx, 200, 448, 3.5, C(183, 205, 198, 220));
        this.ring(this.uiGfx, 200, 448, 8, C(183, 205, 198, 100), 1);
        this.line(this.uiGfx, 200, 456, 200, 460, C(183, 205, 198, 170), 1);

        // labels
        this.put('mTitle', 0, 350); this.put('mEnglish', 0, 296); this.put('mSub', 0, 264);
        this.put('mProfile', -70, 414);
        this.put('mStats', -135, 448); this.put('mCoins', 65, 448); this.put('mPower', 170, 414);
        this.put('mSettings', 240, 448);
        this.put('mOnline', 192, -155);
        this.put('mCharHead', 0, 226); this.put('mMapHead', 0, 24); this.put('mMetaHead', 0, -228);
        this.put('mStart', 0, -155); this.put('mArmory', -170, -417); this.put('mEndless', 0, -417); this.put('mTrialBtn', 127, -417); this.put('mNukeBtn', 214, -417);
        this.put('mHint', 0, -466);
        for (let i = 0; i < 4; i++) {
            const ci = charStart + i, mi = mapStart + i, metaI = metaStart + i;
            const charX = this.menuCardX('char', ci);
            const mapX = this.menuCardX('map', mi);
            const metaX = this.menuCardX('meta', metaI);
            this.put('mCharName' + i, charX, 86); this.put('mCharLine' + i, charX, 66);
            this.put('mMapName' + i, mapX, -32); this.put('mMapLine' + i, mapX, -62);
            this.put('mMetaName' + i, metaX, -289); this.put('mMetaLv' + i, metaX, -319);
            if (ci >= CHARS.length) { this.text('mCharName' + i, ''); this.text('mCharLine' + i, ''); }
            if (mi >= MAPS.length) { this.text('mMapName' + i, ''); this.text('mMapLine' + i, ''); }
            if (metaI >= META_DEFS.length) { this.text('mMetaName' + i, ''); this.text('mMetaLv' + i, ''); }
        }
        this.text('mToast', this.toastTimer > 0 ? this.toastText : '');
        this.put('mToast', 0, -110);
        if (this.toastTimer > 0) {
            this.round(this.uiGfx, -220, -124, 440, 28, 14, C(8, 12, 14, 232));
            this.strokeRound(this.uiGfx, -220, -379, 440, 28, 14, C(242, 193, 92, 80), 1);
        }
        this.text('mStart', '开 始 行 动');
        this.text('mArmory', '军 备 库');
        this.text('mSettings', '设 置');
        this.text('mHint', '左右滑动浏览 · 点击卡片选择');
    }
    protected scrollTrack(y: number, pos: number, limit: number, trackW: number) {
        if (limit <= 0) return;
        const x0 = -trackW / 2;
        this.fill(this.uiGfx, x0, y - 1, trackW, 2, C(120, 137, 136, 55));
        const thumbW = Math.max(28, trackW * 0.3);
        const t = clamp(pos / limit, 0, 1);
        this.fill(this.uiGfx, x0 + (trackW - thumbW) * t, y - 2, thumbW, 4, C(242, 193, 92, 170));
    }
    protected drawPageDots(cy: number, page: number, pages: number) {
        if (pages <= 1) return;
        const gap = 14;
        const start = -((pages - 1) * gap) / 2;
        for (let i = 0; i < pages; i++) {
            this.circle(this.uiGfx, start + i * gap, cy, 3.2, i === page ? COL_GOLD : C(120, 137, 136, 130));
        }
    }
    protected drawMenuAmbient() {
        const g = this.decalGfx;
        g.clear();
        const t = this.menuTime;
        for (const d of this.dusts) {
            let y = d.y - ((t * 18 + d.phase * 40) % ARENA.h);
            if (y < ARENA.y) y += ARENA.h;
            const x = d.x + Math.sin(t * 0.35 + d.phase) * 26;
            this.circle(g, x, y, 1.4, C(196, 188, 152, 24));
        }
        this.line(g, ARENA.x, ARENA.y, ARENA.x, ARENA.y + ARENA.h, C(214, 176, 89, 22), 2);
        this.line(g, ARENA.x + ARENA.w, ARENA.y, ARENA.x + ARENA.w, ARENA.y + ARENA.h, C(214, 176, 89, 22), 2);
    }
    protected drawHud() {
        if (this.mode === 'playing') {
            this.hudFrame++;
            // Low-end devices get a cheaper HUD cadence instead of clearing and
            // rebuilding hundreds of vector commands every frame.
            const stride = this.fxQuality < 0.5 ? 4 : (this.fxQuality < 0.8 ? 3 : 2);
            if (this.hudFrame % stride !== 1) return;
        }
        this.uiGfx.clear();
        const g = this.uiGfx;
        const hpRatio = clamp(this.hudHpVisual / this.maxHp, 0, 1);
        const hpColor = hpRatio > 0.55 ? COL_GREEN : (hpRatio > 0.25 ? C(232, 177, 78) : COL_RED);
        this.round(g, -252, 434, 196, 20, 6, C(6, 10, 11, 220));
        this.round(g, -250, 436, 192 * hpRatio, 16, 5, hpColor);
        this.strokeRound(g, -252, 434, 196, 20, 6, C(130, 148, 138, 120), 1);
        this.text('hHp', Math.ceil(this.hudHpVisual) + ' / ' + Math.ceil(this.maxHp)); this.put('hHp', -155, 444);
        this.text('hTimer', fmtTime(this.elapsed)); this.put('hTimer', 0, 449);
        this.text('hKills', '击杀 ' + this.kills); this.put('hKills', 202, 405);
        this.text('hLevel', 'Lv.' + this.level); this.put('hLevel', -202, 405);
        const activeWeapon = WEAPONS[this.weaponIndex];
        this.text('hWeapon', (activeWeapon.kind === 'nuke' ? '核弹' : activeWeapon.name) + '  ' + this.weaponSlotText());
        const wLab = this.label('hWeapon');
        if (wLab) wLab.color = this.weaponAccentColor(activeWeapon.id);
        this.put('hWeapon', (this.controlMode === 'manual' || activeWeapon.kind === 'nuke') ? -24 : 0, -322);
        this.text('hCombo', this.combo > 1 ? '连杀 ×' + this.combo : ''); this.put('hCombo', 0, 320);
        this.put('hPause', 240, 448); this.put('hDash', 70, -405); this.put('hSwitch', 230, -405);
        this.put('hFire', 172, -326); this.put('hModeBtn', 228, -202);
        this.put('hToast', 0, -205); this.put('hBanner', 0, 130); this.put('hBuff', 0, -171);
        this.put('hBoss', 0, 356);
        this.put('hMode', 0, 382);

        this.round(g, -252, 410, 504, 8, 3, C(5, 8, 10, 210));
        this.round(g, -250, 412, 500 * clamp(this.xp / this.xpNext, 0, 1), 4, 2, C(86, 164, 210));

        // 1v1 opponent health — both a top HUD bar and the world-space bar in
        // drawReticle, so damage is readable no matter where the eye is.
        if (this.onlineStarted && this.onlineKind === 'pvp') {
            const enemyRatio = clamp(this.onlineRemoteHpVisual / Math.max(1, this.onlineRemoteMaxHp), 0, 1);
            const enemyColor = this.onlineRemoteDown
                ? C(120, 82, 72)
                : (enemyRatio > 0.55 ? C(238, 164, 92) : (enemyRatio > 0.25 ? C(232, 177, 78) : C(216, 82, 66)));
            this.round(g, -120, 394, 240, 14, 4, C(6, 9, 10, 225));
            this.round(g, -118, 396, 236 * enemyRatio, 10, 3, enemyColor);
            this.strokeRound(g, -120, 394, 240, 14, 4, C(236, 186, 120, 105), 1);
            // A dark central plaque keeps the enemy readout legible at a glance:
            // dark text directly on the orange fill was unreadable in screenshots.
            this.round(g, -54, 394, 108, 14, 3, C(8, 11, 13, 232));
            this.text('hEnemyHp', this.onlineRemoteDown
                ? '对手 · 已击倒'
                : '对手  ' + Math.ceil(this.onlineRemoteHpVisual) + ' / ' + Math.ceil(this.onlineRemoteMaxHp));
            this.put('hEnemyHp', 0, 401);
            const enemyLab = this.label('hEnemyHp');
            if (enemyLab) enemyLab.color = this.onlineRemoteDown ? C(255, 176, 156) : C(255, 230, 194);
        } else {
            this.text('hEnemyHp', '');
        }
        this.text('hPause', 'Ⅱ');
        this.circle(g, 240, 448, 18, C(10, 15, 17, 210));
        this.strokeRound(g, 224, 432, 32, 32, 8, C(118, 132, 128, 100), 1);
        this.line(g, 236, 441, 236, 455, C(220, 225, 215, 220), 2);
        this.line(g, 244, 441, 244, 455, C(220, 225, 215, 220), 2);

        // Single round side entry for all three ad combat effects. The old pair
        // of square cards covered too much battlefield and could not fit a third.
        if (this.mode === 'playing' && !this.onlineStarted) {
            const bx = -224, by = 210, br = 41;
            const anyOn = this.fireBoostTime > 0 || this.ghostBoostTime > 0 || this.infiniteNukeTime > 0;
            this.circle(g, bx, by, br, C(10, 15, 17, 218));
            this.ring(g, bx, by, br, anyOn ? C(255, 190, 92, 230) : C(168, 148, 104, 150), anyOn ? 2.5 : 1.5);
            this.ring(g, bx, by, br - 8, C(255, 218, 148, 32), 1);
            const dots = [
                { on: this.fireBoostTime > 0, ready: this.fireBoostTime <= 0 && this.fireBoostCd <= 0, col: C(255, 150, 64) },
                { on: this.ghostBoostTime > 0, ready: this.ghostBoostTime <= 0 && this.ghostBoostCd <= 0, col: C(112, 219, 255) },
                { on: this.infiniteNukeTime > 0, ready: this.infiniteNukeTime <= 0 && this.infiniteNukeCd <= 0, col: C(255, 216, 116) },
            ];
            for (let i = 0; i < 3; i++) {
                const a = Math.PI / 2 + i * Math.PI * 2 / 3;
                const px = bx + Math.cos(a) * 29, py = by + Math.sin(a) * 29;
                if (dots[i].on) this.circle(g, px, py, 5.5, dots[i].col);
                else if (dots[i].ready) this.ring(g, px, py, 5.5, dots[i].col, 1.4);
                else this.circle(g, px, py, 4.5, C(96, 104, 100, 150));
            }
            this.text('hBoostBtn', '神技');
            this.put('hBoostBtn', bx, by - 2);
            const lab = this.label('hBoostBtn');
            if (lab) lab.color = anyOn ? C(255, 231, 174) : C(231, 205, 144);
        } else {
            this.text('hBoostBtn', '');
            this.text('hFireBoost', '');
            this.text('hGhostBoost', '');
        }

        // joystick
        const jx = -170, jy = -350;
        this.circle(g, jx, jy, 84, C(8, 12, 14, 130));
        this.ring(g, jx, jy, 80, C(154, 169, 160, 70), 1.5);
        this.ring(g, jx, jy, 58, C(154, 169, 160, 35), 1);
        const knobX = jx + (this.joystickActive ? this.joyKnobX : 0);
        const knobY = jy + (this.joystickActive ? this.joyKnobY : 0);
        this.circle(g, knobX, knobY, 34, C(40, 57, 56, 210));
        this.ring(g, knobX, knobY, 34, C(242, 193, 92, 150), 2);
        this.circle(g, knobX, knobY, 12, C(242, 193, 92, 90));

        // dash
        const dx = 70, dy = -405;
        this.circle(g, dx, dy, 46, C(52, 64, 62, 210));
        this.ring(g, dx, dy, 46, this.dashProgress >= 1 ? C(242, 193, 92, 220) : C(111, 128, 124, 120), 2.5);
        if (this.dashProgress < 1) {
            g.strokeColor = C(111, 128, 124, 150); g.lineWidth = 7;
            g.arc(dx, dy, 40, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * clamp(this.dashProgress, 0, 1), false);
            g.stroke();
        }
        this.text('hDash', this.dashProgress >= 1 ? '冲' : ''); this.put('hDash', dx, dy + 1);

        const nukeMode = activeWeapon.kind === 'nuke';
        const modeManual = this.controlMode === 'manual';
        const modeColor = modeManual ? C(112, 206, 255) : C(139, 211, 180);
        const modeX = 228, modeY = -190;
        this.circle(g, modeX, modeY, 32, C(16, 29, 34, 235));
        this.ring(g, modeX, modeY, 32, C(modeColor.r, modeColor.g, modeColor.b, 170), 1.8);
        g.strokeColor = C(modeColor.r, modeColor.g, modeColor.b, 185);
        g.lineWidth = 1.4;
        g.arc(modeX, modeY + 3, 12, 0.12, Math.PI * 1.05, false); g.stroke();
        g.arc(modeX, modeY + 3, 12, Math.PI * 1.12, Math.PI * 2.05, false); g.stroke();
        this.line(g, modeX + 12, modeY + 3, modeX + 8, modeY + 7, modeColor, 1.3);
        this.line(g, modeX - 12, modeY + 3, modeX - 8, modeY - 1, modeColor, 1.3);
        this.text('hModeBtn', modeManual ? '手动' : '自动');
        this.put('hModeBtn', modeX, modeY - 17);
        const modeLab = this.label('hModeBtn');
        if (modeLab) modeLab.color = modeColor;

        // manual fire button / nuke launch button
        if (modeManual || nukeMode) {
            const cx = 172, cy = -300;
            const r = nukeMode ? 68 : 62;
            const accent = nukeMode ? C(255, 197, 82) : C(112, 206, 255);
            this.circle(g, cx, cy, r, nukeMode ? C(46, 31, 15, 242) : C(20, 38, 47, 238));
            this.ring(g, cx, cy, r, C(accent.r, accent.g, accent.b, 210), nukeMode ? 3 : 2.2);
            this.ring(g, cx, cy, r - 9, C(accent.r, accent.g, accent.b, 70), 1);
            if (nukeMode) {
                const infinite = this.infiniteNukeTime > 0;
                const ready = infinite || (this.nukeAmmo > 0 && this.nukeReload <= 0);
                this.drawWeaponIcon(g, activeWeapon, cx, cy + 8, 0.9);
                if (!ready) {
                    g.strokeColor = C(255, 196, 96, 150); g.lineWidth = 3;
                    const prog = clamp(1 - this.nukeReload / Math.max(1, (this.onlineStarted && this.onlineKind === 'coop') ? 300 : (WEAPONS[this.weaponIndex].reload || 180)), 0, 1);
                    g.arc(cx, cy, r - 3, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * prog, false); g.stroke();
                } else if (infinite) {
                    g.strokeColor = C(255, 226, 142, 220); g.lineWidth = 3;
                    g.arc(cx, cy, r - 4, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * clamp(this.infiniteNukeTime / 10, 0, 1), false); g.stroke();
                }
                this.text('hFire', infinite ? '极 速' : (ready ? '发 射' : '装 填'));
                const fl = this.label('hFire');
                if (fl) fl.color = ready ? C(255, 238, 174) : C(148, 150, 132);
            } else {
                this.ring(g, cx, cy + 7, 16, C(235, 246, 226, 210), 1.4);
                this.line(g, cx, cy - 9, cx, cy - 20, C(235, 246, 226, 180), 1.2);
                this.line(g, cx, cy + 23, cx, cy + 30, C(235, 246, 226, 180), 1.2);
                this.line(g, cx - 14, cy + 7, cx - 23, cy + 7, C(235, 246, 226, 180), 1.2);
                this.line(g, cx + 14, cy + 7, cx + 23, cy + 7, C(235, 246, 226, 180), 1.2);
                this.circle(g, cx, cy + 7, 3, C(235, 246, 226, 230));
                if (this.manualFiring && this.manualAimDragDist > 10) {
                    // Floating stick: the base is drawn under the actual thumb
                    // anchor, so the visual matches the relative input instead
                    // of pretending the thumb is always at the button centre.
                    const ox = this.manualAimStartX, oy = this.manualAimStartY;
                    this.ring(g, ox, oy, 45, C(112, 206, 255, 92), 1.4);
                    this.ring(g, ox, oy, 10, C(112, 206, 255, 55), 1);
                    this.line(g, ox, oy, ox + this.manualAimKnobX, oy + this.manualAimKnobY, C(112, 206, 255, 225), 2.1);
                    this.circle(g, ox + this.manualAimKnobX, oy + this.manualAimKnobY, 6, C(112, 206, 255, 245));
                }
                this.text('hFire', '开 火');
                const fl = this.label('hFire');
                if (fl) fl.color = C(255, 238, 202);
            }
            this.put('hFire', cx, cy - 25);
            this.text('hMode', '');
            this.put('hMode', 0, 382);
        } else {
            this.text('hFire', '');
            this.text('hMode', '');
            this.put('hMode', 0, 382);
        }

        // weapon switch — small side button, keeps the main action area for fire
        const switchAccent = this.weaponAccentColor(activeWeapon.id);
        const switchX = 230, switchY = -405;
        this.circle(g, switchX, switchY, 30, C(27, 38, 39, 225));
        this.ring(g, switchX, switchY, 30, C(switchAccent.r, switchAccent.g, switchAccent.b, 120), 1.5);
        this.ring(g, switchX, switchY, 24, C(switchAccent.r, switchAccent.g, switchAccent.b, 45), 1);
        this.drawWeaponIcon(g, activeWeapon, switchX, switchY, 0.72);
        this.text('hSwitch', '切换');
        const switchLab = this.label('hSwitch');
        if (switchLab) switchLab.color = C(174, 190, 184);
        this.put('hSwitch', switchX, switchY - 40);

        // boss bar
        if (this.bossActive) {
            const ratio = clamp(this.bossActive.hp / this.bossActive.maxHp, 0, 1);
            this.round(g, -230, 370, 460, 14, 4, C(7, 9, 10, 230));
            this.round(g, -228, 372, 456 * ratio, 10, 3, this.bossTint);
            this.strokeRound(g, -230, 370, 460, 14, 4, C(224, 173, 140, 120), 1);
            this.text('hBoss', this.bossName);
        } else {
            this.text('hBoss', '');
        }

        // banner
        if (this.bannerTimer > 0) {
            const a = Math.floor(255 * clamp(this.bannerTimer / 0.5, 0, 1));
            const c = C(this.bannerColor.r, this.bannerColor.g, this.bannerColor.b, a);
            this.round(g, -230, 112, 460, 38, 8, C(8, 11, 13, 220));
            this.fill(g, -228, 146, 456, 2, C(c.r, c.g, c.b, Math.floor(a * 0.75)));
            this.text('hBanner', this.bannerText);
            const lb = this.label('hBanner'); if (lb) lb.color = c;
        } else {
            this.text('hBanner', '');
        }

        // toast
        if (this.toastTimer > 0) {
            this.round(g, -210, -219, 420, 28, 14, C(8, 12, 14, 230));
            this.strokeRound(g, -210, -219, 420, 28, 14, C(242, 193, 92, 80), 1);
            this.text('hToast', this.toastText);
            const lb = this.label('hToast'); if (lb) lb.color = C(255, 226, 160, 235);
        } else {
            this.text('hToast', '');
        }

        // temporary battlefield buffs
        const buffText = this.activeBuffText();
        if (buffText) {
            this.round(g, -230, -184, 460, 28, 8, C(7, 17, 15, 218));
            this.strokeRound(g, -230, -184, 460, 28, 8, C(111, 207, 122, 110), 1);
            this.text('hBuff', buffText);
            const bl = this.label('hBuff'); if (bl) bl.color = C(180, 244, 204);
        } else {
            this.text('hBuff', '');
        }

        // hurt flash
        if (this.hurtFlash > 0) this.screenFill(g, C(183, 36, 32, Math.floor(120 * clamp(this.hurtFlash / 0.42, 0, 1))));
        if (this.screenFlash > 0) {
            const f = this.screenFlashColor;
            this.screenFill(g, C(f.r, f.g, f.b, Math.floor(30 * clamp(this.screenFlash / 0.22, 0, 1))));
        }
        if (this.nukeFlash > 0) {
            const k = clamp(this.nukeFlash / 1.0, 0, 1);
            this.screenFill(g, C(255, 252, 236, Math.floor(150 * k * k)));
            this.screenFill(g, C(255, 194, 92, Math.floor(34 * k * k)));
        }

        // edge vignette
        this.fill(g, -270, 462, 540, 18, C(4, 6, 7, 80));
        this.fill(g, -270, -480, 540, 22, C(4, 6, 7, 80));
    }
    protected drawWorldFx() {
        this.syncEnemies();
        this.drawShadows();
        this.drawDecals();
        this.drawPickups();
        this.drawFx();
        this.drawReticle();
        this.drawFloaters();
        this.playerNode.setPosition(this.px - Math.cos(this.aimAngle) * this.recoil, this.py - Math.sin(this.aimAngle) * this.recoil, 0);
        const flip = Math.cos(this.aimAngle) >= -0.05 ? 1 : -1;
        const ps = this.playerScale();
        this.playerNode.setScale(ps * flip, ps, 1);
        this.refreshRemotePlayer();
        const blink = this.invuln > 0 ? 0.55 + 0.4 * Math.sin(this.uiTime * 24) : 1;
        if (this.playerOpacity) this.playerOpacity.opacity = Math.floor(255 * blink);
    }
    protected drawDecals() {
        const g = this.decalGfx;
        g.clear();
        for (const d of this.decals) {
            const a = clamp(d.life / d.maxLife, 0, 1) * 0.5;
            this.circle(g, d.x, d.y, 12, C(92, 24, 21, Math.floor(120 * a)));
            this.circle(g, d.x + 5, d.y - 3, 6, C(120, 32, 26, Math.floor(100 * a)));
        }
        const t = this.mode === 'menu' ? this.menuTime : this.elapsed;
        const stride = this.fxQuality < 0.35 ? 4 : (this.fxQuality < 0.8 ? 2 : 1);
        for (let di = 0; di < this.dusts.length; di += stride) {
            const d = this.dusts[di];
            let y = d.y - ((t * 18 + d.phase * 40) % ARENA.h);
            if (y < ARENA.y) y += ARENA.h;
            const x = d.x + Math.sin(t * 0.35 + d.phase) * 26;
            this.circle(g, x, y, 1.4, C(this.mapDustColor.r, this.mapDustColor.g, this.mapDustColor.b, 26));
        }
        this.line(g, ARENA.x, ARENA.y, ARENA.x, ARENA.y + ARENA.h, C(214, 176, 89, 22), 2);
        this.line(g, ARENA.x + ARENA.w, ARENA.y, ARENA.x + ARENA.w, ARENA.y + ARENA.h, C(214, 176, 89, 22), 2);
    }
    protected drawShadows() {
        const g = this.shadowGfx;
        g.clear();
        for (const e of this.enemies) {
            if (!e.used) continue;
            const art = e.boss > 0 ? 1 : 1.5;
            const sr = Math.max(e.radius * 0.9, 18 * art * 0.3);
            if (this.fxQuality >= 0.5 && e.elite) this.circle(g, e.x, e.y, e.radius * 1.35, C(230, 184, 77, 40));
            if (this.fxQuality >= 0.5 && e.boss > 0) this.circle(g, e.x, e.y, e.radius * 1.6, C(e.tint.r, e.tint.g, e.tint.b, 32));
            this.circle(g, e.x, e.y + e.radius * 0.55, sr, C(0, 0, 0, 56));
        }
        // Distinct player marker so the ranger never blends into the green infected.
        if (this.playerNode.active) {
            const aura = this.charFxColor();
            this.circle(g, this.px, this.py - 2, 44, C(aura.r, aura.g, aura.b, 22));
            this.ring(g, this.px, this.py - 2, 30, C(aura.r, aura.g, aura.b, 190), 2);
            this.ring(g, this.px, this.py - 2, 36, C(aura.r, aura.g, aura.b, 55), 1);
            this.circle(g, this.px, this.py - 2, 4, C(255, 255, 255, 210));
        }
    }
    protected drawPickups() {
        const g = this.pickupGfx;
        g.clear();
        for (const o of this.orbs) {
            const bob = Math.sin(this.elapsed * 4 + o.seed) * 2;
            const a = o.life < 3 ? 0.5 + 0.5 * Math.sin(this.elapsed * 12) : 1;
            this.circle(g, o.x, o.y + bob, 9, C(242, 193, 92, Math.floor(40 * a)));
            this.circle(g, o.x, o.y + bob, 5, C(255, 225, 130, Math.floor(220 * a)));
            this.circle(g, o.x - 1, o.y + bob + 1, 2, C(255, 251, 220, Math.floor(240 * a)));
        }
        for (let i = 0; i < this.pickups.length; i++) {
            const p = this.pickups[i];
            if (!this.pickupNodes[i]) {
                const sp = this.makeSprite('Pickup_' + i, this.pickupLayer, null);
                sp.node.setScale(1.35, 1.35, 1);
                this.pickupNodes[i] = sp;
            }
            const sp = this.pickupNodes[i];
            const bob = Math.sin(this.elapsed * 3 + p.seed) * 3;
            if (p.kind === 'buff') {
                sp.node.active = false;
                const def = BUFFS.find(b => b.id === p.buff) || BUFFS[0];
                const c = this.hexColor(def.color);
                const pulse = 0.5 + 0.5 * Math.sin(this.elapsed * 4 + p.seed);
                const a = p.life < 3 ? 0.5 + 0.5 * Math.sin(this.elapsed * 12) : 1;
                this.line(g, p.x, p.y - 38, p.x, p.y + 14 + bob, C(c.r, c.g, c.b, Math.floor(24 * a)), 4);
                this.circle(g, p.x, p.y + bob, 21 + pulse * 3, C(c.r, c.g, c.b, Math.floor(30 * a)));
                this.ring(g, p.x, p.y + bob, 20 + pulse * 2, C(c.r, c.g, c.b, Math.floor(180 * a)), 2);
                this.drawUpgradeIcon(g, def.icon, p.x, p.y + bob, 25);
                continue;
            }
            const fr = this.frameMap[p.kind === 'crate' ? 'crate' : 'medkit'];
            if (fr) this.setFrame(sp, fr);
            sp.node.active = true;
            sp.node.setPosition(p.x, p.y + bob, 0);
            const a = p.life < 3 ? 0.5 + 0.5 * Math.sin(this.elapsed * 12) : 1;
            sp.sprite.color = C(255, 255, 255, Math.floor(220 * a));
        }
        for (let i = this.pickups.length; i < this.pickupNodes.length; i++) this.pickupNodes[i].node.active = false;
    }
    protected drawFx() {
        const g = this.fxGfx;
        g.clear();
        // player gun — a per-weapon model instead of the old pipe-shaped line
        const w = WEAPONS[this.weaponIndex];
        this.drawWeaponModel(g, w, this.px, this.py, this.aimAngle, 1.0);
        if (this.fireBoostTime > 0) {
            this.ring(g, this.px, this.py, 27, C(255, 142, 52, 190), 2);
            this.ring(g, this.px, this.py, 22, C(255, 214, 134, 90), 1);
        }
        if (this.ghostBoostTime > 0) {
            this.ring(g, this.px, this.py, 31, C(103, 211, 255, 180), 2);
            this.ring(g, this.px, this.py, 37, C(163, 238, 255, 80), 1);
        }
        // blasts
        for (const b of this.blasts) {
            const p = 1 - b.life / b.maxLife;
            const size = b.radius * 2 * (0.6 + p * 0.6);
            const core = b.color || C(255, 116, 48);
            const glow = b.core || C(255, 214, 135);
            this.circle(g, b.x, b.y, size * 0.5, C(core.r, core.g, core.b, Math.floor(115 * (1 - p * 0.4))));
            this.ring(g, b.x, b.y, size * 0.5, C(glow.r, glow.g, glow.b, Math.floor(215 * (1 - p))), 3);
            if (p < 0.3) this.circle(g, b.x, b.y, b.radius * 0.7, C(glow.r, glow.g, glow.b, Math.floor(100 * (1 - p * 3.3))));
        }
        for (const s of this.shockwaves) {
            const p = 1 - s.life / s.maxLife;
            const r = s.maxR * (1 - Math.pow(1 - p, 2.2));
            const a = Math.max(0, Math.floor(235 * Math.pow(1 - p, 1.3)));
            this.ring(g, s.x, s.y, r, C(s.color.r, s.color.g, s.color.b, a), Math.max(1.5, s.width * (1 - p * 0.6)));
        }
        // ghosts
        for (const gh of this.ghosts) {
            const a = clamp(gh.life / gh.maxLife, 0, 1);
            if (gh.flash) {
                const r = 12 * a;
                this.line(g, gh.x - Math.cos(gh.rot) * r, gh.y - Math.sin(gh.rot) * r, gh.x + Math.cos(gh.rot) * r, gh.y + Math.sin(gh.rot) * r, C(255, 221, 150, Math.floor(220 * a)), 3);
                this.circle(g, gh.x, gh.y, 5, C(255, 240, 190, Math.floor(210 * a)));
            } else {
                const aura = gh.color || this.charFxColor();
                this.circle(g, gh.x, gh.y, 11, C(aura.r, aura.g, aura.b, Math.floor(75 * a)));
                this.ring(g, gh.x, gh.y, 9, C(aura.r, aura.g, aura.b, Math.floor(90 * a)), 1);
            }
        }
        // bullets
        for (const b of this.bullets) {
            if (this.fxQuality < 0.55 && b.kind !== 'nuke' && b.kind !== 'rocket') {
                this.line(g, b.px, b.py, b.x, b.y, C(255, 222, 156, 190), 2.1);
                this.circle(g, b.x, b.y, 2.6, C(255, 246, 214, 240));
                continue;
            }
            const fx = this.weaponFxForKind(b.kind);
            const acc = fx.core;
            if (b.kind === 'nuke') {
                const ang = Math.atan2(b.vy, b.vx);
                const tail = 44 + Math.sin(this.elapsed * 40) * 8;
                this.line(g, b.x - Math.cos(ang) * tail, b.y - Math.sin(ang) * tail, b.x, b.y, C(255, 206, 118, 205), 11);
                this.line(g, b.px, b.py, b.x, b.y, C(255, 241, 184, 235), 5);
                for (let k = 0; k < 4; k++) {
                    const d = 18 + k * 15;
                    this.circle(g, b.x - Math.cos(ang) * d + (Math.random() * 8 - 4), b.y - Math.sin(ang) * d + (Math.random() * 8 - 4), 7 - k * 1.2, C(80, 78, 66, 34 + k * 6));
                }
                this.circle(g, b.x, b.y, 16, C(44, 46, 40, 245));
                this.circle(g, b.x, b.y, 13, C(112, 128, 96, 245));
                this.circle(g, b.x, b.y, 10, fx.core);
                this.circle(g, b.x - Math.cos(ang) * 4, b.y - Math.sin(ang) * 4, 4, C(255, 252, 222, 245));
                this.ring(g, b.x, b.y, 22 + Math.sin(this.elapsed * 18) * 4, C(255, 221, 126, 160), 2);
            } else if (b.kind === 'rocket') {
                this.line(g, b.px, b.py, b.x, b.y, C(acc.r, acc.g, acc.b, 235), fx.trail + 2);
                this.circle(g, b.x, b.y, 7, C(fx.glow.r, fx.glow.g, fx.glow.b, 245));
                this.circle(g, b.x, b.y, 3, C(255, 250, 220, 250));
            } else if (b.kind === 'grenade') {
                this.line(g, b.px, b.py, b.x, b.y, C(acc.r, acc.g, acc.b, 220), fx.trail + 1);
                this.circle(g, b.x, b.y, 8, C(96, 120, 82, 240));
                this.circle(g, b.x - 1, b.y + 2, 3, C(fx.glow.r, fx.glow.g, fx.glow.b, 230));
            } else if (b.kind === 'rail') {
                this.line(g, b.px, b.py, b.x, b.y, C(acc.r, acc.g, acc.b, 250), fx.trail + 3);
                this.line(g, b.px, b.py, b.x, b.y, C(255, 255, 255, 230), 2);
                // electric arc
                const nx = -(b.vy), ny = b.vx;
                const nl = len(nx, ny) || 1;
                g.strokeColor = C(fx.glow.r, fx.glow.g, fx.glow.b, 190); g.lineWidth = 1.4;
                for (let k = 0; k < 3; k++) {
                    const t0 = 0.25 + k * 0.18;
                    const off = (k % 2 === 0 ? 8 : -9) * (1 - t0);
                    g.moveTo(b.px + (b.x - b.px) * t0 + nx / nl * off, b.py + (b.y - b.py) * t0 + ny / nl * off);
                    g.lineTo(b.px + (b.x - b.px) * (t0 + 0.16) - nx / nl * off, b.py + (b.y - b.py) * (t0 + 0.16) - ny / nl * off);
                    g.stroke();
                }
                this.circle(g, b.x, b.y, 5, C(220, 255, 255, 250));
            } else if (b.kind === 'shotgun') {
                const ang = Math.atan2(b.vy, b.vx);
                this.line(g, b.px, b.py, b.x, b.y, C(acc.r, acc.g, acc.b, 175), fx.trail * 0.65);
                this.circle(g, b.x, b.y, 4.8, C(acc.r, acc.g, acc.b, 235));
                this.circle(g, b.x, b.y, 2.2, C(fx.glow.r, fx.glow.g, fx.glow.b, 250));
                for (let k = 0; k < 3; k++) {
                    const a = ang + (k - 1) * 0.9;
                    this.line(g, b.x, b.y, b.x + Math.cos(a) * 12, b.y + Math.sin(a) * 12, C(255, 210, 128, 170), 1.3);
                }
            } else if (b.kind === 'smg') {
                const ang = Math.atan2(b.vy, b.vx);
                const jitter = Math.sin(this.elapsed * 46 + b.x * 0.3) * 3;
                this.line(g, b.px, b.py, b.x + Math.cos(ang + 1.57) * jitter, b.y + Math.sin(ang + 1.57) * jitter, C(acc.r, acc.g, acc.b, 190), fx.trail * 0.55);
                this.line(g, b.px, b.py, b.x, b.y, C(fx.glow.r, fx.glow.g, fx.glow.b, 245), 1.2);
                this.circle(g, b.x, b.y, 3.2, C(fx.glow.r, fx.glow.g, fx.glow.b, 245));
            } else if (b.kind === 'sniper') {
                const ang = Math.atan2(b.vy, b.vx);
                this.line(g, b.px - Math.cos(ang) * 45, b.py - Math.sin(ang) * 45, b.x, b.y, C(178, 230, 255, 110), 7);
                this.line(g, b.px, b.py, b.x, b.y, C(224, 248, 255, 245), fx.trail + 3);
                this.line(g, b.px, b.py, b.x, b.y, C(255, 255, 255, 245), 1.2);
                this.circle(g, b.x, b.y, 4.2, C(235, 252, 255, 250));
            } else if (b.kind === 'pistol') {
                const ang = Math.atan2(b.vy, b.vx);
                const nx = Math.cos(ang + 1.57) * 2.6, ny = Math.sin(ang + 1.57) * 2.6;
                this.line(g, b.px + nx, b.py + ny, b.x + nx, b.y + ny, C(acc.r, acc.g, acc.b, 220), 1.8);
                this.line(g, b.px - nx, b.py - ny, b.x - nx, b.y - ny, C(acc.r, acc.g, acc.b, 220), 1.8);
                this.circle(g, b.x, b.y, b.crit ? 5 : 3.8, C(fx.glow.r, fx.glow.g, fx.glow.b, 245));
            } else if (b.kind === 'rifle') {
                const ang = Math.atan2(b.vy, b.vx);
                for (let k = 0; k < 3; k++) {
                    const t0 = k / 3, t1 = t0 + 0.22;
                    this.line(g, b.px + (b.x - b.px) * t0, b.py + (b.y - b.py) * t0, b.px + (b.x - b.px) * t1, b.py + (b.y - b.py) * t1, k === 2 ? C(fx.glow.r, fx.glow.g, fx.glow.b, 245) : C(acc.r, acc.g, acc.b, 220), fx.trail + (k === 2 ? 1 : 0));
                }
                this.circle(g, b.x, b.y, 3.4, C(255, 246, 204, 245));
            } else {
                this.line(g, b.px, b.py, b.x, b.y, b.crit ? C(255, 213, 93, 245) : C(acc.r, acc.g, acc.b, 220), fx.trail);
                this.circle(g, b.x, b.y, b.crit ? 5 : 3.5, b.crit ? C(255, 227, 110, 245) : C(fx.glow.r, fx.glow.g, fx.glow.b, 235));
            }
        }
        // Remote PvP bullets: drawn from the peer, never treated as local shots.
        // The red rim makes the opponent's fire readable without hiding its weapon color.
        for (const b of this.onlineRemoteBullets) {
            const fx = this.weaponFxForKind(b.kind);
            const tr = dist(b.px, b.py, b.x, b.y);
            if (tr > 1 && tr < 170) {
                this.line(g, b.px, b.py, b.x, b.y, C(255, 96, 74, 120), Math.max(2.2, fx.trail * 1.1));
                this.line(g, b.px, b.py, b.x, b.y, C(fx.core.r, fx.core.g, fx.core.b, 220), Math.max(1.6, fx.trail * 0.8));
            }
            this.circle(g, b.x, b.y, 9, C(24, 8, 6, 185));
            this.circle(g, b.x, b.y, b.crit ? 7 : 6, C(fx.core.r, fx.core.g, fx.core.b, 245));
            this.circle(g, b.x, b.y, b.crit ? 3.6 : 3, C(255, 250, 224, 250));
            this.ring(g, b.x, b.y, b.crit ? 11 : 10, C(255, 92, 72, 205), 1.8);
        }
        // enemy bullets
        for (const b of this.enemyBullets) {
            const r = b.boss ? 15 : 10;
            const tr = b.px === undefined || b.py === undefined ? 0 : dist(b.px, b.py, b.x, b.y);
            if (tr > 1.5 && tr < 110) {
                this.line(g, b.px!, b.py!, b.x, b.y, C(255, 84, 52, 88), b.boss ? 10 : 6);
                this.line(g, b.px!, b.py!, b.x, b.y, C(255, 188, 126, 150), 2);
            }
            // A dark rim keeps the projectile readable on both the olive wasteland
            // and the dark metro tiles; the hot core makes it obvious at a glance.
            this.circle(g, b.x, b.y, r + 4, C(34, 6, 6, 205));
            this.circle(g, b.x, b.y, r, C(228, 62, 48, 245));
            this.circle(g, b.x - r * 0.12, b.y + r * 0.14, r * 0.58, C(255, 138, 88, 255));
            this.circle(g, b.x - r * 0.22, b.y + r * 0.22, r * 0.26, C(255, 244, 202, 255));
            this.ring(g, b.x, b.y, r + 1.5, C(255, 174, 120, 175), 1.4);
            if (b.boss) this.ring(g, b.x, b.y, r + 8 + Math.sin(this.elapsed * 9 + b.x) * 2, C(255, 112, 70, 120), 2);
        }
        // shells
        for (const s of this.shells) this.line(g, s.x - Math.cos(s.rot) * 4, s.y - Math.sin(s.rot) * 2.5, s.x + Math.cos(s.rot) * 4, s.y + Math.sin(s.rot) * 2.5, C(188, 158, 79, Math.floor(220 * clamp(s.life / 0.7, 0, 1))), 1.5);
        // particles
        for (const p of this.particles) {
            const a = clamp(p.life / p.maxLife, 0, 1);
            this.circle(g, p.x, p.y, Math.max(0.8, p.size * a), C(p.color.r, p.color.g, p.color.b, Math.floor(p.color.a * a)));
        }
        // tracers
        for (const t of this.tracers) {
            const a = clamp(t.life / t.maxLife, 0, 1);
            const col = t.color || C(255, 242, 191);
            this.line(g, t.ax, t.ay, t.bx, t.by, C(col.r, col.g, col.b, Math.floor(230 * a)), 3);
            this.line(g, t.ax, t.ay, t.bx, t.by, C(255, 255, 255, Math.floor(200 * a)), 1.2);
        }
    }
    protected drawReticle() {
        const g = this.reticleGfx;
        g.clear();
        // 1v1 world-space opponent bar: stays attached to the character so the
        // player sees damage at the point of impact, not only in the top HUD.
        if (this.onlineStarted && this.onlineKind === 'pvp') {
            const rx = this.onlineRemoteX, ry = this.onlineRemoteY;
            const barW = 68, barH = 8;
            const ratio = clamp(this.onlineRemoteHpVisual / Math.max(1, this.onlineRemoteMaxHp), 0, 1);
            this.round(g, rx - barW / 2 - 2, ry + 54, barW + 4, barH + 4, 3, C(5, 8, 10, 210));
            if (ratio > 0.01) {
                this.round(g, rx - barW / 2, ry + 56, barW * ratio, barH, 2,
                    this.onlineRemoteDown ? C(116, 82, 72) : (ratio > 0.55 ? C(238, 164, 92) : (ratio > 0.25 ? C(232, 177, 78) : C(216, 82, 66))));
            }
            this.strokeRound(g, rx - barW / 2 - 2, ry + 54, barW + 4, barH + 4, 3, C(238, 196, 140, 100), 1);
            if (this.onlineRemoteHitFlash > 0) {
                const a = Math.floor(200 * clamp(this.onlineRemoteHitFlash / 0.45, 0, 1));
                this.ring(g, rx, ry, 31, C(255, 126, 96, a), 2.4);
                this.ring(g, rx, ry, 38, C(255, 218, 150, Math.floor(a * 0.45)), 1.2);
            }
            if (this.onlineRemoteDown) {
                const pulse = 0.6 + 0.2 * Math.sin(this.uiTime * 6);
                this.ring(g, rx, ry, 42, C(255, 150, 104, Math.floor(210 * pulse)), 2.2);
                this.line(g, rx - 13, ry + 14, rx + 13, ry + 38, C(255, 196, 130, 220), 2.2);
                this.line(g, rx + 13, ry + 14, rx - 13, ry + 38, C(255, 196, 130, 220), 2.2);
            }
        }
        const activeW = WEAPONS[this.weaponIndex];
        const aimAccent = this.weaponAccentColor(activeW.id);
        for (const h of this.pulses) {
            const t = 1 - h.life / h.maxLife;
            const a = Math.max(0, 1 - t);
            const r = h.crit ? 20 + 40 * t : 14 + 30 * t;
            const base = h.color || (h.crit ? C(255, 184, 51) : C(255, 239, 178));
            const col = C(base.r, base.g, base.b, Math.floor(255 * a));
            this.ring(g, h.x, h.y, r, col, h.crit ? 3.2 : 2.4);
            const arm = h.crit ? 11 + 9 * t : 8 + 8 * t;
            for (let k = 0; k < 4; k++) {
                const ang = h.angle + Math.PI / 4 + k * Math.PI / 2;
                this.line(g, h.x + Math.cos(ang) * 4, h.y + Math.sin(ang) * 4, h.x + Math.cos(ang) * arm, h.y + Math.sin(ang) * arm, C(255, 255, 255, Math.floor(240 * a)), h.crit ? 2.5 : 2);
            }
        }
        const w = activeW;
        if (this.controlMode === 'manual') {
            // Manual mode gets a real direction ray from the muzzle. Previously
            // the HUD ringed the nearest enemy even while the player was aiming
            // somewhere else, which made the stick feel like it was fighting
            // the player. The ring now lives where the gun actually points.
            if (!this.manualFiring || w.kind === 'nuke') return;
            const aimLen = clamp(w.range * 0.52, 80, 190);
            const c = Math.cos(this.aimAngle), s = Math.sin(this.aimAngle);
            const col = C(235, 246, 226, 205);
            for (let d = 22; d < aimLen; d += 13) {
                const end = Math.min(aimLen, d + 7);
                this.line(g, this.px + c * d, this.py + s * d, this.px + c * end, this.py + s * end, col, 1.8);
            }
            const ex = this.px + c * aimLen, ey = this.py + s * aimLen;
            this.ring(g, ex, ey, 10, C(255, 246, 210, 235), 2.1);
            this.circle(g, ex, ey, 2.8, C(255, 250, 220, 235));
            for (let k = 0; k < 4; k++) {
                const a = this.aimAngle + k * Math.PI / 2;
                this.line(g, ex + Math.cos(a) * 14, ey + Math.sin(a) * 14,
                    ex + Math.cos(a) * 20, ey + Math.sin(a) * 20,
                    C(255, 246, 210, 205), 1.5);
            }
            const assist = this.manualAimAssistTarget(this.aimAngle);
            if (assist) {
                this.ring(g, assist.x, assist.y, assist.radius + 13,
                    C(aimAccent.r, aimAccent.g, aimAccent.b, 105), 1.3);
            }
            return;
        }
        const target = this.nearestEnemy(w.range * this.rangeMult);
        if (!target) return;
        const r = Math.max(24, target.radius + 20);
        const pulse = 0.58 + 0.16 * Math.sin(this.elapsed * 6);
        this.ring(g, target.x, target.y, r, C(aimAccent.r, aimAccent.g, aimAccent.b, Math.floor(255 * pulse)), 2.2);
        this.ring(g, target.x, target.y, r * 0.72, C(255, 204, 77, Math.floor(255 * pulse * 0.6)), 1);
        const br = r + 4, arm = 8;
        for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
            const cx = target.x + sx * br, cy = target.y + sy * br;
            this.line(g, cx, cy, cx - sx * arm, cy, C(255, 209, 95, 220), 2);
            this.line(g, cx, cy, cx, cy - sy * arm, C(255, 209, 95, 220), 2);
        }
    }
    protected drawFloaters() {
        for (const l of this.floaterLabels) l.node.active = false;
        let i = 0;
        for (const f of this.floaters) {
            let l = this.floaterLabels[i];
            if (!l) {
                const n = this.node2('Floater', this.floatLayer);
                const ut = n.addComponent(UITransform); ut.setContentSize(90, 42);
                l = n.addComponent(Label);
                l.fontSize = 24; l.lineHeight = 26; l.horizontalAlign = Label.HorizontalAlign.CENTER;
                l.verticalAlign = Label.VerticalAlign.CENTER; l.overflow = Label.Overflow.NONE;
                (l as any).isBold = true; (l as any).fontFamily = 'Microsoft YaHei';
                this.floaterLabels.push(l);
            }
            i++;
            l.node.active = true;
            l.string = f.text;
            l.color = C(f.color.r, f.color.g, f.color.b, Math.floor(255 * clamp(f.life / f.maxLife, 0, 1)));
            l.node.setPosition(f.x, f.y, 0);
            const s = (f.size / 24) * f.punch;
            l.node.setScale(s, s, 1);
        }
    }
    protected drawFrame() {
        if (this.mode === 'paused') {
            this.drawHud();
            this.drawPause();
        } else if (this.mode === 'upgrade') {
            this.drawHud();
            if (this.onlineStarted) this.drawUpgradeSide();
            else this.drawUpgrade();
        } else if (this.mode === 'result') {
            this.drawResult();
        }
    }
    protected drawDim(alpha = 150) { this.screenFill(this.uiGfx, C(4, 6, 8, alpha)); }
    protected drawPause() {
        // Transient combat banners must not print over the pause panel.
        this.text('hBanner', '');
        this.text('hToast', '');
        this.drawDim(158);
        this.round(this.uiGfx, -210, -225, 420, 500, 16, COL_PANEL);
        this.strokeRound(this.uiGfx, -210, -225, 420, 500, 16, C(120, 139, 131, 110), 1);
        this.fill(this.uiGfx, -190, 244, 380, 2, C(204, 82, 67, 200));
        this.round(this.uiGfx, -150, -4, 300, 50, 10, C(35, 48, 47, 235));
        this.put('pTitle', 0, 202); this.put('pBody', 0, 146);
        this.put('pResume', 0, 21);
        if (this.onlineStarted) {
            this.round(this.uiGfx, -150, -84, 300, 50, 10, C(76, 34, 31, 235));
            this.strokeRound(this.uiGfx, -150, -84, 300, 50, 10, C(204, 82, 67, 130), 1);
            this.put('pQuit', 0, -59);
        } else {
            this.round(this.uiGfx, -150, -84, 300, 50, 10, C(28, 38, 38, 235));
            this.round(this.uiGfx, -150, -164, 300, 50, 10, C(28, 38, 38, 235));
            this.put('pRestart', 0, -59); this.put('pQuit', 0, -139);
        }
    }
    protected drawUpgrade() {
        this.drawDim(172);
        this.round(this.uiGfx, -240, -160, 480, 500, 18, COL_PANEL);
        this.strokeRound(this.uiGfx, -240, -160, 480, 500, 18, C(120, 139, 131, 100), 1);
        this.fill(this.uiGfx, -210, 326, 420, 2, C(204, 82, 67, 200));
        this.fill(this.uiGfx, -210, 318, 420, 1, C(242, 193, 92, 80));
        for (let i = 0; i < 3; i++) {
            const cy = 182 - i * 125;
            this.round(this.uiGfx, -225, cy - 56, 450, 112, 12, C(29, 39, 41, 245));
            this.strokeRound(this.uiGfx, -225, cy - 56, 450, 112, 12, C(242, 193, 92, 130), 1);
            this.fill(this.uiGfx, -225, cy - 56, 5, 112, C(204, 82, 67, 180));
            this.circle(this.uiGfx, -178, cy, 30, C(242, 193, 92, 24));
            this.ring(this.uiGfx, -178, cy, 30, C(242, 193, 92, 120), 1.5);
            this.text('uIcon' + i, '');
            this.drawUpgradeIcon(this.uiGfx, this.upgradeChoices[i]?.id || '', -178, cy, 42);
            this.put('uIcon' + i, -178, cy);
            this.put('uName' + i, 34, cy + 18);
            this.put('uDesc' + i, 34, cy - 14);
            this.put('uLv' + i, 170, cy + 18);
        }
        this.put('uTitle', 0, 300); this.put('uSub', 0, 264);
    }
    protected drawUpgradeSide() {
        // Online upgrade is a narrow right-side tray: no full-screen dim, no
        // world pause and no generous safe zone. The battlefield stays visible.
        this.round(this.uiGfx, 40, -190, 228, 505, 14, C(19, 25, 29, 238));
        this.strokeRound(this.uiGfx, 40, -190, 228, 505, 14, C(120, 139, 131, 110), 1);
        this.fill(this.uiGfx, 52, 306, 204, 2, C(204, 82, 67, 210));
        this.fill(this.uiGfx, 52, 298, 204, 1, C(242, 193, 92, 70));
        for (let i = 0; i < 3; i++) {
            const cy = 180 - i * 100;
            this.round(this.uiGfx, 52, cy - 46, 204, 92, 10, C(29, 39, 41, 245));
            this.strokeRound(this.uiGfx, 52, cy - 46, 204, 92, 10, C(242, 193, 92, 120), 1);
            this.fill(this.uiGfx, 52, cy - 46, 4, 92, C(204, 82, 67, 180));
            this.circle(this.uiGfx, 80, cy, 25, C(242, 193, 92, 24));
            this.ring(this.uiGfx, 80, cy, 25, C(242, 193, 92, 120), 1.5);
            this.text('uIcon' + i, '');
            this.drawUpgradeIcon(this.uiGfx, this.upgradeChoices[i]?.id || '', 80, cy, 32);
            this.put('uIcon' + i, 80, cy);
            this.put('uName' + i, 168, cy + 19);
            this.put('uDesc' + i, 168, cy - 6);
            this.put('uLv' + i, 168, cy - 32);
        }
        this.put('uTitle', 154, 277); this.put('uSub', 154, 250);
    }
    protected drawRevive() {
        this.uiGfx.clear();
        this.drawDim(215);
        const pulse = 0.5 + 0.5 * Math.sin(this.uiTime * 4);
        this.round(this.uiGfx, -240, -280, 480, 600, 18, C(22, 20, 20, 248));
        this.strokeRound(this.uiGfx, -240, -280, 480, 600, 18, C(174, 87, 72, 160), 1);
        this.fill(this.uiGfx, -210, 308, 420, 3, C(204, 82, 67, 220));
        this.circle(this.uiGfx, 0, 214, 48, C(136, 48, 42, 30 + pulse * 18));
        this.ring(this.uiGfx, 0, 214, 48, C(224, 109, 88, 110 + pulse * 60), 2);
        this.line(this.uiGfx, 0, 230, 0, 210, C(255, 204, 189, 230), 2);
        this.line(this.uiGfx, 0, 210, 0, 196, C(255, 204, 189, 230), 2);
        this.circle(this.uiGfx, 0, 204, 8, C(255, 204, 189, 230));
        this.round(this.uiGfx, -170, -81, 340, 58, 11, C(132, 53, 43, 245));
        this.strokeRound(this.uiGfx, -170, -81, 340, 58, 11, C(242, 193, 92, 170), 1.5);
        this.round(this.uiGfx, -125, -167, 250, 44, 9, C(25, 30, 31, 230));
        this.strokeRound(this.uiGfx, -125, -167, 250, 44, 9, C(110, 124, 120, 80), 1);
        this.put('vTitle', 0, 272); this.put('vSub', 0, 132);
        this.put('vAd', 0, -52); this.put('vGive', 0, -145); this.put('vHint', 0, -222);
    }
    protected drawResult() {
        this.uiGfx.clear();
        this.drawDim(190);
        this.round(this.uiGfx, -250, -300, 500, 620, 18, COL_PANEL);
        this.strokeRound(this.uiGfx, -250, -300, 500, 620, 18, C(120, 139, 131, 110), 1);
        this.fill(this.uiGfx, -220, 280, 440, 2, C(204, 82, 67, 200));
        for (let i = 0; i < 5; i++) {
            this.fill(this.uiGfx, -190, 122 - i * 52, 380, 1, C(96, 112, 106, 50));
        }
        this.round(this.uiGfx, -212, -244, 200, 52, 10, C(37, 51, 50, 240));
        this.round(this.uiGfx, 12, -244, 200, 52, 10, C(37, 51, 50, 240));
        this.strokeRound(this.uiGfx, -212, -244, 200, 52, 10, C(242, 193, 92, 100), 1);
        this.strokeRound(this.uiGfx, 12, -244, 200, 52, 10, C(242, 193, 92, 100), 1);
    }

    protected abstract activeBuffText();
    protected abstract armoryItems(): ArmoryItem[];
    protected abstract boostReady(kind: string): boolean;
    protected abstract boostStateText(kind: string): string;
    protected abstract charFxColor(id?: string);
    protected abstract charIndex();
    protected abstract charPower(id: string);
    protected abstract endlessUnlocked();
    protected abstract hasTrial();
    protected abstract isCharOwned(id: string);
    protected abstract isMapOwned(id: string);
    protected abstract lookForChar(id?: string): CharLook;
    protected abstract manualAimAssistTarget(raw: number): Enemy | null;
    protected abstract mapIndex();
    protected abstract menuCardX(kind: 'char' | 'map' | 'meta', index: number);
    protected abstract menuLimit(kind: 'char' | 'map' | 'meta');
    protected abstract menuStart(kind: 'char' | 'map' | 'meta');
    protected abstract nearestEnemy(maxDistance: number): Enemy | null;
    protected abstract playerScale();
    protected abstract previewSkinLook(s: SkinDef): CharLook;
    protected abstract setArmoryDetailLabelsVisible(visible: boolean);
    protected abstract skinDef(id: string);
    protected abstract syncEnemies();
    protected abstract updateCloudLabel();
    protected abstract updateTapProfileLabels();
    protected abstract weaponAccentColor(weaponId: string);
    protected abstract weaponFx(weaponId: string);
    protected abstract weaponFxForKind(kind: string);
    protected abstract weaponPower(id: string);
    protected abstract weaponSlotText();
}


import {
    _decorator, AudioClip, AudioSource, Camera, Color, Component, EventKeyboard, EventTouch,
    Graphics, ImageAsset, Input, input, JsonAsset, KeyCode, Label, Layers, Node, profiler, Rect,
    ResolutionPolicy, resources, Size, Sprite, SpriteFrame, sys, Texture2D, UITransform, UIOpacity, Vec2, Vec3, view,
} from 'cc';

const { ccclass } = _decorator;

// ---------------------------------------------------------------- data
const W = 540, H = 960;
const ARENA = { x: -700, y: -950, w: 1400, h: 1900 };
const PLAY = { x: -680, y: -930, w: 1360, h: 1860 };
const TOTAL_TIME = 600;
const MAX_ENEMIES = 72;
const PARTICLE_CAP = 260;
const LOW_PARTICLE_CAP = 180;
// 1v1 balance: both sides use the same fixed HP pool and PvP-normalized weapon
// damage. This keeps every weapon useful instead of letting a single sniper/rail
// crit delete the opponent. Values are deliberately not tied to PvE upgrades.
const PVP_MAX_HP = 180;
const PVP_DAMAGE_SCALE = 0.5;
const PVP_HIT_CAP = 38;
// Horizontal menu cards keep three full cards inside the 540px design width.
// 150px card + 25px gutter = 175px step; the fourth card starts at x=275 and is fully off-screen.
const MENU_CARD_STEP = 175;

// TapTap 小游戏官方排行榜（无需自建服务器）。5 个“生存时长”榜已接入：
// 荒原边境 / 废弃工业区 / 沉没城区 / 幽暗地铁 / 辐射核心；留空会自动回退本地榜。
const TAPTAP_LEADERBOARD_IDS: Record<string, string> = {
    wasteland: '0vpjd11lujkdmjknel',
    industrial: 'r7b21kbu971aj8z1e4',
    ruins: 'w54vgum0drkzp8wdz2',
    metro: 'zu68xf2c0ettuvb15n',
    core: 'ouzj0ldsf1oo3o3o57',
};

// 联机独立榜：需在 TapTap 开发者中心分别创建“双人合作/1v1 对战”榜后填入。
// 键名规则为 coop:<mapId> / pvp:<mapId>；留空时只写本地联机最佳并明确提示未配置。
const TAPTAP_ONLINE_MODE_IDS: Record<string, string> = {
    'coop:wasteland': '', 'coop:industrial': '', 'coop:ruins': '', 'coop:metro': '', 'coop:core': '',
    'pvp:wasteland': '', 'pvp:industrial': '', 'pvp:ruins': '', 'pvp:metro': '', 'pvp:core': '',
};
// 用户提供的双人协作排行榜 ID；协作是无限生存，所有地图共用这一张榜。
const TAPTAP_COOP_BOARD_ID = 't9mocvm6rjn09ymxi8';

interface OnlineScoreRow { rank: number; name: string; score: number; }

interface WeaponDef {
    id: string; name: string; damage: number; rate: number; range: number; speed: number; pellets: number;
    spread: number; explosive: boolean; pierce: number; sfx: string; kind: string;
    price: number; power: number; accent: string; shake: number; stop: number; recoil: number; impact: number;
    special?: string; ammo?: number; reload?: number;
}
interface UpgradeDef { id: string; name: string; desc: string; icon: string; max: number; }
type CharBuild = 'medium' | 'lean' | 'heavy' | 'tech' | 'ghost';
type HeadGear = 'helmet' | 'medicHood' | 'scoutHood' | 'heavyHelm' | 'engineerHelm' | 'ghostHood'
    | 'urbanHood' | 'emberHelm' | 'hazmatHood' | 'furHood' | 'nvGoggles' | 'headwrap'
    | 'hornHelm' | 'mossHelm' | 'weldingMask' | 'hardHat' | 'voidHood' | 'bloodMask';
type CapeStyle = 'none' | 'scarf' | 'short' | 'tattered' | 'parka' | 'poncho' | 'leaf' | 'tendrils' | 'bloodRag';
type PackStyle = 'none' | 'radio' | 'medkit' | 'tanks' | 'chem' | 'antenna' | 'canteen'
    | 'shield' | 'brokenShield' | 'boiler' | 'exo' | 'core' | 'blade';
type ShoulderStyle = 'plate' | 'fur' | 'spikes' | 'moss' | 'broken';
type ArmStyle = 'normal' | 'tool' | 'shield' | 'blade';
type CoatStyle = 'none' | 'jacket' | 'trench' | 'hazmat' | 'parka' | 'armor' | 'robe' | 'wrap' | 'spectral';

interface CharLook {
    build: CharBuild;
    head: HeadGear;
    cape: CapeStyle;
    pack: PackStyle;
    shoulder: ShoulderStyle;
    arm: ArmStyle;
    coat: CoatStyle;
    primary: string;
    secondary: string;
    trim: string;
    skin: string;
    visor: string;
}
interface CharDef {
    id: string; name: string; line1: string; line2: string; hp: number; speed: number; damage: number;
    crit: number; regen: number; dash: number; frame: string; tint: string; scale: number; price: number; power: number;
    look: CharLook;
}
interface MapDef {
    id: string; name: string; line: string; accent: string; price: number; powerReq: number;
    ground: string; tint: string; hpMult: number; dmgMult: number;
    props: string[]; propCount: number; propTint: string;
    roster: { kind: string; from: number; weight: number }[];
    boss: string; bossName: string; bossStyle: string; bossTint: string; dust: string;
}
interface KindDef { hp: number; speed: number; radius: number; behavior: string; }
interface SkinDef {
    id: string; target: 'char' | 'weapon'; owner: string; name: string; desc: string; tint: string; frame?: string;
    look?: Partial<CharLook>;
}

const WEAPONS: WeaponDef[] = [
    { id: 'pistol', name: '制式手枪', damage: 18, rate: 0.42, range: 240, speed: 620, pellets: 1, spread: 0.035, explosive: false, pierce: 0, sfx: 'shot_pistol', kind: 'pistol', price: 0, power: 640, accent: '#e8d6a8', shake: 0.10, stop: 0.035, recoil: 4, impact: 12 },
    { id: 'rifle', name: '突击步枪', damage: 11, rate: 0.16, range: 300, speed: 760, pellets: 1, spread: 0.10, explosive: false, pierce: 0, sfx: 'shot_rifle', kind: 'rifle', price: 520, power: 760, accent: '#ffd36e', shake: 0.075, stop: 0.022, recoil: 3, impact: 9 },
    { id: 'shotgun', name: '霰弹枪', damage: 9, rate: 0.86, range: 180, speed: 520, pellets: 7, spread: 0.34, explosive: false, pierce: 0, sfx: 'shot_shotgun', kind: 'shotgun', price: 760, power: 820, accent: '#ff9a55', shake: 0.16, stop: 0.055, recoil: 9, impact: 18 },
    { id: 'sniper', name: '精准步枪', damage: 72, rate: 1.15, range: 400, speed: 1200, pellets: 1, spread: 0, explosive: false, pierce: 2, sfx: 'shot_sniper', kind: 'sniper', price: 1100, power: 980, accent: '#bfe8ff', shake: 0.18, stop: 0.075, recoil: 7, impact: 22 },
    { id: 'rocket', name: '火箭发射器', damage: 110, rate: 1.5, range: 300, speed: 430, pellets: 1, spread: 0, explosive: true, pierce: 0, sfx: 'rocket_launch', kind: 'rocket', price: 1500, power: 1180, accent: '#ff7b42', shake: 0.20, stop: 0.06, recoil: 10, impact: 26 },
    { id: 'smg', name: '冲锋枪', damage: 8, rate: 0.10, range: 250, speed: 700, pellets: 1, spread: 0.16, explosive: false, pierce: 0, sfx: 'shot_rifle', kind: 'smg', price: 900, power: 840, accent: '#ffe38c', shake: 0.06, stop: 0.016, recoil: 2, impact: 7 },
    { id: 'rail', name: '电磁轨道枪', damage: 95, rate: 1.35, range: 460, speed: 1800, pellets: 1, spread: 0, explosive: false, pierce: 4, sfx: 'shot_sniper', kind: 'rail', price: 1900, power: 1320, accent: '#70e6ff', shake: 0.22, stop: 0.08, recoil: 8, impact: 24 },
    { id: 'grenade', name: '榴弹发射器', damage: 55, rate: 1.05, range: 320, speed: 470, pellets: 1, spread: 0.02, explosive: true, pierce: 0, sfx: 'rocket_launch', kind: 'grenade', price: 1700, power: 1220, accent: '#ffbe62', shake: 0.16, stop: 0.05, recoil: 7, impact: 20 },
    { id: 'nuke', name: '核弹发射装置', damage: 9999, rate: 3.0, range: 520, speed: 300, pellets: 1, spread: 0, explosive: true, pierce: 0, sfx: 'nuke_launch', kind: 'nuke', price: 0, power: 2600, accent: '#ffd25e', shake: 0.45, stop: 0.12, recoil: 16, impact: 60, special: 'nuke', ammo: 1, reload: 180 },
];

const UPGRADES: UpgradeDef[] = [
    { id: 'damage', name: '穿甲弹头', desc: '所有武器伤害 +24%', icon: 'damage', max: 6 },
    { id: 'fire_rate', name: '快速扳机', desc: '全部武器射速 +18%', icon: 'fire_rate', max: 6 },
    { id: 'move', name: '轻装战术', desc: '移动速度 +12%', icon: 'move', max: 5 },
    { id: 'max_hp', name: '强化装甲', desc: '最大生命 +26 并回复', icon: 'max_hp', max: 6 },
    { id: 'magnet', name: '战场回收器', desc: '经验吸取范围 +70', icon: 'magnet', max: 4 },
    { id: 'crit', name: '弱点分析', desc: '暴击率 +7%', icon: 'crit', max: 6 },
    { id: 'range', name: '加长枪管', desc: '所有武器射程 +10%', icon: 'range', max: 5 },
    { id: 'bullet_speed', name: '高压推进药', desc: '弹速 +20%', icon: 'bullet_speed', max: 4 },
    { id: 'heal', name: '应急医疗包', desc: '立即恢复 45 点生命', icon: 'heal', max: 99 },
    { id: 'lifesteal', name: '嗜血回路', desc: '每次击杀回复 2 生命', icon: 'lifesteal', max: 3 },
    { id: 'pierce', name: '穿甲弹芯', desc: '子弹额外穿透 1 人', icon: 'pierce', max: 2 },
    { id: 'armor', name: '复合装甲', desc: '受到伤害 -10%', icon: 'armor', max: 4 },
    { id: 'dash', name: '战术步法', desc: '冲刺冷却 -14%', icon: 'dash', max: 3 },
];

interface BuffDef { id: string; name: string; short: string; icon: string; color: string; }
// Temporary battlefield pickups: 10 seconds, no permanent growth. Each one
// maps to an existing upgrade icon so the visual language stays consistent.
const BUFFS: BuffDef[] = [
    { id: 'rapid', name: '急速射击', short: '攻速 +80%', icon: 'fire_rate', color: '#ffd36e' },
    { id: 'power', name: '火力超载', short: '伤害 +50%', icon: 'damage', color: '#ff9a55' },
    { id: 'heal', name: '战地复苏', short: '回血 3/s', icon: 'heal', color: '#6fcf7a' },
    { id: 'armor', name: '硬化护盾', short: '减伤 30%', icon: 'armor', color: '#91b5ae' },
    { id: 'haste', name: '疾行激素', short: '移速 +35%', icon: 'move', color: '#70e6ff' },
    { id: 'crit', name: '瞄准增幅', short: '暴击 +25%', icon: 'crit', color: '#ffd25e' },
    { id: 'magnet', name: '磁力场', short: '吸取 +120', icon: 'magnet', color: '#70e6ff' },
    { id: 'vamp', name: '嗜血协议', short: '击杀回血 +4', icon: 'lifesteal', color: '#e0716a' },
];

const BASE_CHAR_LOOKS: Record<string, CharLook> = {
    ranger: {
        build: 'medium', head: 'helmet', cape: 'scarf', pack: 'radio', shoulder: 'plate', arm: 'normal', coat: 'jacket',
        primary: '#596b55', secondary: '#91a574', trim: '#d8b66e', skin: '#d6a27c', visor: '#9ce6d9',
    },
    medic: {
        build: 'medium', head: 'medicHood', cape: 'short', pack: 'medkit', shoulder: 'plate', arm: 'normal', coat: 'none',
        primary: '#d4d6c9', secondary: '#a94a42', trim: '#f0d293', skin: '#d8aa86', visor: '#8dd8e3',
    },
    scout: {
        build: 'lean', head: 'scoutHood', cape: 'scarf', pack: 'antenna', shoulder: 'plate', arm: 'normal', coat: 'jacket',
        primary: '#4e5d68', secondary: '#809eb2', trim: '#ddc77f', skin: '#d4a27e', visor: '#a0efff',
    },
    heavy: {
        build: 'heavy', head: 'heavyHelm', cape: 'none', pack: 'shield', shoulder: 'spikes', arm: 'shield', coat: 'armor',
        primary: '#58665a', secondary: '#8e986f', trim: '#ca9b5a', skin: '#c99770', visor: '#ffb170',
    },
    engineer: {
        build: 'tech', head: 'engineerHelm', cape: 'none', pack: 'boiler', shoulder: 'plate', arm: 'tool', coat: 'jacket',
        primary: '#706a55', secondary: '#b78a57', trim: '#e8c471', skin: '#d5a47c', visor: '#93e7ff',
    },
    ghost: {
        build: 'ghost', head: 'ghostHood', cape: 'tendrils', pack: 'core', shoulder: 'spikes', arm: 'blade', coat: 'robe',
        primary: '#303442', secondary: '#5d6382', trim: '#a88dff', skin: '#b69382', visor: '#bda5ff',
    },
};

const SKIN_LOOKS: Record<string, Partial<CharLook>> = {
    ranger_urban: {
        build: 'lean', head: 'urbanHood', cape: 'poncho', pack: 'canteen', shoulder: 'plate', coat: 'trench',
        primary: '#586c78', secondary: '#91a5ae', trim: '#c7d4d5', skin: '#d6a27c', visor: '#c4ffff',
    },
    ranger_ember: {
        build: 'heavy', head: 'emberHelm', cape: 'tattered', pack: 'radio', shoulder: 'broken', coat: 'armor',
        primary: '#6f4e3d', secondary: '#c0744d', trim: '#ffc16d', skin: '#cf9773', visor: '#ffba62',
    },
    medic_toxic: {
        build: 'tech', head: 'hazmatHood', cape: 'short', pack: 'chem', shoulder: 'plate', coat: 'hazmat',
        primary: '#687a3f', secondary: '#a8c75f', trim: '#e9ef9c', skin: '#b89178', visor: '#d7ff7e',
    },
    medic_snow: {
        build: 'heavy', head: 'furHood', cape: 'parka', pack: 'medkit', shoulder: 'fur', coat: 'parka',
        primary: '#d9e7e3', secondary: '#8db6c8', trim: '#f3e2ae', skin: '#d8aa86', visor: '#aef3ff',
    },
    scout_night: {
        build: 'lean', head: 'nvGoggles', cape: 'poncho', pack: 'antenna', shoulder: 'plate', coat: 'trench',
        primary: '#303d59', secondary: '#617ba8', trim: '#9db4e9', skin: '#d0a07c', visor: '#7bffc0',
    },
    scout_desert: {
        build: 'medium', head: 'headwrap', cape: 'scarf', pack: 'canteen', shoulder: 'plate', coat: 'wrap',
        primary: '#b49b62', secondary: '#e0c884', trim: '#f5e1a0', skin: '#d6a27c', visor: '#d9f0c6',
    },
    heavy_rust: {
        build: 'medium', head: 'hornHelm', cape: 'tattered', pack: 'brokenShield', shoulder: 'broken', coat: 'armor',
        primary: '#765244', secondary: '#b46d50', trim: '#e1a361', skin: '#c99770', visor: '#ff9b66',
    },
    heavy_moss: {
        build: 'heavy', head: 'mossHelm', cape: 'leaf', pack: 'shield', shoulder: 'moss', coat: 'robe',
        primary: '#536a52', secondary: '#82956e', trim: '#b9c58a', skin: '#c99770', visor: '#b5ff9d',
    },
    engineer_copper: {
        build: 'medium', head: 'weldingMask', cape: 'none', pack: 'boiler', shoulder: 'plate', arm: 'tool', coat: 'trench',
        primary: '#8a5e42', secondary: '#c88958', trim: '#ffd38c', skin: '#d5a47c', visor: '#8ff8ff',
    },
    engineer_steel: {
        build: 'tech', head: 'hardHat', cape: 'none', pack: 'exo', shoulder: 'plate', arm: 'tool', coat: 'armor',
        primary: '#69767b', secondary: '#aebfc5', trim: '#e7f0ef', skin: '#d5a47c', visor: '#9ceaff',
    },
    ghost_void: {
        build: 'lean', head: 'voidHood', cape: 'tendrils', pack: 'core', shoulder: 'spikes', arm: 'blade', coat: 'spectral',
        primary: '#222335', secondary: '#4a3e78', trim: '#bd8fff', skin: '#8b7182', visor: '#c9a5ff',
    },
    ghost_blood: {
        build: 'lean', head: 'bloodMask', cape: 'bloodRag', pack: 'blade', shoulder: 'spikes', arm: 'blade', coat: 'robe',
        primary: '#4a2b31', secondary: '#8e3e44', trim: '#d77870', skin: '#b69382', visor: '#ff8178',
    },
};

const CHARS: CharDef[] = [
    { id: 'ranger', name: '突击兵 · 均衡', line1: '生命 126 · 暴击 5%', line2: '伤害 100% · 移速 100%', hp: 126, speed: 1.0, damage: 1.0, crit: 0.05, regen: 0, dash: 2.6, frame: 'player_0', tint: '#ffffff', scale: 1.0, price: 0, power: 1000, look: BASE_CHAR_LOOKS.ranger },
    { id: 'medic', name: '医疗兵 · 耐久', line1: '生命 142 · 每秒回 0.7', line2: '伤害 91% · 移速 96%', hp: 142, speed: 0.96, damage: 0.91, crit: 0.02, regen: 0.7, dash: 2.8, frame: 'medic_0', tint: '#ffffff', scale: 1.0, price: 480, power: 1020, look: BASE_CHAR_LOOKS.medic },
    { id: 'scout', name: '侦察兵 · 机动', line1: '生命 110 · 暴击 12%', line2: '伤害 95% · 移速 114%', hp: 110, speed: 1.14, damage: 0.95, crit: 0.12, regen: 0, dash: 2.0, frame: 'scout_0', tint: '#ffffff', scale: 0.94, price: 480, power: 1030, look: BASE_CHAR_LOOKS.scout },
    { id: 'heavy', name: '重装兵 · 堡垒', line1: '生命 172 · 减伤 8%', line2: '伤害 102% · 移速 82%', hp: 172, speed: 0.82, damage: 1.02, crit: 0.03, regen: 0.2, dash: 3.1, frame: 'player_0', tint: '#91a58b', scale: 1.16, price: 980, power: 1150, look: BASE_CHAR_LOOKS.heavy },
    { id: 'engineer', name: '工兵 · 续航', line1: '生命 124 · 每秒回 0.4', line2: '伤害 93% · 移速 102%', hp: 124, speed: 1.02, damage: 0.93, crit: 0.08, regen: 0.4, dash: 2.4, frame: 'medic_1', tint: '#d8a265', scale: 0.98, price: 880, power: 1080, look: BASE_CHAR_LOOKS.engineer },
    { id: 'ghost', name: '幽灵 · 猎杀', line1: '生命 104 · 暴击 18%', line2: '伤害 112% · 移速 110%', hp: 104, speed: 1.10, damage: 1.12, crit: 0.18, regen: 0, dash: 2.2, frame: 'scout_1', tint: '#b79cff', scale: 0.96, price: 1280, power: 1180, look: BASE_CHAR_LOOKS.ghost },
];

const MAPS: MapDef[] = [
    {
        id: 'wasteland', name: '荒原边境', line: '开阔废土 · 威胁 1.0', accent: '#b9864f', price: 0, powerReq: 1000,
        ground: 'ground_wasteland', tint: '#ffffff', hpMult: 1.0, dmgMult: 1.0,
        props: ['prop_deadtree', 'prop_tumble', 'bones', 'wreck', 'rock', 'sign', 'bush', 'woodcrate'], propCount: 50, propTint: '#efe6d2',
        roster: [{ kind: 'dust_walker', from: 0, weight: 60 }, { kind: 'dust_runner', from: 18, weight: 26 }, { kind: 'dust_brute', from: 72, weight: 14 }],
        boss: 'boss_dune', bossName: '裂口暴君', bossStyle: 'charger', bossTint: '#c86a52', dust: '#c4bc98',
    },
    {
        id: 'industrial', name: '废弃工业区', line: '钢铁残骸 · 威胁 1.15', accent: '#71818c', price: 360, powerReq: 1200,
        ground: 'ground_industrial', tint: '#dfe6e2', hpMult: 1.15, dmgMult: 1.05,
        props: ['prop_pipe', 'prop_beam', 'prop_hazard', 'barrel', 'tire', 'rubble', 'wreck', 'sign'], propCount: 60, propTint: '#c9d4d2',
        roster: [{ kind: 'mech_welder', from: 0, weight: 46 }, { kind: 'mech_drone', from: 14, weight: 30 }, { kind: 'mech_hydra', from: 70, weight: 24 }],
        boss: 'boss_furnace', bossName: '熔炉镇压者', bossStyle: 'charger', bossTint: '#d07848', dust: '#8d989c',
    },
    {
        id: 'ruins', name: '沉没城区', line: '灰烬废墟 · 威胁 1.3', accent: '#a56452', price: 520, powerReq: 1400,
        ground: 'ground_ruins', tint: '#f0d0c4', hpMult: 1.3, dmgMult: 1.12,
        props: ['prop_brick', 'prop_slab', 'rubble', 'wreck', 'bones', 'rock', 'bush', 'sign'], propCount: 62, propTint: '#d8b0a0',
        roster: [{ kind: 'ember_walker', from: 0, weight: 45 }, { kind: 'ember_stalker', from: 16, weight: 30 }, { kind: 'ember_bomber', from: 44, weight: 25 }],
        boss: 'boss_ember', bossName: '焚城巨像', bossStyle: 'charger', bossTint: '#d86038', dust: '#c8a08c',
    },
    {
        id: 'metro', name: '幽暗地铁', line: '地下隧道 · 威胁 1.5', accent: '#6f94b8', price: 760, powerReq: 1700,
        ground: 'ground_metro', tint: '#9fb6cf', hpMult: 1.5, dmgMult: 1.2,
        props: ['prop_rail', 'prop_bench', 'prop_signal', 'rubble', 'tire', 'bones', 'sign', 'woodcrate'], propCount: 44, propTint: '#8fa6bd',
        roster: [{ kind: 'metro_crawler', from: 0, weight: 45 }, { kind: 'metro_spitter', from: 20, weight: 30 }, { kind: 'metro_stalker', from: 55, weight: 25 }],
        boss: 'boss_nest', bossName: '深渊巢母', bossStyle: 'weaver', bossTint: '#a06bd0', dust: '#7f9ab4',
    },
    {
        id: 'core', name: '辐射核心', line: '熔毁禁区 · 威胁 1.75', accent: '#b35f4e', price: 1100, powerReq: 2100,
        ground: 'ground_core', tint: '#ffb3a0', hpMult: 1.75, dmgMult: 1.3,
        props: ['prop_rod', 'prop_radsign', 'prop_hazard', 'barrel', 'rubble', 'rock', 'bones', 'sign'], propCount: 52, propTint: '#c99a86',
        roster: [{ kind: 'core_spore', from: 0, weight: 40 }, { kind: 'core_fission', from: 18, weight: 35 }, { kind: 'core_hulk', from: 80, weight: 25 }],
        boss: 'boss_core', bossName: '熔核吞噬者', bossStyle: 'weaver', bossTint: '#8ce09a', dust: '#8fd08f',
    },
];

const OBSTACLE_PROPS: Record<string, string[]> = {
    wasteland: ['wreck', 'rock', 'prop_deadtree', 'woodcrate'],
    industrial: ['wreck', 'prop_pipe', 'prop_beam', 'barrel'],
    ruins: ['rubble', 'prop_slab', 'prop_brick', 'wreck'],
    metro: ['prop_rail', 'prop_bench', 'prop_signal', 'woodcrate'],
    core: ['prop_rod', 'barrel', 'rubble', 'prop_hazard'],
};

const KINDS: Record<string, KindDef> = {
    dust_walker: { hp: 40, speed: 66, radius: 14, behavior: 'chase' },
    dust_runner: { hp: 24, speed: 118, radius: 11, behavior: 'fast' },
    dust_brute: { hp: 152, speed: 39, radius: 23, behavior: 'tank' },
    mech_welder: { hp: 46, speed: 60, radius: 14, behavior: 'ranged' },
    mech_drone: { hp: 26, speed: 132, radius: 12, behavior: 'fast' },
    mech_hydra: { hp: 196, speed: 35, radius: 24, behavior: 'tank' },
    ember_walker: { hp: 52, speed: 70, radius: 14, behavior: 'chase' },
    ember_stalker: { hp: 30, speed: 128, radius: 11, behavior: 'dash' },
    ember_bomber: { hp: 58, speed: 74, radius: 15, behavior: 'bomb' },
    metro_crawler: { hp: 18, speed: 128, radius: 9, behavior: 'swarm' },
    metro_spitter: { hp: 44, speed: 58, radius: 14, behavior: 'ranged' },
    metro_stalker: { hp: 74, speed: 94, radius: 15, behavior: 'dash' },
    core_spore: { hp: 48, speed: 52, radius: 13, behavior: 'ranged' },
    core_fission: { hp: 64, speed: 78, radius: 15, behavior: 'split' },
    core_hulk: { hp: 246, speed: 40, radius: 24, behavior: 'tank' },
};

// TapTap custom messages are capped at 2048 bytes per packet. Keep the
// snapshot comfortably below that or the room silently drops the whole thing.
const ONLINE_PACKET_LIMIT = 1980;
const ONLINE_SNAPSHOT_BUDGET = 1900;
const ONLINE_ENEMY_KINDS: string[] = Object.keys(KINDS).concat(MAPS.map(m => m.boss));
const ONLINE_ENEMY_KIND_INDEX: Record<string, number> = {};
ONLINE_ENEMY_KINDS.forEach((kind, i) => { ONLINE_ENEMY_KIND_INDEX[kind] = i; });

const CHAR_SKINS: SkinDef[] = [
    { id: 'ranger_urban', target: 'char', owner: 'ranger', name: '突击兵 · 城市迷彩', desc: '兜帽风衣 · 防毒面罩 · 灰蓝战术装', tint: '#9bb7c9', frame: 'player_1', look: SKIN_LOOKS.ranger_urban },
    { id: 'ranger_ember', target: 'char', owner: 'ranger', name: '突击兵 · 烬火', desc: '破损头盔 · 焦痕披风 · 余烬排气口', tint: '#d68a63', frame: 'player_0', look: SKIN_LOOKS.ranger_ember },
    { id: 'medic_toxic', target: 'char', owner: 'medic', name: '医疗兵 · 生化绿', desc: '防化兜帽 · 双滤毒罐 · 荧光防护服', tint: '#93d38c', frame: 'medic_0', look: SKIN_LOOKS.medic_toxic },
    { id: 'medic_snow', target: 'char', owner: 'medic', name: '医疗兵 · 极地白', desc: '毛领派克大衣 · 头灯 · 雪地救援包', tint: '#d8e8e2', frame: 'medic_1', look: SKIN_LOOKS.medic_snow },
    { id: 'scout_night', target: 'char', owner: 'scout', name: '侦察兵 · 夜行', desc: '夜视三目镜 · 潜行斗篷 · 信号天线', tint: '#718ab5', frame: 'scout_0', look: SKIN_LOOKS.scout_night },
    { id: 'scout_desert', target: 'char', owner: 'scout', name: '侦察兵 · 沙暴', desc: '沙色头巾 · 防风护目镜 · 水壶背带', tint: '#d6bd7a', frame: 'scout_1', look: SKIN_LOOKS.scout_desert },
    { id: 'heavy_rust', target: 'char', owner: 'heavy', name: '重装兵 · 锈铁', desc: '裂角重盔 · 破损肩甲 · 废铁大盾', tint: '#c07858', frame: 'player_0', look: SKIN_LOOKS.heavy_rust },
    { id: 'heavy_moss', target: 'char', owner: 'heavy', name: '重装兵 · 苔原', desc: '苔藓重甲 · 藤叶披风 · 生锈护盾', tint: '#84987a', frame: 'player_1', look: SKIN_LOOKS.heavy_moss },
    { id: 'engineer_copper', target: 'char', owner: 'engineer', name: '工兵 · 紫铜', desc: '焊工面罩 · 铜锅炉背包 · 机械工具臂', tint: '#c88f5a', frame: 'medic_1', look: SKIN_LOOKS.engineer_copper },
    { id: 'engineer_steel', target: 'char', owner: 'engineer', name: '工兵 · 冷钢', desc: '银灰安全帽 · 外骨骼支架 · 扫描仪臂', tint: '#a9bcc2', frame: 'medic_0', look: SKIN_LOOKS.engineer_steel },
    { id: 'ghost_void', target: 'char', owner: 'ghost', name: '幽灵 · 虚空', desc: '虚空兜帽 · 能量核心 · 飘浮触须', tint: '#a48de0', frame: 'scout_1', look: SKIN_LOOKS.ghost_void },
    { id: 'ghost_blood', target: 'char', owner: 'ghost', name: '幽灵 · 赤痕', desc: '血色面罩 · 破损披巾 · 背刃', tint: '#d47878', frame: 'scout_0', look: SKIN_LOOKS.ghost_blood },
];

const WEAPON_SKINS: SkinDef[] = [
    { id: 'pistol_ivory', target: 'weapon', owner: 'pistol', name: '手枪 · 双点灼光', desc: '双轨曳光 · 暖白枪口星芒', tint: '#f0dfb2' },
    { id: 'pistol_viper', target: 'weapon', owner: 'pistol', name: '手枪 · 毒牙脉冲', desc: '交替跳色 · 高频脉冲拖尾', tint: '#9ad36e' },
    { id: 'rifle_ember', target: 'weapon', owner: 'rifle', name: '步枪 · 烬火割线', desc: '三段火线 · 橙烬残留', tint: '#ff9a5e' },
    { id: 'rifle_frost', target: 'weapon', owner: 'rifle', name: '步枪 · 霜裂脉冲', desc: '霜蓝分段 · 冷光切割', tint: '#8dd8ff' },
    { id: 'shotgun_brass', target: 'weapon', owner: 'shotgun', name: '霰弹 · 黄铜扇火', desc: '扇形火花 · 重型命中环', tint: '#ffd36e' },
    { id: 'shotgun_blood', target: 'weapon', owner: 'shotgun', name: '霰弹 · 赤锈爆裂', desc: '赤红霰火 · 爆裂碎屑', tint: '#ff7868' },
    { id: 'sniper_ghost', target: 'weapon', owner: 'sniper', name: '狙击 · 幽灵贯线', desc: '贯穿冷光 · 长轨残影', tint: '#b8efff' },
    { id: 'sniper_gold', target: 'weapon', owner: 'sniper', name: '狙击 · 日冕光束', desc: '金色光束 · 太阳耀斑', tint: '#ffd76e' },
    { id: 'rocket_toxic', target: 'weapon', owner: 'rocket', name: '火箭 · 毒焰尾迹', desc: '绿焰喷流 · 烟柱拖尾', tint: '#8fe07a' },
    { id: 'rocket_void', target: 'weapon', owner: 'rocket', name: '火箭 · 虚空冲击', desc: '紫焰喷流 · 空间涟漪', tint: '#c79bff' },
    { id: 'smg_mint', target: 'weapon', owner: 'smg', name: '冲锋 · 薄荷蜂群', desc: '高频蜂群 · 细碎流火', tint: '#8ff0c5' },
    { id: 'smg_rose', target: 'weapon', owner: 'smg', name: '冲锋 · 玫红蜂群', desc: '玫红流火 · 交错抖动', tint: '#ff9ac0' },
    { id: 'rail_blue', target: 'weapon', owner: 'rail', name: '轨道 · 深蓝折跃', desc: '双弧电弧 · 折线闪电', tint: '#6ca8ff' },
    { id: 'rail_white', target: 'weapon', owner: 'rail', name: '轨道 · 白噪雷暴', desc: '纯白雷暴 · 高频电弧', tint: '#ffffff' },
    { id: 'grenade_moss', target: 'weapon', owner: 'grenade', name: '榴弹 · 苔绿火弧', desc: '旋转火弧 · 绿色爆焰', tint: '#b4d87a' },
    { id: 'grenade_amber', target: 'weapon', owner: 'grenade', name: '榴弹 · 琥珀火弧', desc: '抛体火弧 · 琥珀爆焰', tint: '#ffb45e' },
];

const ALL_SKINS = CHAR_SKINS.concat(WEAPON_SKINS);

const META_DEFS = [
    { key: 'power', name: '战术弹药', desc: '永久伤害 +6%', cost: 70, max: 6 },
    { key: 'vitality', name: '野战医疗', desc: '永久生命 +12', cost: 60, max: 6 },
    { key: 'training', name: '战场训练', desc: '永久移速 +4%', cost: 55, max: 6 },
    { key: 'crit', name: '精准校准', desc: '永久暴击率 +2.5%', cost: 90, max: 6 },
    { key: 'fireRate', name: '快速换弹', desc: '永久攻速 +4%', cost: 85, max: 6 },
    { key: 'armor', name: '防弹插板', desc: '永久减伤 +3%', cost: 95, max: 6 },
];

// ---------------------------------------------------------------- types
type Mode = 'loading' | 'menu' | 'playing' | 'paused' | 'upgrade' | 'result' | 'armory' | 'endlessMenu' | 'onlineMenu' | 'friendRoom' | 'friendJoin' | 'settings' | 'revive';
type ArmoryTab = 'char' | 'weapon' | 'charSkin' | 'weaponSkin' | 'map' | 'base';

interface EndlessRecord { t: number; name: string; id: string; }

interface SaveData {
    coins: number; bestTime: number; totalKills: number; runs: number; wins: number;
    character: string; map: string; weapon: string;
    ownedChars: string[]; ownedMaps: string[]; ownedWeapons: string[]; ownedSkins: string[];
    charSkin: string; weaponSkin: string;
    adProgress: Record<string, number>;
    trialUntil: number;
    nukeNextRun: boolean;
    profileName: string; profileId: string;
    tapName: string; tapId: string;
    controlMode: 'auto' | 'manual';
    endlessTimes: Record<string, EndlessRecord[]>;
    onlineCoopBest?: number; onlinePvpBest?: number; onlineRuns?: number;
    meta: { power: number; vitality: number; training: number; crit: number; fireRate: number; armor: number };
}

interface Sp { node: Node; sprite: Sprite; ut: UITransform; }

interface Enemy {
    id: number; x: number; y: number; hp: number; maxHp: number; speed: number; radius: number;
    kind: string; elite: boolean; boss: number; attack: number; flash: number; flashMax: number;
    spawnAnim: number; chargeCd: number; chargeTime: number; chargeX: number; chargeY: number;
    spiral: number; spiralTimer: number; summonCd: number; phase: number; flip: number; tint: Color;
    target?: number; targetAt?: number;
    node: Node; body: Sp; flashSp: Sp; used: boolean; gen: number;
}
interface Bullet { id?: number; netStamp?: number; x: number; y: number; px: number; py: number; sx?: number; sy?: number; fresh?: boolean; vx: number; vy: number; damage: number; life: number; crit: boolean; explosive: boolean; pierce: number; kind: string; hit: number[]; bounce?: number; }
interface Obstacle { x: number; y: number; w: number; h: number; node: Node; kind: string; }
interface EBullet { id?: number; x: number; y: number; px?: number; py?: number; vx: number; vy: number; life: number; damage: number; radius: number; boss: boolean; bounce?: number; }
interface Orb { x: number; y: number; value: number; seed: number; life: number; }
interface Pickup { id: number; x: number; y: number; kind: string; seed: number; life: number; buff?: string; }
interface Particle { x: number; y: number; vx: number; vy: number; life: number; maxLife: number; color: Color; size: number; drag: number; }
interface Floater { x: number; y: number; text: string; life: number; maxLife: number; color: Color; size: number; punch: number; }
interface HitPulse { x: number; y: number; life: number; maxLife: number; crit: boolean; angle: number; color?: Color; }
interface Decal { x: number; y: number; rot: number; life: number; maxLife: number; }
interface Tracer { ax: number; ay: number; bx: number; by: number; life: number; maxLife: number; color?: Color; }
interface Shell { x: number; y: number; vx: number; vy: number; rot: number; spin: number; life: number; }
interface Ghost { x: number; y: number; rot: number; life: number; maxLife: number; flash: boolean; color?: Color; }
interface Blast { x: number; y: number; radius: number; life: number; maxLife: number; color?: Color; core?: Color; }
interface Prop { x: number; y: number; frame: SpriteFrame; rot: number; scale: number; }
interface Dust { x: number; y: number; phase: number; }
interface ArmoryItem {
    kind: ArmoryTab; id: string; index: number; title: string; desc: string; status: string;
    action: string; owned: boolean; selected: boolean; price: number; skin?: SkinDef; trial?: boolean;
}

const C = (r: number, g: number, b: number, a = 255) => new Color(r, g, b, a);
const COL_BG = C(8, 11, 14);
const COL_PANEL = C(19, 25, 29, 245);
const COL_PANEL2 = C(26, 34, 38, 240);
const COL_LINE = C(77, 93, 92, 200);
const COL_GOLD = C(242, 193, 92);
const COL_GOLD_DIM = C(178, 137, 63);
const COL_TEXT = C(235, 236, 226);
const COL_MUTED = C(144, 160, 158);
const COL_RED = C(204, 82, 67);
const COL_GREEN = C(111, 207, 122);
const COL_BLUE = C(94, 167, 214);

function rad(d: number) { return d * Math.PI / 180; }
function deg(r: number) { return r * 180 / Math.PI; }
function clamp(v: number, a: number, b: number) { return v < a ? a : (v > b ? b : v); }
function len(x: number, y: number) { return Math.sqrt(x * x + y * y); }
function dist(ax: number, ay: number, bx: number, by: number) { return len(ax - bx, ay - by); }
// Signed shortest angular difference, always in [-PI, PI]. Aim filtering must
// use this instead of raw subtraction or a flick across the -PI/PI seam spins
// the gun all the way around the long way.
function angleDelta(a: number, b: number) {
    let d = a - b;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    return d;
}
function easeOut(t: number) { t = clamp(t, 0, 1); return 1 - (1 - t) * (1 - t) * (1 - t); }
function fmtTime(v: number) { const m = Math.floor(v / 60), s = Math.floor(v % 60); return `${m < 10 ? '0' : ''}${m}:${s < 10 ? '0' : ''}${s}`; }
function fmtClock(d: Date) { const p = (n: number) => (n < 10 ? '0' : '') + n; return p(d.getHours()) + ':' + p(d.getMinutes()); }
function segDist(px: number, py: number, ax: number, ay: number, bx: number, by: number) {
    const abx = bx - ax, aby = by - ay, l2 = abx * abx + aby * aby;
    if (l2 <= 0.0001) return dist(px, py, ax, ay);
    let t = ((px - ax) * abx + (py - ay) * aby) / l2; t = clamp(t, 0, 1);
    return dist(px, py, ax + abx * t, ay + aby * t);
}

// ---------------------------------------------------------------- component
@ccclass('ZeroFrontierMain')
export class ZeroFrontierMain extends Component {
    private mode: Mode = 'loading';
    private ready = false;
    private uiTime = 0;
    private menuTime = 0;
    private bootT0 = (globalThis as any).__ZF_STARTUP && typeof (globalThis as any).__ZF_STARTUP.t0 === 'number'
        ? (globalThis as any).__ZF_STARTUP.t0
        : ((globalThis as any).performance && (globalThis as any).performance.now
            ? (globalThis as any).performance.now() : Date.now());
    private bootMarks: { name: string; ms: number; mem?: number }[] = [];
    private bootFrameMarked = false;
    private bootEnvLogged = false;

    private bootMemMb(): number | null {
        const perf = (globalThis as any).performance;
        const mem = perf && (perf as any).memory;
        if (mem && typeof mem.usedJSHeapSize === 'number') {
            return Math.round((mem.usedJSHeapSize / 1048576) * 10) / 10;
        }
        return null;
    }

    private bootMark(name: string) {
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

    private startupMs(name: string): number | null {
        const entry = (globalThis as any).__ZF_STARTUP;
        if (entry && entry.marks && typeof entry.marks[name] === 'number') return entry.marks[name];
        const mark = this.bootMarks.find((m) => m.name === name);
        return mark ? mark.ms : null;
    }

    private fmtBootMs(ms: number): string {
        return ms >= 1000 ? (ms / 1000).toFixed(2) + 's' : Math.round(ms) + 'ms';
    }

    // Shown in Settings so a real device can report the cold-start split
    // without a console: engine import, application init, menu build, total.
    private startupSummary(): string {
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

    private rootUt!: UITransform;
    private bgGfx!: Graphics;
    private world!: Node;
    private groundNode!: Node;
    private groundSprite!: Sprite;
    private groundUt!: UITransform;
    private decalGfx!: Graphics;
    private propLayer!: Node;
    private obstacleLayer!: Node;
    private obstacles: Obstacle[] = [];
    private pickupGfx!: Graphics;
    private pickupLayer!: Node;
    private shadowGfx!: Graphics;
    private enemyLayer!: Node;
    private playerNode!: Node;
    private playerSprite!: Sprite;
    private playerUt!: UITransform;
    private playerModelNode!: Node;
    private playerModelGfx!: Graphics;
    private playerOpacity!: UIOpacity;
    private remotePlayerNode!: Node;
    private remotePlayerModelGfx!: Graphics;
    private remotePlayerOpacity!: UIOpacity;
    private fxGfx!: Graphics;
    private reticleGfx!: Graphics;
    private floatLayer!: Node;
    private uiGfx!: Graphics;
    private menuBustLayer!: Node;
    private armoryDetailGfx!: Graphics;
    private armoryPreviewGfx!: Graphics;
    private adGfx!: Graphics;
    private labelLayer!: Node;
    private camera: Camera | null = null;

    private frameMap: Record<string, SpriteFrame> = {};
    private audioMap: Record<string, AudioClip> = {};
    private audioPending: Record<string, ((clip: AudioClip | null) => void)[]> = {};
    private audioLoading: Record<string, boolean> = {};
    private audioMissing: Record<string, boolean> = {};
    private labels: Record<string, Label> = {};
    private menuBusts: Node[] = [];
    private menuBustGfx: Graphics[] = [];
    private floaterLabels: Label[] = [];

    private bgmSource!: AudioSource;
    private sfxSource!: AudioSource;
    private bgmName = '';
    private audioReady = false;

    private save: SaveData = {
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

    private armoryTab: ArmoryTab = 'char';
    private armoryPage = 0;
    private armoryDetail: ArmoryItem | null = null;
    private armoryShownItems: ArmoryItem[] = [];
    // Armory pages use the same swipe language as the menu: drag follows the
    // finger a little, release snaps to the previous/next page with a short slide.
    private armoryTouchId = -1;
    private armoryTouchX = 0;
    private armoryTouchY = 0;
    private armorySwiped = false;
    private armoryDragOffset = 0;
    private armorySlideOffset = 0;
    // Continuous horizontal menu strips: value is the fractional index of the
    // left-most visible card, target is its snapped resting position.
    private menuScroll = { char: 0, map: 0, meta: 0 };
    private menuScrollTarget = { char: 0, map: 0, meta: 0 };
    private menuCardBase = { char: -1, map: -1, meta: -1 };
    private menuLastX = 0;
    private menuLastY = 0;
    private adTimer = 0;
    private adKind = '';
    private adId = '';
    private adTitle = '';
    private adHint = '';
    private adReturnMode: Mode = 'menu';
    private endlessChar = 'ranger';
    private endlessMap = 'wasteland';
    private runEndless = false;
    private mapHpMult = 1;
    private mapDustColor: Color = C(196, 188, 152);
    private mapDmgMult = 1;
    private fireBoostTime = 0;
    private fireBoostCd = 0;
    private ghostBoostTime = 0;
    private ghostBoostCd = 0;
    private infiniteNukeTime = 0;
    private infiniteNukeCd = 0;
    private infiniteNukeGranted = false;
    private infiniteNukePrevWeapon = -1;
    private infiniteNukeTrialBefore = false;
    private infiniteNukeVolleyTimer = 0;
    private infiniteNukeSfxCd = 0;
    private infiniteNukeVolleyShots = 0;
    private boostMenuOpen = false;

    // Nuke launcher: ad reward is armed for the next run, never forced into the current run.
    // Once carried, it is a normal switchable weapon with a 180 s cooldown between shells.
    private nukeTrialRun = false;
    private nukeAmmo = 0;
    private nukeReload = 0;
    private nukeDetonating = false;
    private nukeFlash = 0;

    // TapTap online battle (2-player, host-authoritative snapshots)
    private onlineManager: any = null;
    private onlineListenerReady = false;
    private onlineKind: 'coop' | 'pvp' | '' = '';
    private onlineRole: 'host' | 'guest' = 'host';
    private onlinePlayerId = '';
    private onlinePeerId = '';
    private onlineRoomId = '';
    private onlineConnected = false;
    private onlineInRoom = false;
    private onlineConnectPromise: Promise<any> | null = null;
    private onlineLeavePromise: Promise<void> | null = null;
    private onlineMatchPending = false;
    private onlineStarted = false;
    private onlineStatus = '';
    private onlineToast = '';
    private onlineSendTimer = 0;
    private onlineSnapshotTimer = 0;
    private onlineRemoteX = 0;
    private onlineRemoteY = 0;
    // Host picks a fresh, symmetric 1v1 spawn pair each match and sends it in
    // the start packet, so both clients render the same battlefield positions.
    private onlinePvpSpawn: { hx: number; hy: number; gx: number; gy: number } | null = null;
    // Server-authoritative movement is rendered with client-side interpolation:
    // targetX/Y is the latest authority position, VX/VY is dead-reckoning velocity
    // from the last two packets, and X/Y is the smoothed render position.
    private onlineRemoteTargetX = 0;
    private onlineRemoteTargetY = 0;
    private onlineRemoteVX = 0;
    private onlineRemoteVY = 0;
    private onlineRemoteLastPacketAt = 0;
    private onlineReviveHoldUntil = 0;
    private onlineGuestUi = false;
    private onlinePaused = false;
    private onlinePauseOwner = '';
    private pauseResumeMode: Mode = 'playing';
    private onlineGuestContactCd = new Map<number, number>();
    private onlineHurtQueue = 0;
    private onlineBulletHitIds = new Set<number>();
    private onlineLastSnapshotBytes = 0;
    private onlineLastPacketBytes = 0;
    private onlineDroppedPackets = 0;
    private onlineEnemyNet = new Map<number, { tx: number; ty: number; vx: number; vy: number; at: number }>();
    private onlineRemoteHp = 100;
    private onlineRemoteMaxHp = 100;
    private onlineRemoteHpVisual = 100;
    private onlineRemoteHitFlash = 0;
    private onlineRemoteDown = false;
    private onlineRemoteDownAt = 0;
    private onlineLocalDownFx = false;
    private onlineRemoteReady = false;
    private onlineRemoteKills = 0;
    private onlineRemoteAtk = 0;
    private onlineGuestHp = 100;
    private onlineGuestMaxHp = 100;
    private onlineInput = { x: 0, y: 0, aim: 0, fire: false, dash: 0 };
    private onlineLastDashSeq = 0;
    private onlinePvpDamage = 0;
    private onlinePvpTaken = 0;
    private onlineSnapshotClock = 0;
    private onlineModeStart = 0;
    private onlineResultSent = false;
    private onlineHitQueue: { id: number; d: number }[] = [];
    private onlineExitArmedAt = -10;
    private onlineDmgQueue = 0;
    // Friend room: 6-digit room name, joined by scanning the same room type list.
    private friendRoomKind: 'coop' | 'pvp' = 'coop';
    private friendRoomCode = '';
    private friendJoinCode = '';
    private friendWaiting = false;
    private friendCreatePending = false;
    private friendJoinPending = false;

    // TapTap cloud save (local-first backup / new-device restore)
    private cloudManager: any = null;
    private cloudFs: any = null;
    private cloudInitDone = false;
    private cloudUuid = '';
    private cloudFileId = '';
    private cloudLastSnapshot = '';
    private cloudLastUpload = 0;
    private cloudSyncing = false;
    private cloudStatus: 'off' | 'idle' | 'syncing' | 'ready' | 'error' = 'off';
    private cloudMessage = '本机存档';
    private hadLocalSave = false;
    private cloudTimer: any = null;
    private cloudApplying = false;

    // TapTap online leaderboard
    private lbManager: any = null;
    private lbStatus: 'disabled' | 'offline' | 'loading' | 'ready' | 'error' = 'disabled';
    private lbMessage = '';
    private lbRows: OnlineScoreRow[] = [];
    private lbRowsMap = '';
    private lbRequestSeq = 0;
    private lbCache: Record<string, { at: number; rows: OnlineScoreRow[] }> = {};
    private lbSubmitText = '';
    private coopLbStatus: 'disabled' | 'offline' | 'loading' | 'ready' | 'error' = 'disabled';
    private coopLbMessage = '';
    private coopLbRows: OnlineScoreRow[] = [];
    private coopLbCache: { at: number; rows: OnlineScoreRow[] } | null = null;
    private coopLbRequestSeq = 0;

    // run state
    private charId = 'ranger';
    private mapId = 'wasteland';
    private elapsed = 0;
    private spawnTimer = 0;
    private shotTimer = 0;
    private dashCd = 0;
    private dashCdMax = 2.6;
    private invuln = 0;
    private hitStop = 0;
    private shake = 0;
    private ended = false;
    private playerHp = 115;
    private maxHp = 115;
    private hudHpVisual = 115;
    private xp = 0;
    private xpNext = 30;
    private level = 1;
    private pendingLevels = 0;
    private kills = 0;
    private coinsEarned = 0;
    private combo = 0;
    private comboTimer = 0;
    private reviveUsed = false;
    private reviveCount = 0;
    private runVictory = false;
    private frameMs = 16.7;
    private fxQuality = 1;
    private hudFrame = 0;
    private hudLabelTimer = 0;
    private worldDrawTick = 0;
    private tapName = '';
    private tapUserId = '';
    private tapProfileStatus = 'idle';
    private tapProfileLoading = false;
    private tapProfileTouched = false;
    private tapLoginReady = false;
    private tapLoginPending = false;
    private tapLoginFailed = false;
    private tapLoginWaiters: Array<() => void> = [];
    private tapInfoButton: any = null;
    private tapLastError = '';
    private tapAuthorizeTried = false;
    private controlMode: 'auto' | 'manual' = 'auto';
    private manualFiring = false;
    private manualFireId = -1;
    private manualAimKnobX = 0;
    private manualAimKnobY = 0;
    // The aim stick is anchored where the thumb first lands on the fire button,
    // not at a fixed screen point. This removes the "press near the rim and the
    // first shot points sideways" problem and lets the thumb keep working after
    // it slides outside the button.
    private manualAimStartX = 0;
    private manualAimStartY = 0;
    private manualAimTargetAngle = 0;
    private manualAimHasDirection = false;
    private manualAimDragDist = 0;
    private menuTouchId = -1;
    private menuTouchX = 0;
    private menuTouchY = 0;
    private menuSwiped = false;
    private menuTouchSection = '';
    private weaponIndex = 0;
    private damageMult = 1;
    private fireMult = 1;
    private rangeMult = 1;
    private moveMult = 1;
    private bulletSpeedMult = 1;
    private critChance = 0.12;
    private magnetRange = 150;
    private pierceExtra = 0;
    private armorReduction = 0;
    private lifesteal = 0;
    private regen = 0;
    private upgradeLevels: Record<string, number> = {};
    private buffTimers: Record<string, number> = {};
    private nextBuffAt = 26;
    private pickupSeq = 1;

    private px = 0; private py = 0;
    private aimAngle = 0; private recoil = 0;
    private dashDirX = 1; private dashDirY = 0;
    private camX = 0; private camY = 0;
    private playerMoving = false;

    private enemies: Enemy[] = [];
    private enemyFree: Enemy[] = [];
    private batchKilling = false;
    private bullets: Bullet[] = [];
    private onlineRemoteBullets: Bullet[] = [];
    private enemyBullets: EBullet[] = [];
    private orbs: Orb[] = [];
    private pickups: Pickup[] = [];
    private particles: Particle[] = [];
    private floaters: Floater[] = [];
    private pulses: HitPulse[] = [];
    private decals: Decal[] = [];
    private tracers: Tracer[] = [];
    private shells: Shell[] = [];
    private ghosts: Ghost[] = [];
    private blasts: Blast[] = [];
    private shockwaves: { x: number; y: number; maxR: number; life: number; maxLife: number; color: Color; width: number }[] = [];
    private props: Prop[] = [];
    private dusts: Dust[] = [];
    private pickupNodes: Sp[] = [];

    private nextEnemyId = 1;
    private nextEnemyBulletId = 1;
    private nextPlayerBulletId = 1;
    private nextWave = 0;
    private nextCrate = 75;
    private bossNext = 0;
    private bossActive: Enemy | null = null;
    private bossName = '';
    private bossTint = COL_RED;
    private boss1Done = false;
    private boss2Done = false;

    private tutorialTimer = 0;
    private toastTimer = 0;
    private toastText = '';
    private bannerTimer = 0;
    private bannerText = '';
    private bannerColor = COL_GOLD;
    private hurtFlash = 0;
    private screenFlash = 0;
    private screenFlashColor = COL_GOLD;
    private dashProgress = 1;
    private joystickActive = false;
    private joystickId = -1;
    private joyX = 0; private joyY = 0;
    private joyKnobX = 0; private joyKnobY = 0;
    private keys = new Set<number>();

    private upgradeChoices: { id: string; name: string; desc: string; icon: string; level: number }[] = [];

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
    private node2(name: string, parent: Node): Node {
        const n = new Node(name);
        n.layer = Layers.Enum.UI_2D;
        parent.addChild(n);
        return n;
    }

    private makeSprite(name: string, parent: Node, frame: SpriteFrame | null): Sp {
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

    private setFrame(sp: Sp, frame: SpriteFrame | null) {
        if (!frame) return;
        sp.sprite.spriteFrame = frame;
        sp.ut.setContentSize(frame.rect.width, frame.rect.height);
    }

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

    private label(key: string) { return this.labels[key]; }
    private put(key: string, x: number, y: number) { const l = this.labels[key]; if (l) l.node.setPosition(x, y, 0); }
    private text(key: string, v: string) { const l = this.labels[key]; if (l && l.string !== v) l.string = v; }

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

    private setMode(mode: Mode) {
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

    private playerScale() {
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

    private menuLimit(kind: 'char' | 'map' | 'meta') {
        const total = kind === 'char' ? CHARS.length : (kind === 'map' ? MAPS.length : META_DEFS.length);
        return Math.max(0, total - 3);
    }

    private menuStart(kind: 'char' | 'map' | 'meta') {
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

    private writeSave() {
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

    private updateCloudLabel() {
        const l = this.label('sCloud');
        if (!l) return;
        l.string = '云存档 · ' + this.cloudMessage + (this.cloudStatus === 'ready' ? '  ·  点击立即同步' : '');
        l.color = this.cloudStatus === 'error' ? C(232, 142, 118)
            : (this.cloudStatus === 'ready' ? C(139, 211, 180) : C(171, 219, 255));
    }

    // ------------------------------------------------------------ menu actions
    private charIndex() { return Math.max(0, CHARS.findIndex(c => c.id === this.charId)); }
    private mapIndex() { return Math.max(0, MAPS.findIndex(m => m.id === this.mapId)); }
    private mapDef(id = this.mapId) { return MAPS.find(m => m.id === id) || MAPS[0]; }

    // ------------------------------------------------------------ meta economy
    private hasTrial() { return Date.now() < this.save.trialUntil; }
    private trialRemaining() { return Math.max(0, Math.floor((this.save.trialUntil - Date.now()) / 1000)); }
    private isCharOwned(id: string) { return this.save.ownedChars.indexOf(id) >= 0; }
    private isMapOwned(id: string) { return this.save.ownedMaps.indexOf(id) >= 0; }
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
    private endlessUnlocked() { return this.save.wins > 0; }
    private endlessBoard(id = this.endlessMap) { return this.save.endlessTimes[id] || []; }
    private endlessBest(id = this.endlessMap) { const b = this.endlessBoard(id); return b.length ? b[0].t : 0; }
    private recordEndless(id: string, time: number) {
        if (time <= 0) return;
        const list = (this.save.endlessTimes[id] || []).slice();
        list.push({ t: time, name: this.save.profileName || '幸存者', id: this.save.profileId || 'ZF-0001' });
        list.sort((a, b) => b.t - a.t);
        this.save.endlessTimes[id] = list.slice(0, 10);
        this.writeSave();
    }
    private weaponSlotText() {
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
    private skinDef(id: string) { return ALL_SKINS.find(s => s.id === id) || null; }
    private lookForChar(id = this.charId): CharLook {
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
    private weaponAccentColor(weaponId: string) {
        const skin = this.skinDef(this.save.weaponSkin);
        if (skin && skin.target === 'weapon' && skin.owner === weaponId && this.isSkinOwned(skin.id)) return this.hexColor(skin.tint);
        const w = WEAPONS.find(x => x.id === weaponId);
        return w ? this.hexColor(w.accent) : COL_GOLD;
    }
    private weaponAccentForKind(kind: string) {
        const w = WEAPONS.find(x => x.kind === kind);
        return w ? this.weaponAccentColor(w.id) : COL_GOLD;
    }
    private weaponFx(weaponId: string) {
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
    private weaponFxForKind(kind: string) {
        const w = WEAPONS.find(x => x.kind === kind);
        return w ? this.weaponFx(w.id) : this.weaponFx(WEAPONS[0].id);
    }
    private charFxColor(id = this.charId) {
        const skin = this.skinDef(this.save.charSkin);
        if (skin && skin.target === 'char' && skin.owner === id && this.isSkinOwned(skin.id)) {
            const idx = Math.max(0, CHAR_SKINS.findIndex(s => s.id === skin.id));
            const glows = [C(120, 236, 220), C(255, 198, 118), C(176, 215, 255), C(146, 255, 158), C(255, 146, 196), C(194, 160, 255), C(255, 221, 116), C(122, 232, 255), C(255, 184, 136), C(170, 255, 214), C(255, 151, 151), C(208, 181, 255)];
            return glows[idx % glows.length];
        }
        return this.charColor(id);
    }
    private charPower(id: string) {
        const ch = CHARS.find(c => c.id === id) || CHARS[0];
        const base = ch.power + ch.hp * 0.45 + ch.damage * 90 + ch.speed * 45 + ch.crit * 260 + ch.regen * 55;
        const skin = this.skinDef(this.save.charSkin);
        const bonus = skin && skin.owner === id && this.isSkinOwned(skin.id) ? 30 : 0;
        return Math.round(base + bonus);
    }
    private weaponPower(id: string) {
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
    private armoryItems(): ArmoryItem[] {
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

    private setArmoryDetailLabelsVisible(visible: boolean) {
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

    private previewSkinLook(s: SkinDef): CharLook {
        const owner = CHARS.find(c => c.id === s.owner);
        return { ...(owner ? owner.look : BASE_CHAR_LOOKS.ranger), ...(s.look || {}) };
    }

    private drawArmoryDetail() {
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

    private drawArmory() {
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

    private closeOnline() {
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
    private lbIdFor(mapId: string): string {
        const injected = (globalThis as any).__ZF_LB_IDS;
        const fromInjected = injected && typeof injected[mapId] === 'string' ? injected[mapId] : '';
        return fromInjected || TAPTAP_LEADERBOARD_IDS[mapId] || '';
    }

    private modeLbId(kind: string, mapId: string): string {
        const key = kind + ':' + mapId;
        const injected = (globalThis as any).__ZF_MODE_LB_IDS;
        const fromInjected = injected && typeof injected[key] === 'string' ? injected[key] : '';
        if (kind === 'coop') return fromInjected || TAPTAP_COOP_BOARD_ID;
        return fromInjected || TAPTAP_ONLINE_MODE_IDS[key] || '';
    }

    private submitModeScore(kind: string, mapId: string, score: number, onDone: (msg: string) => void) {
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

    private tapLeaderboardManager(): any {
        if (this.lbManager) return this.lbManager;
        try {
            const tap = (globalThis as any).tap;
            if (tap && typeof tap.getLeaderboardManager === 'function') {
                this.lbManager = tap.getLeaderboardManager();
            }
        } catch (e) { this.lbManager = null; }
        return this.lbManager;
    }

    private renderLocalBoard() {
        const board = this.endlessBoard(this.endlessMap);
        const md = this.mapDef(this.endlessMap);
        this.text('eBoardHead', md.name + ' · 生存榜 TOP5 · 本机');
        for (let i = 0; i < 5; i++) {
            const t = board[i];
            this.text('eBoard' + i, i === 0 && !t ? '暂无记录 · 先跑一局留下成绩' : (t ? '#' + (i + 1) + '   ' + t.name + '   [' + t.id + ']   ' + fmtTime(t.t) : ''));
        }
    }

    private renderOnlineBoard(rows: OnlineScoreRow[]) {
        const md = this.mapDef(this.endlessMap);
        this.text('eBoardHead', md.name + ' · TapTap 生存榜 TOP5');
        for (let i = 0; i < 5; i++) {
            const r = rows[i];
            this.text('eBoard' + i, i === 0 && !r ? 'TapTap 榜上暂无成绩' : (r ? '#' + r.rank + '   ' + r.name + '   ' + fmtTime(r.score) : ''));
        }
    }

    private updateOnlineLabels() {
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

    private loadOnlineBoard(force: boolean) {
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

    private openTapLeaderboard() {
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

    private submitOnlineScore(seconds: number): 'submitting' | 'disabled' | 'offline' | 'error' {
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

    private drawEndless() {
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

    private drawOnline() {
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

    private refreshOnlineBoard() {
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

    private loadCoopBoard(force: boolean) {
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

    private openCoopLeaderboard() {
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

    private onCoopBoardAction() {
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

    private setFriendLabelActive(key: string, active: boolean) {
        const l = this.labels[key];
        if (l) l.node.active = active;
    }

    private friendCodeText(code: string) {
        return code ? code.split('').join(' ') : '_ _ _ _ _ _';
    }

    private drawFriendRoom() {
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

    private drawFriendJoin() {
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

    private onlineTap(x: number, y: number) {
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

    private showOnlineToast(message: string, color: Color = COL_GOLD) {
        this.onlineToast = message;
        this.toastText = message;
        this.toastTimer = 2.2;
        this.showToast(message, color);
    }

    private onlineManagerRef(): any {
        const api: any = (globalThis as any).tap;
        if (!api || typeof api.getOnlineBattleManager !== 'function') return null;
        if (!this.onlineManager) this.onlineManager = api.getOnlineBattleManager();
        return this.onlineManager;
    }

    private onlineErrText(err: any) {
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

    // Native TapTap online battle may need the mini-game login session before connect.
    // The dashboard says mini games do not need TapTap OAuth, but the runtime still
    // needs tap.login() to establish the platform session.
    private waitForTapLogin(timeoutMs = 12000): Promise<boolean> {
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

    private connectOnlineManager(manager: any): Promise<any> {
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

    private leaveOnlineRoom(): Promise<void> {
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

    private isOnlineAuthError(err: any) {
        const text = this.onlineErrText(err);
        return /4105|SESSION_REQUIRED|unauthor|authorization|login|登录|认证/i.test(text);
    }

    private isAlreadyConnectedError(err: any) {
        return /\[14\]|already connected|already_connected|ALREADY_CONNECTED/i.test(this.onlineErrText(err));
    }

    private disconnectOnlineManager(manager: any): Promise<void> {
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

    private ensureOnlineReady(manager: any): Promise<any> {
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


    private bindOnlineEvents(manager: any) {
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

    private startOnlineMatch(kind: 'coop' | 'pvp') {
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

    private onOnlineMatched(res: any, kind: 'coop' | 'pvp') {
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

    private openFriendRoom(kind: 'coop' | 'pvp') {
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

    private friendTap(x: number, y: number) {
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

    private friendJoinTap(x: number, y: number) {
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

    private backToOnlineLobby(leaveRoom = true) {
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

    private copyFriendCode() {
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

    private friendPlayerCfg() {
        return {
            customStatus: 0,
            customProperties: JSON.stringify({
                name: this.tapName || this.save.profileName || '幸存者',
                char: this.charId,
                friend: true,
            }),
        };
    }

    private prepareFriendSession(kind: 'coop' | 'pvp', done: (manager: any) => void) {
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

    private createFriendRoom() {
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

    private onFriendRoomReady(res: any, code: string) {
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

    private submitFriendJoin() {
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

    private onFriendJoined(res: any, code: string) {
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

    private sendOnline(data: any) {
        if (!this.onlineManager || !this.onlineConnected) return;
        let msg = '';
        try { msg = JSON.stringify(data); } catch (e) { return; }
        this.onlineLastPacketBytes = msg.length;
        if (msg.length > ONLINE_PACKET_LIMIT) { this.onlineDroppedPackets++; return; }
        try {
            this.onlineManager.sendCustomMessage({ data: { msg, type: 0 }, fail: () => { } });
        } catch (e) { /* ignore */ }
    }

    private onOnlineMessage(info: any) {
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

    // A 1v1 spawn pair is symmetric around the arena centre: both players are
    // the same distance from the middle, face each other, and can never start
    // inside a solid obstacle. Retry a few times instead of accepting a bad
    // random point on obstacle-dense maps.
    private makePvpSpawnPair(): { hx: number; hy: number; gx: number; gy: number } {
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

    private pvpSpawnClear(x: number, y: number): boolean {
        const r = 30;
        if (x < PLAY.x + r || x > PLAY.x + PLAY.w - r || y < PLAY.y + r || y > PLAY.y + PLAY.h - r) return false;
        for (const o of this.obstacles) {
            if (x > o.x - o.w / 2 - r && x < o.x + o.w / 2 + r
                && y > o.y - o.h / 2 - r && y < o.y + o.h / 2 + r) return false;
        }
        return true;
    }

    private beginOnlineRun(role: 'host' | 'guest') {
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

    private clearEnemiesOnly() {
        for (const e of this.enemies) { e.used = false; e.node.active = false; this.enemyFree.push(e); }
        this.enemies.length = 0;
        this.onlineEnemyNet.clear();
        this.bossActive = null;
        this.bossName = '';
    }

    private applyOnlineSnapshot(data: any) {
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

    private onlineRows(raw: any): any[] {
        if (typeof raw === 'string') return raw ? raw.split(';').map(row => row.split(',')) : [];
        return Array.isArray(raw) ? raw : [];
    }

    private syncOnlineEnemyBullets(raw: any) {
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

    private syncOnlinePickups(raw: any) {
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

    private syncOnlineEnemies(raw: any) {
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

    private refreshRemotePlayer() {
        if (!this.onlineStarted || !this.remotePlayerNode) return;
        this.remotePlayerNode.active = true;
        this.remotePlayerNode.setPosition(this.onlineRemoteX, this.onlineRemoteY, 0);
        const flip = Math.cos(this.onlineRemoteAtk) >= -0.05 ? 1 : -1;
        this.remotePlayerNode.setScale(1.5 * flip, 1.5, 1);
        if (this.remotePlayerOpacity) this.remotePlayerOpacity.opacity = this.onlineRemoteDown ? 75 : 235;
    }

    // ------------------------------------------------------------ online prediction
    // The host is the authoritative simulation. Guests only send input, never HP.
    // Both sides render remote players/enemies through interpolation + dead reckoning
    // so a 5 Hz snapshot stream still looks continuous at 60 FPS.
    private setOnlineRemoteTarget(x: number, y: number, aim: number) {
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

    private onlineRemoteHitPoint() {
        const age = clamp(this.uiTime - this.onlineRemoteLastPacketAt, 0, 0.35);
        return {
            x: clamp(this.onlineRemoteTargetX + this.onlineRemoteVX * age, PLAY.x, PLAY.x + PLAY.w),
            y: clamp(this.onlineRemoteTargetY + this.onlineRemoteVY * age, PLAY.y, PLAY.y + PLAY.h),
        };
    }

    private updateOnlineInterpolation(dt: number) {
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

    // Host-authoritative PvE contact for the guest in 1v1. The guest never
    // subtracts its own HP; it only displays the HP value received in snapshots.
    private updateGuestAuthority(dt: number) {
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

    private finishOnline(victory: boolean, reason = '') {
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

    private checkGuestContact(dt: number) {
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

    private pvpDamageFor(b: Bullet) {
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

    private tryPvpBulletHit(b: Bullet): boolean {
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

    private pvpAttackFeedback(x: number, y: number, dmg: number, kind: string, crit: boolean) {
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

    /**
     * Commit local PvP HP and fire the victim-side feedback exactly once per
     * real HP loss. pvp_hit, hp and snap packets may arrive in any order (or one
     * of the lightweight hit packets may be throttled), so every path funnels
     * through this delta check instead of calling pvpHurtFeedback blindly.
     */
    private applyLocalPvpHp(nextHp: number, fallbackDamage = 0): number {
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

    private pvpHurtFeedback(dmg: number, blocked = false) {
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

    private triggerRemoteDown() {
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

    private localDownEffect() {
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

    private clearRemoteDown() {
        if (!this.onlineRemoteDown) return;
        this.onlineRemoteDown = false;
        this.onlineRemoteDownAt = 0;
        this.onlineRemoteHitFlash = 0;
        this.showToast('对手已重新投入战斗', C(139, 211, 180));
        this.playSfx('heal', 0.75);
    }

    private onlineCsv(rows: any[][]): string {
        return rows.map(r => r.join(',')).join(';');
    }

    // PvP player bullets are visual objects on the peer. They are not used for
    // local hit detection: the shooter's client remains the authority for hits.
    // Nearest-to-recipient rows survive the 2 KB budget first.
    private playerBulletRows(nearX: number, nearY: number, limit = 12): any[][] {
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

    private syncOnlinePlayerBullets(raw: any) {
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

    private buildOnlineSnapshot() {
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

    private updateOnlineComms(dt: number) {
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

    private boostReady(kind: string): boolean {
        if (kind === 'fireBoost') return this.fireBoostTime <= 0 && this.fireBoostCd <= 0;
        if (kind === 'ghostBoost') return this.ghostBoostTime <= 0 && this.ghostBoostCd <= 0;
        return this.infiniteNukeTime <= 0 && this.infiniteNukeCd <= 0;
    }

    private boostStateText(kind: string): string {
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

    private drawBoostMenu() {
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

    private drawAdOverlay() {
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

    private startRun(endless = false, nukeTrial = false, allowNukeCarry = true) {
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

    private segmentObstacle(ax: number, ay: number, bx: number, by: number): { x: number; y: number; nx: number; ny: number } | null {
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

    private nearestEnemy(maxDistance: number): Enemy | null {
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

    private manualAimAssistTarget(raw: number): Enemy | null {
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

    private hitStyle(kind: string, critical: boolean) {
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

    private hitEnemy(e: Enemy, damage: number, critical: boolean, atX: number, atY: number, kind = 'pistol'): boolean {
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

    private impact(x: number, y: number, color: Color, count: number, power: number) {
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

    private spawnEnemy(kind = '', at?: { x: number; y: number }, gen = 0) {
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

    private spawnRing(x: number, y: number, color: Color, radius = 26) {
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

    private handleOnlinePlayerDown() {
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

    private openPauseOverlay(remote: boolean) {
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

    private resumeFromPause(broadcast = true) {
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

    private finishRun(victory: boolean) {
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

    private showBanner(text: string, color: Color) { this.bannerText = text; this.bannerColor = color; this.bannerTimer = 2.4; this.text('hBanner', text); }
    private showToast(text: string, color: Color) { this.toastText = text; this.toastTimer = 1.8; this.text('hToast', text); this.text('mToast', text); }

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

    private buffOn(id: string) { return (this.buffTimers[id] || 0) > 0; }
    private activeBuffText() {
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
    private playSfx(name: string, volume = 0.8) {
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

    private haptic(ms: number) {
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

    private inRect(p: { x: number; y: number }, cx: number, cy: number, w: number, h: number) {
        return Math.abs(p.x - cx) <= w / 2 && Math.abs(p.y - cy) <= h / 2;
    }

    private menuCardX(kind: 'char' | 'map' | 'meta', index: number) {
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

    private updateTapProfileLabels() {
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

    private tapApi(): any {
        try { return (globalThis as any).tap; } catch (e) { return null; }
    }

    private ensureTapLogin(onReady?: () => void): boolean {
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

    private drawSettings() {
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
    private poly(g: Graphics, points: number[][], c: Color) {
        if (!points.length) return;
        g.fillColor = c;
        g.moveTo(points[0][0], points[0][1]);
        for (let i = 1; i < points.length; i++) g.lineTo(points[i][0], points[i][1]);
        g.fill();
    }

    private drawCross(g: Graphics, x: number, y: number, size: number, c: Color) {
        const t = Math.max(1, size / 3);
        this.fill(g, x - t / 2, y - size / 2, t, size, c);
        this.fill(g, x - size / 2, y - t / 2, size, t, c);
    }

    // Upgrade icons are drawn as recognizable silhouettes instead of a single
    // Chinese character. This keeps the choice row readable at a glance.
    private drawUpgradeIcon(g: Graphics, id: string, x: number, y: number, s = 40) {
        const k = s / 40;
        const px = (v: number) => x + v * k;
        const py = (v: number) => y + v * k;
        const w = Math.max(1, 2 * k);
        const gold = C(242, 193, 92, 255);
        const pale = C(246, 239, 214, 255);
        const red = C(211, 83, 69, 255);
        const green = C(112, 201, 126, 255);
        const blue = C(107, 190, 224, 255);
        const steel = C(145, 172, 178, 255);
        switch (id) {
            case 'damage':
                // Armour-piercing cartridge: casing + warhead + belt.
                this.fill(g, px(-6), py(-15), 12 * k, 17 * k, C(182, 145, 92, 255));
                this.fill(g, px(-6), py(-11), 12 * k, 3 * k, gold);
                this.poly(g, [[px(-6), py(1)], [px(6), py(1)], [px(0), py(18)]], pale);
                this.line(g, px(-14), py(-7), px(-8), py(-7), gold, w);
                break;
            case 'fire_rate':
                this.poly(g, [[px(-3), py(18)], [px(8), py(1)], [px(2), py(1)], [px(6), py(-18)], [px(-8), py(-1)], [px(-2), py(-1)]], C(255, 213, 108, 255));
                this.line(g, px(-15), py(16), px(-9), py(16), C(255, 188, 78, 190), w);
                break;
            case 'move':
                this.poly(g, [[px(-11), py(13)], [px(-11), py(-6)], [px(-3), py(-12)], [px(0), py(-2)], [px(11), py(2)], [px(14), py(9)], [px(8), py(14)], [px(-6), py(14)]], C(118, 194, 136, 255));
                this.line(g, px(-20), py(8), px(-14), py(8), C(139, 211, 180, 210), w);
                this.line(g, px(-20), py(0), px(-15), py(0), C(139, 211, 180, 160), w);
                this.line(g, px(-19), py(-8), px(-15), py(-8), C(139, 211, 180, 120), w);
                break;
            case 'max_hp':
                this.circle(g, px(-5), py(5), 8 * k, red);
                this.circle(g, px(5), py(5), 8 * k, red);
                this.poly(g, [[px(-13), py(4)], [px(13), py(4)], [px(0), py(-14)]], red);
                this.drawCross(g, px(0), py(2), 9 * k, pale);
                break;
            case 'magnet':
                this.fill(g, px(-14), py(-16), 6 * k, 24 * k, blue);
                this.fill(g, px(8), py(-16), 6 * k, 24 * k, red);
                this.fill(g, px(-14), py(-19), 28 * k, 6 * k, steel);
                this.fill(g, px(-14), py(8), 6 * k, 3 * k, pale);
                this.fill(g, px(8), py(8), 6 * k, 3 * k, pale);
                break;
            case 'crit':
                this.ring(g, px(0), py(0), 16 * k, gold, w);
                this.ring(g, px(0), py(0), 8 * k, C(255, 214, 145, 190), w);
                this.line(g, px(0), py(10), px(0), py(19), gold, w);
                this.line(g, px(0), py(-10), px(0), py(-19), gold, w);
                this.line(g, px(10), py(0), px(19), py(0), gold, w);
                this.line(g, px(-10), py(0), px(-19), py(0), gold, w);
                this.circle(g, px(0), py(0), 4.5 * k, red);
                break;
            case 'range':
                this.fill(g, px(-16), py(-4), 25 * k, 8 * k, C(126, 155, 164, 255));
                this.fill(g, px(-16), py(2), 25 * k, 2 * k, gold);
                this.fill(g, px(9), py(-7), 7 * k, 14 * k, gold);
                this.line(g, px(13), py(0), px(22), py(0), pale, w);
                this.poly(g, [[px(22), py(0)], [px(17), py(5)], [px(17), py(-5)]], pale);
                break;
            case 'bullet_speed':
                this.fill(g, px(-13), py(-5), 17 * k, 10 * k, C(190, 151, 96, 255));
                this.fill(g, px(-13), py(-5), 3 * k, 10 * k, gold);
                this.poly(g, [[px(4), py(-6)], [px(15), py(0)], [px(4), py(6)]], pale);
                this.line(g, px(-20), py(7), px(-16), py(7), C(255, 206, 122, 220), w);
                this.line(g, px(-20), py(0), px(-16), py(0), C(255, 206, 122, 180), w);
                this.line(g, px(-20), py(-7), px(-16), py(-7), C(255, 206, 122, 140), w);
                break;
            case 'heal':
                this.fill(g, px(-15), py(-10), 30 * k, 20 * k, C(224, 231, 211, 255));
                this.fill(g, px(-15), py(-10), 30 * k, 4 * k, green);
                this.fill(g, px(-7), py(10), 14 * k, 4 * k, C(95, 128, 104, 255));
                this.drawCross(g, px(0), py(-1), 12 * k, red);
                break;
            case 'lifesteal':
                this.poly(g, [[px(-13), py(14)], [px(-3), py(14)], [px(-8), py(3)]], pale);
                this.poly(g, [[px(3), py(14)], [px(13), py(14)], [px(8), py(3)]], pale);
                this.circle(g, px(0), py(-3), 8 * k, red);
                this.poly(g, [[px(-8), py(-3)], [px(8), py(-3)], [px(0), py(15)]], red);
                break;
            case 'pierce':
                this.poly(g, [[px(0), py(17)], [px(14), py(10)], [px(14), py(-5)], [px(0), py(-16)], [px(-14), py(-5)], [px(-14), py(10)]], C(87, 111, 121, 255));
                this.line(g, px(-18), py(-13), px(18), py(13), gold, w);
                this.poly(g, [[px(18), py(13)], [px(10), py(10)], [px(13), py(4)]], gold);
                this.circle(g, px(0), py(0), 3.5 * k, pale);
                break;
            case 'armor':
                this.poly(g, [[px(0), py(18)], [px(15), py(10)], [px(15), py(-6)], [px(0), py(-18)], [px(-15), py(-6)], [px(-15), py(10)]], steel);
                this.line(g, px(0), py(15), px(0), py(-15), C(67, 88, 94, 255), w);
                this.line(g, px(-11), py(5), px(11), py(5), C(67, 88, 94, 190), w);
                this.circle(g, px(-8), py(11), 1.6 * k, pale);
                this.circle(g, px(8), py(11), 1.6 * k, pale);
                break;
            case 'dash':
                this.poly(g, [[px(-10), py(13)], [px(-10), py(-2)], [px(-2), py(-11)], [px(2), py(-2)], [px(12), py(3)], [px(14), py(10)], [px(7), py(14)]], blue);
                this.line(g, px(-20), py(10), px(-14), py(6), C(139, 211, 255, 210), w);
                this.line(g, px(-21), py(2), px(-15), py(-2), C(139, 211, 255, 170), w);
                this.line(g, px(-18), py(-7), px(-13), py(-10), C(139, 211, 255, 130), w);
                break;
            default:
                this.drawCross(g, px(0), py(0), 16 * k, gold);
                break;
        }
    }

    private drawCharacterModel(g: Graphics, look: CharLook) {
        g.clear();
        const p = this.hexColor(look.primary);
        const sec = this.hexColor(look.secondary);
        const trim = this.hexColor(look.trim);
        const skin = this.hexColor(look.skin);
        const visor = this.hexColor(look.visor);
        const dark = C(19, 22, 23, 255);
        const edge = C(9, 11, 12, 255);
        const bw = look.build === 'heavy' ? 24 : (look.build === 'lean' ? 16 : (look.build === 'ghost' ? 17 : (look.build === 'tech' ? 20 : 18)));
        const chestY = -2;

        // Void halo: a skin-only silhouette behind the hood.
        if (look.head === 'voidHood') {
            this.ring(g, 0, 18, 16, C(94, 69, 160, 95), 2);
            this.ring(g, 0, 18, 20, C(183, 143, 255, 65), 1);
            this.poly(g, [[-22, 20], [-17, 24], [-18, 15]], C(143, 108, 230, 120));
            this.poly(g, [[22, 20], [17, 24], [18, 15]], C(143, 108, 230, 120));
        }

        // Cape / scarf silhouette.
        if (look.cape !== 'none') {
            if (look.cape === 'scarf') {
                this.poly(g, [[-bw / 2 - 2, 7], [bw / 2 + 2, 7], [bw / 2 + 4, 3], [0, -2], [-bw / 2 - 4, 3]], sec);
                this.fill(g, -bw / 2 - 3, 5, bw + 6, 2, trim);
            } else if (look.cape === 'short') {
                this.poly(g, [[-bw / 2 - 2, 7], [bw / 2 + 2, 7], [bw / 2 + 4, -9], [0, -5], [-bw / 2 - 4, -9]], sec);
                this.line(g, -bw / 2 - 2, 5, -bw / 2 - 3, -8, C(23, 29, 28, 180), 1);
            } else if (look.cape === 'tattered' || look.cape === 'bloodRag') {
                const c = look.cape === 'bloodRag' ? C(104, 40, 43, 255) : sec;
                this.poly(g, [[-bw / 2 - 2, 7], [bw / 2 + 2, 7], [bw / 2 + 6, -7], [bw / 2 - 1, -5], [bw / 2 - 3, -15], [3, -8], [-2, -18], [-8, -8], [-bw / 2 - 2, -14], [-bw / 2 - 5, -5]], c);
                this.poly(g, [[-bw / 2 - 2, 7], [bw / 2 + 2, 7], [bw / 2 + 2, 1], [0, -3], [-bw / 2 - 2, 1]], trim);
            } else if (look.cape === 'parka') {
                this.round(g, -bw / 2 - 5, -15, bw + 10, 26, 8, sec);
                this.strokeRound(g, -bw / 2 - 5, -15, bw + 10, 26, 8, edge, 1);
                this.fill(g, -bw / 2 - 4, 4, bw + 8, 4, trim);
            } else if (look.cape === 'poncho') {
                this.poly(g, [[-bw / 2 - 5, 7], [bw / 2 + 5, 7], [bw / 2 + 2, -10], [0, -16], [-bw / 2 - 2, -10]], sec);
                this.line(g, -bw / 2 - 1, -2, 0, -13, trim, 1);
                this.line(g, bw / 2 + 1, -2, 0, -13, trim, 1);
            } else if (look.cape === 'leaf') {
                this.poly(g, [[-bw / 2 - 3, 5], [bw / 2 + 3, 5], [bw / 2 + 6, -6], [bw / 2 + 1, -13], [0, -8], [-bw / 2 - 6, -12], [-bw / 2 - 4, -3]], C(42, 70, 46, 255));
                this.poly(g, [[-6, 3], [1, 3], [0, -12]], C(74, 105, 62, 255));
                this.poly(g, [[bw / 2 - 1, 3], [bw / 2 + 6, 1], [bw / 2 + 1, -10]], C(89, 120, 70, 255));
            } else if (look.cape === 'tendrils') {
                for (let i = -2; i <= 2; i++) {
                    this.line(g, i * 6, 3, i * 9 + Math.sin(i) * 3, -17 - Math.abs(i) * 2, C(61, 46, 96, 230), 2);
                    this.circle(g, i * 9, -19 - Math.abs(i) * 2, 2, C(152, 113, 255, 180));
                }
            }
        }

        // Legs and boots.
        this.round(g, -bw * 0.31, -22, bw * 0.27, 13, 3, dark);
        this.round(g, bw * 0.04, -22, bw * 0.27, 13, 3, dark);
        this.round(g, -bw * 0.36, -23, bw * 0.34, 4, 1, edge);
        this.round(g, bw * 0.02, -23, bw * 0.34, 4, 1, edge);
        this.fill(g, -bw * 0.29, -12, bw * 0.21, 3, sec);
        this.fill(g, bw * 0.08, -12, bw * 0.21, 3, sec);

        // Coat / lower-body silhouette. This is what makes each skin read differently at a glance.
        if (look.coat === 'jacket') {
            this.poly(g, [[-bw / 2 - 1, -9], [-bw / 2 - 3, -22], [-bw / 2 + 2, -19], [-2, -11]], p);
            this.poly(g, [[bw / 2 + 1, -9], [bw / 2 + 3, -22], [bw / 2 - 2, -19], [2, -11]], p);
            this.line(g, -bw / 2 - 2, -18, -bw / 2, -22, trim, 1);
        } else if (look.coat === 'trench') {
            this.poly(g, [[-bw / 2 - 1, -8], [-bw / 2 - 7, -31], [-bw / 2 + 1, -28], [-2, -12]], p);
            this.poly(g, [[bw / 2 + 1, -8], [bw / 2 + 7, -31], [bw / 2 - 1, -28], [2, -12]], p);
            this.line(g, -bw / 2 - 5, -28, -bw / 2 - 1, -15, trim, 1.5);
            this.line(g, bw / 2 + 5, -28, bw / 2 + 1, -15, trim, 1.5);
            this.fill(g, -bw / 2 - 6, -16, bw + 12, 3, dark);
        } else if (look.coat === 'hazmat') {
            this.round(g, -bw / 2 - 4, -29, bw + 8, 21, 8, p);
            this.strokeRound(g, -bw / 2 - 4, -29, bw + 8, 21, 8, edge, 1.2);
            this.fill(g, -1, -27, 2, 18, trim);
            this.circle(g, 0, -13, 2.5, trim);
        } else if (look.coat === 'parka') {
            this.round(g, -bw / 2 - 7, -33, bw + 14, 26, 10, p);
            this.strokeRound(g, -bw / 2 - 7, -33, bw + 14, 26, 10, edge, 1.2);
            this.fill(g, -bw / 2 - 7, -33, bw + 14, 4, trim);
            this.fill(g, -bw / 2 - 7, -20, 3, 10, sec);
            this.fill(g, bw / 2 + 4, -20, 3, 10, sec);
        } else if (look.coat === 'armor') {
            this.poly(g, [[-bw / 2 - 2, -8], [-bw / 2 - 5, -23], [-bw / 2 + 4, -21], [-1, -10]], sec);
            this.poly(g, [[bw / 2 + 2, -8], [bw / 2 + 5, -23], [bw / 2 - 4, -21], [1, -10]], sec);
            this.fill(g, -bw * 0.44, -24, bw * 0.32, 9, sec);
            this.fill(g, bw * 0.12, -24, bw * 0.32, 9, sec);
            this.strokeRound(g, -bw * 0.44, -24, bw * 0.32, 9, 2, trim, 1);
            this.strokeRound(g, bw * 0.12, -24, bw * 0.32, 9, 2, trim, 1);
            this.fill(g, -bw / 2 - 5, -11, bw + 10, 3, dark);
        } else if (look.coat === 'robe') {
            this.poly(g, [[-bw / 2 - 2, -8], [-bw / 2 - 9, -33], [-bw / 2 + 1, -28], [0, -32], [bw / 2 - 1, -28], [bw / 2 + 9, -33], [bw / 2 + 2, -8]], sec);
            this.line(g, -bw / 2 - 4, -26, -bw / 2 + 1, -12, trim, 1);
            this.line(g, bw / 2 + 4, -26, bw / 2 - 1, -12, trim, 1);
            this.fill(g, -bw / 2 - 6, -16, bw + 12, 3, dark);
        } else if (look.coat === 'wrap') {
            this.poly(g, [[-bw / 2 - 2, -8], [-bw / 2 - 4, -27], [0, -24], [bw / 2 + 4, -27], [bw / 2 + 2, -8]], sec);
            this.line(g, -bw / 2 - 3, -15, bw / 2 + 3, -18, trim, 1.5);
            this.line(g, -bw / 2 - 2, -22, bw / 2 + 2, -25, trim, 1);
        } else if (look.coat === 'spectral') {
            this.poly(g, [[-bw / 2 - 4, -8], [-bw / 2 - 13, -20], [-bw / 2 - 7, -24], [-bw / 2 - 11, -34], [-3, -28], [0, -35], [3, -28], [bw / 2 + 11, -34], [bw / 2 + 7, -24], [bw / 2 + 13, -20], [bw / 2 + 4, -8]], C(59, 45, 103, 245));
            this.poly(g, [[-bw / 2 - 1, -8], [0, -30], [bw / 2 + 1, -8]], C(85, 67, 140, 235));
            this.line(g, -9, -12, -14, -31, C(183, 143, 255, 170), 1.2);
            this.line(g, 9, -12, 14, -31, C(183, 143, 255, 170), 1.2);
            this.circle(g, -17, -24, 1.8, C(196, 162, 255, 200));
            this.circle(g, 17, -27, 1.5, C(196, 162, 255, 190));
        }

        // Backpack silhouettes.
        if (look.pack !== 'none') {
            if (look.pack === 'radio') {
                this.round(g, 8, -6, 8, 10, 2, dark);
                this.strokeRound(g, 8, -6, 8, 10, 2, trim, 1);
                this.line(g, 14, 4, 17, 18, trim, 1);
                this.circle(g, 17, 19, 2, visor);
            } else if (look.pack === 'medkit') {
                this.round(g, 8, -9, 10, 13, 2, C(218, 222, 207, 255));
                this.drawCross(g, 13, -3, 7, C(174, 64, 56, 255));
                this.line(g, 13, 4, 15, 13, trim, 1);
            } else if (look.pack === 'tanks' || look.pack === 'chem') {
                const c = look.pack === 'chem' ? C(104, 137, 64, 255) : C(126, 184, 194, 255);
                this.round(g, 7, -10, 6, 15, 3, c);
                this.round(g, 14, -9, 6, 14, 3, c);
                this.fill(g, 8, 2, 4, 2, trim);
                this.fill(g, 15, 2, 4, 2, trim);
                if (look.pack === 'chem') this.circle(g, 17, 8, 1.5, C(196, 255, 112, 220));
            } else if (look.pack === 'antenna') {
                this.round(g, 8, -7, 5, 8, 2, dark);
                this.line(g, 11, 2, 14, 21, trim, 1.5);
                this.circle(g, 14, 22, 2, visor);
            } else if (look.pack === 'canteen') {
                this.round(g, 8, -7, 6, 8, 2, dark);
                this.circle(g, 13, -1, 4, sec);
                this.strokeRound(g, 8, -7, 6, 8, 2, trim, 1);
            } else if (look.pack === 'shield' || look.pack === 'brokenShield') {
                const pts = look.pack === 'brokenShield'
                    ? [[-bw / 2 - 4, 6], [-bw / 2 - 11, 4], [-bw / 2 - 15, -4], [-bw / 2 - 8, -13], [-bw / 2 - 2, -10], [-bw / 2 - 1, 2]]
                    : [[-bw / 2 - 5, 6], [-bw / 2 - 10, 4], [-bw / 2 - 12, -4], [-bw / 2 - 7, -14], [-bw / 2 - 2, -9]];
                this.poly(g, pts, sec);
                this.line(g, -bw / 2 - 9, 2, -bw / 2 - 6, -10, trim, 1);
                if (look.pack === 'brokenShield') this.line(g, -bw / 2 - 11, 4, -bw / 2 - 5, -5, edge, 2);
            } else if (look.pack === 'boiler') {
                this.round(g, 8, -10, 10, 16, 4, sec);
                this.strokeRound(g, 8, -10, 10, 16, 4, edge, 1);
                this.circle(g, 13, 1, 2.5, trim);
                this.line(g, 15, 6, 17, 12, trim, 1);
                this.circle(g, 17, 13, 2, visor);
            } else if (look.pack === 'exo') {
                this.line(g, -bw / 2, 7, -bw / 2 - 7, -12, trim, 2);
                this.line(g, bw / 2, 7, bw / 2 + 7, -12, trim, 2);
                this.fill(g, -bw / 2 - 9, -13, 4, 12, sec);
                this.fill(g, bw / 2 + 5, -13, 4, 12, sec);
            } else if (look.pack === 'core') {
                this.circle(g, 12, 2, 6, C(41, 24, 72, 255));
                this.circle(g, 12, 2, 3.5, visor);
                this.line(g, 8, -2, 3, -9, C(161, 126, 255, 220), 1);
                this.line(g, 15, 4, 18, 11, C(161, 126, 255, 220), 1);
            } else if (look.pack === 'blade') {
                this.line(g, 10, -10, 19, 14, trim, 2);
                this.line(g, 8, -7, 14, 16, edge, 3);
                this.circle(g, 19, 15, 2, visor);
            }
        }

        // Torso, vest and belt.
        this.round(g, -bw / 2, -11, bw, 21, 4, p);
        this.strokeRound(g, -bw / 2, -11, bw, 21, 4, edge, 1.5);
        this.round(g, -bw / 2 + 2, -8, bw - 4, 13, 3, sec);
        this.fill(g, -bw / 2 + 3, -5, bw - 6, 2, trim);
        this.fill(g, -bw / 2 + 3, -11, bw - 6, 3, dark);
        this.fill(g, -3, -10, 6, 3, trim);
        this.fill(g, -1, -10, 2, 2, dark);

        // Coat upper details: lapels, sealed collar and armor chest.
        if (look.coat === 'trench') {
            this.poly(g, [[-bw / 2 + 2, 6], [-2, -9], [-5, 7]], trim);
            this.poly(g, [[bw / 2 - 2, 6], [2, -9], [5, 7]], trim);
        } else if (look.coat === 'hazmat') {
            this.round(g, -bw / 2 + 1, 2, bw - 2, 6, 3, trim);
            this.fill(g, -1, -7, 2, 9, trim);
        } else if (look.coat === 'parka') {
            this.round(g, -bw / 2 - 2, 4, bw + 4, 8, 4, trim);
            this.fill(g, -bw / 2 + 1, 3, bw - 2, 3, sec);
        } else if (look.coat === 'armor') {
            this.round(g, -bw / 2 + 3, 1, bw - 6, 11, 3, sec);
            this.strokeRound(g, -bw / 2 + 3, 1, bw - 6, 11, 3, trim, 1);
        }

        // Arms.
        this.round(g, -bw / 2 - 4, -8, 5, 13, 2, p);
        this.strokeRound(g, -bw / 2 - 4, -8, 5, 13, 2, edge, 1);
        this.fill(g, -bw / 2 - 4, -10, 5, 3, dark);
        if (look.arm === 'shield') {
            this.poly(g, [[bw / 2 + 1, 6], [bw / 2 + 10, 4], [bw / 2 + 13, -6], [bw / 2 + 8, -15], [bw / 2 + 2, -8]], sec);
            this.line(g, bw / 2 + 8, 3, bw / 2 + 7, -12, trim, 1.5);
        } else {
            this.round(g, bw / 2 - 1, -8, 5, 13, 2, look.arm === 'normal' ? skin : p);
            this.strokeRound(g, bw / 2 - 1, -8, 5, 13, 2, edge, 1);
            this.fill(g, bw / 2 - 1, -10, 5, 3, look.arm === 'normal' ? C(62, 48, 40, 255) : dark);
            if (look.arm === 'tool') {
                this.line(g, bw / 2 + 3, -3, bw / 2 + 9, -7, trim, 2);
                this.circle(g, bw / 2 + 10, -8, 2.5, visor);
            } else if (look.arm === 'blade') {
                this.line(g, bw / 2 + 2, -7, bw / 2 + 9, 8, trim, 2);
                this.line(g, bw / 2 + 4, -8, bw / 2 + 12, 7, visor, 1);
            }
        }

        // Shoulders.
        if (look.shoulder === 'plate') {
            this.round(g, -bw / 2 - 5, 2, 8, 7, 2, sec);
            this.round(g, bw / 2 - 3, 2, 8, 7, 2, sec);
            this.strokeRound(g, -bw / 2 - 5, 2, 8, 7, 2, trim, 1);
            this.strokeRound(g, bw / 2 - 3, 2, 8, 7, 2, trim, 1);
        } else if (look.shoulder === 'spikes') {
            this.poly(g, [[-bw / 2 - 5, 3], [-bw / 2 - 10, 9], [-bw / 2 - 7, 1], [-bw / 2 - 2, 3]], sec);
            this.poly(g, [[bw / 2 + 5, 3], [bw / 2 + 10, 9], [bw / 2 + 7, 1], [bw / 2 + 2, 3]], sec);
            this.round(g, -bw / 2 - 5, 2, 7, 5, 2, sec);
            this.round(g, bw / 2 - 2, 2, 7, 5, 2, sec);
        } else if (look.shoulder === 'fur') {
            for (let i = 0; i < 6; i++) {
                const xx = i < 3 ? -bw / 2 - 5 + i * 3 : bw / 2 - 2 + (i - 3) * 3;
                this.circle(g, xx, 5 + (i % 2) * 2, 4, trim);
            }
        } else if (look.shoulder === 'moss') {
            this.round(g, -bw / 2 - 5, 2, 8, 7, 2, sec);
            this.round(g, bw / 2 - 3, 2, 8, 7, 2, sec);
            this.circle(g, -bw / 2 - 7, 7, 3, C(78, 105, 58, 255));
            this.circle(g, -bw / 2 - 1, 5, 2, C(110, 132, 74, 255));
            this.circle(g, bw / 2 + 4, 7, 3, C(78, 105, 58, 255));
        } else if (look.shoulder === 'broken') {
            this.round(g, -bw / 2 - 5, 2, 8, 7, 2, sec);
            this.poly(g, [[bw / 2 - 3, 3], [bw / 2 + 7, 8], [bw / 2 + 5, 1]], sec);
            this.line(g, bw / 2 + 1, 2, bw / 2 + 3, -2, edge, 2);
        }

        // Head and headgear.
        this.circle(g, 0, 13, look.build === 'heavy' ? 8 : (look.build === 'lean' ? 6.8 : 7.4), skin);
        this.drawCharacterHeadgear(g, look, p, sec, trim, skin, visor, edge, dark);

        // Chest insignia.
        if (look.head === 'medicHood' || look.head === 'hazmatHood' || look.head === 'furHood') {
            this.drawCross(g, 0, chestY, 7, C(207, 73, 65, 255));
        } else if (look.head === 'engineerHelm' || look.head === 'weldingMask' || look.head === 'hardHat') {
            this.circle(g, 0, chestY, 3, trim);
            this.circle(g, 0, chestY, 1.4, dark);
        } else if (look.build === 'ghost') {
            this.circle(g, 0, chestY, 2.2, visor);
            this.line(g, -4, chestY - 3, 0, chestY, visor, 1);
            this.line(g, 4, chestY - 3, 0, chestY, visor, 1);
        } else if (look.shoulder === 'spikes') {
            this.fill(g, -5, chestY - 1, 10, 1.5, trim);
            this.fill(g, -3, chestY + 2, 6, 1, trim);
        } else {
            this.poly(g, [[-4, chestY + 2], [0, chestY - 1], [4, chestY + 2]], trim);
        }
    }

    private drawCharacterHeadgear(g: Graphics, look: CharLook, p: Color, sec: Color, trim: Color, skin: Color, visor: Color, edge: Color, dark: Color) {
        const heavy = look.build === 'heavy';
        const r = heavy ? 8 : (look.build === 'lean' ? 6.8 : 7.4);
        if (look.head === 'helmet' || look.head === 'emberHelm') {
            this.circle(g, 0, 14, r + 1.2, p);
            this.fill(g, -r - 2, 12, r * 2 + 4, 4, edge);
            this.round(g, -r + 1, 12, r * 2 - 2, 3.5, 1, visor);
            this.fill(g, -r + 1, 17, r * 2 - 2, 1.5, trim);
            this.fill(g, -2, 15.5, 4, 1, dark);
            if (look.head === 'emberHelm') {
                this.poly(g, [[-r + 1, 16], [-r + 5, 19], [-r + 4, 23], [-r + 1, 20]], dark);
                this.circle(g, r - 2, 20, 2, C(255, 132, 58, 220));
                this.circle(g, r - 4, 17, 1.2, C(255, 209, 116, 230));
            }
        } else if (look.head === 'medicHood' || look.head === 'scoutHood' || look.head === 'urbanHood') {
            this.circle(g, 0, 14, r + 2.4, p);
            this.circle(g, 0, 13.2, r - 1.6, skin);
            if (look.head === 'medicHood') {
                this.fill(g, -r, 11, r * 2, 4, C(217, 221, 209, 255));
                this.drawCross(g, 0, 19, 5, C(183, 67, 57, 255));
                this.fill(g, -4, 10, 8, 2, sec);
            } else if (look.head === 'scoutHood') {
                this.circle(g, -3, 14, 2.6, dark);
                this.circle(g, 3, 14, 2.6, dark);
                this.circle(g, -3, 14, 1.6, visor);
                this.circle(g, 3, 14, 1.6, visor);
                this.line(g, r + 2, 17, r + 7, 25, trim, 1.5);
                this.circle(g, r + 7, 26, 1.6, visor);
            } else {
                this.fill(g, -r + 1, 10, r * 2 - 2, 4, sec);
                this.circle(g, -3, 9, 2, trim);
                this.circle(g, 3, 9, 2, trim);
                this.line(g, -r + 2, 11, -r + 2, 19, trim, 1);
            }
        } else if (look.head === 'heavyHelm' || look.head === 'hornHelm' || look.head === 'mossHelm') {
            this.round(g, -r - 2, 9, r * 2 + 4, 13, 5, p);
            this.strokeRound(g, -r - 2, 9, r * 2 + 4, 13, 5, edge, 1.5);
            this.fill(g, -r, 13, r * 2, 3.5, visor);
            this.fill(g, -r + 2, 17, r * 2 - 4, 2, trim);
            this.circle(g, -r + 3, 20, 2, dark);
            this.circle(g, r - 3, 20, 2, dark);
            if (look.head === 'hornHelm') {
                this.poly(g, [[-r - 1, 17], [-r - 7, 24], [-r - 4, 19]], trim);
                this.poly(g, [[r + 1, 17], [r + 7, 24], [r + 4, 19]], trim);
            }
            if (look.head === 'mossHelm') {
                this.circle(g, -r + 1, 21, 2.5, C(79, 105, 57, 255));
                this.circle(g, 1, 22, 2, C(108, 128, 70, 255));
                this.circle(g, r - 4, 20, 2, C(68, 91, 53, 255));
            }
        } else if (look.head === 'engineerHelm' || look.head === 'hardHat') {
            this.circle(g, 0, 16.5, r + 1.5, look.head === 'hardHat' ? C(232, 193, 83, 255) : p);
            this.fill(g, -r - 3, 12, r * 2 + 6, 2.5, edge);
            this.fill(g, -r, 13, r * 2, 3, visor);
            this.circle(g, 0, 18, 1.8, trim);
            this.line(g, r + 1, 15, r + 4, 8, trim, 1);
        } else if (look.head === 'ghostHood' || look.head === 'voidHood') {
            this.circle(g, 0, 14, r + 2.8, dark);
            this.poly(g, [[-r - 2, 17], [r + 2, 17], [r + 1, 5], [0, 1], [-r - 1, 5]], p);
            this.circle(g, 0, 13, r - 1, C(21, 18, 28, 255));
            this.fill(g, -4.5, 13, 3, 1.6, visor);
            this.fill(g, 1.5, 13, 3, 1.6, visor);
            this.line(g, -r - 4, 18, -r - 1, 26, C(116, 94, 196, 190), 1.5);
            this.line(g, r + 4, 18, r + 1, 26, C(116, 94, 196, 190), 1.5);
            if (look.head === 'voidHood') {
                this.circle(g, 0, 13, 2, visor);
                this.circle(g, -r - 5, 22, 1.8, C(156, 119, 255, 210));
                this.circle(g, r + 5, 22, 1.8, C(156, 119, 255, 210));
            }
        } else if (look.head === 'hazmatHood') {
            this.circle(g, 0, 14, r + 2.5, p);
            this.round(g, -5.5, 8, 11, 8, 3, sec);
            this.circle(g, -5, 10, 2.4, trim);
            this.circle(g, 5, 10, 2.4, trim);
            this.fill(g, -4, 13, 8, 2.2, visor);
            this.drawCross(g, 0, 19, 4.5, C(211, 255, 148, 255));
        } else if (look.head === 'furHood') {
            this.circle(g, 0, 14, r + 4, C(194, 214, 211, 255));
            for (let i = 0; i < 8; i++) {
                const a = i * Math.PI / 4;
                this.circle(g, Math.cos(a) * (r + 3), 14 + Math.sin(a) * (r + 3), 2.3, trim);
            }
            this.circle(g, 0, 13, r - 1.2, skin);
            this.fill(g, -r + 1, 12, r * 2 - 2, 3, visor);
            this.circle(g, 0, 19, 1.7, C(255, 222, 125, 255));
        } else if (look.head === 'nvGoggles') {
            this.circle(g, 0, 14, r + 2.3, dark);
            this.round(g, -r, 12, r * 2, 4, 1, C(42, 51, 55, 255));
            this.fill(g, -r + 1, 12.5, 3, 3, visor);
            this.fill(g, -1.5, 12.5, 3, 3, visor);
            this.fill(g, r - 4, 12.5, 3, 3, visor);
            this.line(g, r + 1, 17, r + 6, 25, trim, 1.2);
        } else if (look.head === 'headwrap') {
            this.circle(g, 0, 14, r + 1.5, p);
            this.fill(g, -r - 1, 12, r * 2 + 2, 3, sec);
            this.fill(g, -r - 1, 16, r * 2 + 2, 2, trim);
            this.fill(g, -r + 1, 11, r * 2 - 2, 2.5, visor);
            this.line(g, -r + 1, 10, -r - 2, 7, trim, 1);
        } else if (look.head === 'weldingMask') {
            this.circle(g, 0, 14, r + 1.2, dark);
            this.round(g, -r, 9, r * 2, 10, 3, p);
            this.round(g, -r + 2, 13, r * 2 - 4, 3, 1, visor);
            this.strokeRound(g, -r, 9, r * 2, 10, 3, trim, 1);
            this.line(g, r, 11, r + 5, 6, dark, 2);
        } else if (look.head === 'bloodMask') {
            this.circle(g, 0, 14, r + 1.5, p);
            this.round(g, -r + 1, 10, r * 2 - 2, 7, 2, sec);
            this.fill(g, -r + 2, 13, r * 2 - 4, 2, visor);
            this.fill(g, -r + 1, 9, r * 2 - 2, 2, C(39, 20, 24, 255));
            this.line(g, -r - 3, 18, -r - 1, 26, C(169, 60, 58, 210), 2);
            this.line(g, r + 3, 18, r + 1, 26, C(169, 60, 58, 210), 2);
        }
    }

    private screenFill(g: Graphics, c: Color) {
        const frame = view.getFrameSize();
        const aspect = frame.height > 0 ? frame.width / frame.height : W / H;
        const camH = this.camera ? this.camera.orthoHeight * 2 : H;
        const vh = Math.max(H, camH);
        const vw = Math.max(W, vh * aspect);
        this.fill(g, -vw / 2, -vh / 2, vw, vh, c);
    }
    private fill(g: Graphics, x: number, y: number, w: number, h: number, c: Color) { g.fillColor = c; g.rect(x, y, w, h); g.fill(); }
    private round(g: Graphics, x: number, y: number, w: number, h: number, r: number, c: Color) { g.fillColor = c; g.roundRect(x, y, w, h, r); g.fill(); }
    private strokeRound(g: Graphics, x: number, y: number, w: number, h: number, r: number, c: Color, width = 1) { g.strokeColor = c; g.lineWidth = width; g.roundRect(x, y, w, h, r); g.stroke(); }
    private circle(g: Graphics, x: number, y: number, r: number, c: Color) { g.fillColor = c; g.circle(x, y, r); g.fill(); }
    private ring(g: Graphics, x: number, y: number, r: number, c: Color, width = 2) { g.strokeColor = c; g.lineWidth = width; g.arc(x, y, r, 0, Math.PI * 2, false); g.stroke(); }
    private line(g: Graphics, ax: number, ay: number, bx: number, by: number, c: Color, width = 2) { g.strokeColor = c; g.lineWidth = width; g.moveTo(ax, ay); g.lineTo(bx, by); g.stroke(); }

    private backdropDrawn = false;

    private drawBackdrop() {
        const vs = view.getVisibleSize();
        const vw = Math.max(W, vs.width), vh = Math.max(H, vs.height);
        this.bgGfx.clear();
        this.fill(this.bgGfx, -vw / 2, -vh / 2, vw, vh, COL_BG);
        // hazy horizon
        this.circle(this.bgGfx, -vw * 0.28, vh * 0.18, 260, C(120, 55, 38, 20));
        this.circle(this.bgGfx, vw * 0.22, -vh * 0.15, 300, C(50, 82, 92, 16));
        this.backdropDrawn = true;
    }

    private hexColor(s: string): Color {
        const n = parseInt(s.replace('#', ''), 16);
        return C((n >> 16) & 255, (n >> 8) & 255, n & 255);
    }

    private drawLoading() {
        if (!this.backdropDrawn) this.drawBackdrop();
        this.uiGfx.clear();
        const t = this.uiTime;
        const dots = '·'.repeat(1 + Math.floor(t * 3) % 3);
        this.text('loading', '正在载入战区资源 ' + dots);
        this.put('loading', 0, -20);
        this.fill(this.uiGfx, -270, 470, 540, 3, C(204, 82, 67, 200));
        this.put('loading', 0, -20);
    }

    // ------------------------------------------------------------ menu
    private drawCard(cx: number, cy: number, w: number, h: number, selected: boolean, accent: Color, icon: string) {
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

    private drawMenu() {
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

    private scrollTrack(y: number, pos: number, limit: number, trackW: number) {
        if (limit <= 0) return;
        const x0 = -trackW / 2;
        this.fill(this.uiGfx, x0, y - 1, trackW, 2, C(120, 137, 136, 55));
        const thumbW = Math.max(28, trackW * 0.3);
        const t = clamp(pos / limit, 0, 1);
        this.fill(this.uiGfx, x0 + (trackW - thumbW) * t, y - 2, thumbW, 4, C(242, 193, 92, 170));
    }

    private drawPageDots(cy: number, page: number, pages: number) {
        if (pages <= 1) return;
        const gap = 14;
        const start = -((pages - 1) * gap) / 2;
        for (let i = 0; i < pages; i++) {
            this.circle(this.uiGfx, start + i * gap, cy, 3.2, i === page ? COL_GOLD : C(120, 137, 136, 130));
        }
    }

    private drawMenuAmbient() {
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

    // ------------------------------------------------------------ hud
    private drawHud() {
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

    // ------------------------------------------------------------ world
    private drawWorldFx() {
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

    private drawDecals() {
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

    private drawShadows() {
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

    private syncEnemies() {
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

    private drawPickups() {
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

    private gunLenFor(w: WeaponDef) {
        const m: Record<string, number> = { pistol: 30, rifle: 55, shotgun: 54, sniper: 66, rocket: 62, smg: 40, rail: 68, grenade: 46, nuke: 72 };
        return m[w.kind] || 42;
    }

    private weaponBodyColor(kind: string) {
        switch (kind) {
            case 'rifle': return C(72, 81, 70);
            case 'shotgun': return C(86, 64, 47);
            case 'sniper': return C(44, 53, 48);
            case 'rocket': return C(72, 73, 52);
            case 'smg': return C(64, 72, 70);
            case 'rail': return C(42, 58, 66);
            case 'grenade': return C(64, 66, 57);
            case 'nuke': return C(88, 94, 66);
            default: return C(89, 95, 88);
        }
    }

    private drawWeaponIcon(g: Graphics, w: WeaponDef, cx: number, cy: number, scale = 1) {
        const len = this.gunLenFor(w);
        const s = Math.min(1.45, 48 / len) * scale;
        this.drawWeaponModel(g, w, cx - len * s * 0.5 + 1, cy, 0, s, true);
    }

    // Top-down weapon silhouettes. Local +X points at the muzzle, so the same
    // model can be rotated to the aim angle in combat and laid flat in the HUD icon.
    private drawWeaponModel(g: Graphics, w: WeaponDef, x: number, y: number, angle: number, scale = 1, icon = false) {
        const cos = Math.cos(angle), sin = Math.sin(angle);
        const P = (lx: number, ly: number) => [
            x + (lx * cos + ly * sin) * scale,
            y + (lx * sin - ly * cos) * scale,
        ];
        const shape = (pts: number[][], c: Color) => this.poly(g, pts.map(v => P(v[0], v[1])), c);
        const box = (x0: number, y0: number, x1: number, y1: number, c: Color, pad = 0) => {
            shape([[x0 - pad, y0 - pad], [x1 + pad, y0 - pad], [x1 + pad, y1 + pad], [x0 - pad, y1 + pad]], c);
        };
        const panel = (x0: number, y0: number, x1: number, y1: number, c: Color, pad = 1.1) => {
            box(x0, y0, x1, y1, C(12, 15, 14, 245), pad);
            box(x0, y0, x1, y1, c);
        };
        const seg = (x0: number, y0: number, x1: number, y1: number, c: Color, width = 1) => {
            const a = P(x0, y0), b = P(x1, y1);
            this.line(g, a[0], a[1], b[0], b[1], c, Math.max(0.8, width * scale));
        };
        const dot = (lx: number, ly: number, r: number, c: Color) => {
            const p = P(lx, ly);
            this.circle(g, p[0], p[1], Math.max(0.8, r * scale), c);
        };
        const hand = (lx: number, ly: number) => {
            if (icon) return;
            dot(lx, ly, 3.1, C(38, 34, 28, 255));
            dot(lx + 1.0, ly - 0.8, 2.1, C(133, 100, 73, 255));
            dot(lx + 2.3, ly + 0.2, 1.5, C(113, 85, 63, 255));
        };

        const fx = this.weaponFx(w.id);
        const accent = fx.core;
        const accentDim = C(accent.r, accent.g, accent.b, 190);
        const glow = fx.glow;
        const dark = C(13, 16, 15, 250);
        const body = icon ? C(198, 207, 190, 255) : this.weaponBodyColor(w.kind);
        const metal = icon ? C(156, 167, 154, 255) : C(92, 100, 90, 255);
        const steel = icon ? C(238, 242, 224, 255) : C(142, 150, 136, 255);
        const wood = icon ? C(215, 183, 133, 255) : C(103, 63, 42, 255);
        const kind = w.kind;

        if (kind === 'pistol') {
            shape([[9, 1.2], [14.5, 1.2], [16.5, 10], [10.2, 9]], dark);
            shape([[9.8, 1.7], [13.7, 1.7], [15.2, 8.9], [10.8, 8]], body);
            panel(6.5, -2.8, 25, 2.8, metal, 1.2);
            panel(24, -1.4, 29.4, 1.4, steel, 0.8);
            panel(29, -1.8, 30.4, 1.8, accent, 0.4);
            panel(9, -1.7, 21.5, -0.9, accentDim, 0);
            panel(21, -3.6, 23.2, -2.8, dark, 0.2);
            seg(11.5, 3.0, 16.3, 3.0, dark, 1.0);
            seg(11.5, 3.0, 11.5, 5.8, dark, 1.0);
            seg(16.3, 3.0, 16.3, 5.8, dark, 1.0);
            hand(13.2, 6.2);
        } else if (kind === 'rifle') {
            shape([[0, -3], [11, -3], [13, -1.5], [13, 2.5], [4, 4], [0, 2]], dark);
            shape([[1, -2], [10, -2], [12, -0.8], [12, 1.8], [4, 3], [1, 1.5]], body);
            panel(0, -3.4, 2.5, 3.4, dark, 0.3);
            panel(10, -4, 30, 4, body, 1.3);
            panel(29, -3, 43, 3, body, 0.8);
            panel(29, -1.8, 50, 1.8, steel, 0.9);
            panel(49, -2.4, 55, 2.4, dark, 1.0);
            panel(50, -1.9, 54, 1.9, metal, 0.4);
            panel(19, -6.6, 28, -4.2, dark, 0.8);
            panel(20, -6.1, 27, -4.7, metal, 0);
            panel(45, -5, 46.5, -2, steel, 0.3);
            panel(28, -5, 29.5, -2, steel, 0.3);
            shape([[17, 3], [23, 3], [22, 12], [18, 12]], dark);
            shape([[17.8, 3.5], [21.8, 3.5], [21, 11], [18.8, 11]], metal);
            shape([[12, 3], [17, 3], [16, 10], [12, 9]], dark);
            shape([[12.8, 3.3], [16.2, 3.3], [15.2, 9], [13, 8.2]], body);
            panel(10, -1.7, 24, -0.7, accentDim, 0);
            seg(32, -2.5, 32, 2.5, dark, 0.7);
            seg(35, -2.5, 35, 2.5, dark, 0.7);
            seg(38, -2.5, 38, 2.5, dark, 0.7);
            seg(41, -2.5, 41, 2.5, dark, 0.7);
            seg(51, -2.2, 51, 2.2, accent, 1.0);
            dot(25, 0, 1.3, accent);
            hand(15.2, 7.0);
        } else if (kind === 'shotgun') {
            shape([[0, -3.5], [13, -3.5], [13, 3.5], [4, 5], [0, 3.5]], dark);
            shape([[1, -2.6], [12, -2.6], [12, 2.6], [4, 3.8], [1, 2.4]], wood);
            panel(12, -4, 27, 4, body, 1.2);
            panel(26, -3.2, 52, -0.8, steel, 0.8);
            panel(26, 0.8, 52, 3.2, steel, 0.8);
            panel(51, -3.5, 54, -0.5, dark, 0.8);
            panel(51, 0.5, 54, 3.5, dark, 0.8);
            panel(31, -4.3, 42, 4.3, wood, 1.0);
            panel(26, 3.2, 50, 4.6, dark, 0.7);
            shape([[15, 3], [20, 3], [19, 10], [15, 9]], dark);
            shape([[15.8, 3.4], [19.2, 3.4], [18.3, 9], [16, 8.2]], body);
            panel(12, -1.6, 25, -0.6, accentDim, 0);
            for (let i = 0; i < 4; i++) seg(33 + i * 2.4, -3.6, 33 + i * 2.4, 3.6, dark, 0.7);
            dot(52.5, -2, 1.3, C(8, 10, 9));
            dot(52.5, 2, 1.3, C(8, 10, 9));
            dot(45, -5.2, 1.3, accent);
            dot(17, 7.8, 1.2, accent);
            hand(17, 7.6);
        } else if (kind === 'sniper') {
            shape([[0, -4], [16, -4], [16, 3.5], [7, 10], [3, 9], [0, 5]], dark);
            shape([[1, -3.2], [15, -3.2], [15, 2.6], [7, 8.6], [3.6, 7.8], [1, 4.2]], body);
            panel(0, -4.3, 3, 5, dark, 0.3);
            panel(4, -5.6, 15, -2.6, dark, 0.4);
            panel(15, -4, 36, 4, body, 1.3);
            panel(35, -1.7, 62, 1.7, steel, 0.9);
            panel(60, -2.3, 66, 2.3, dark, 1.0);
            panel(61, -1.8, 65, 1.8, metal, 0.4);
            panel(22, -10.5, 38, -6.2, metal, 1.2);
            panel(23, -9.8, 37, -6.9, dark, 0.2);
            dot(23.5, -8.3, 2.1, glow);
            dot(36.5, -8.3, 1.8, accent);
            panel(25, -11, 27, -6.2, dark, 0.6);
            panel(34, -11, 36, -6.2, dark, 0.6);
            shape([[25, 3], [32, 3], [31, 12], [26, 12]], dark);
            shape([[25.8, 3.5], [31, 3.5], [30, 11], [26.8, 11]], metal);
            shape([[18, 3], [24, 3], [23, 10], [18, 9]], dark);
            shape([[18.8, 3.4], [23.2, 3.4], [22.2, 9], [19, 8.2]], body);
            seg(48, 2, 44, 13, steel, 1.1);
            seg(48, 2, 52, 13, steel, 1.1);
            dot(44, 13, 1.3, dark);
            dot(52, 13, 1.3, dark);
            seg(30, 1, 35, 4, steel, 1.1);
            dot(35, 4.2, 1.8, dark);
            panel(16, -1.7, 30, -0.7, accentDim, 0);
            dot(33, 0, 1.3, accent);
            hand(21, 7.0);
        } else if (kind === 'rocket') {
            panel(1, -5.6, 55, 5.6, body, 1.4);
            shape([[-1, -3.8], [3, -4.8], [3, 4.8], [-1, 3.8]], dark);
            shape([[54, -4], [62, 0], [54, 4]], dark);
            shape([[55, -2.8], [60, 0], [55, 2.8]], accent);
            panel(2, -5.9, 5, 5.9, metal, 0.4);
            panel(12, -6.2, 14.5, 6.2, accentDim, 0.5);
            panel(43, -6.2, 46, 6.2, accentDim, 0.5);
            panel(25, -9.2, 34, -5.2, dark, 0.8);
            panel(26, -8.6, 33, -5.8, metal, 0);
            dot(29, -7.2, 1.8, glow);
            shape([[25, 5], [29, 5], [28, 13], [25, 12]], dark);
            shape([[33, 5], [37, 5], [37, 12], [34, 13]], dark);
            panel(50, -7.2, 54, -5.4, dark, 0.5);
            panel(50, 5.4, 54, 7.2, dark, 0.5);
            seg(18, -3, 46, -3, accent, 1.0);
            seg(18, 3, 46, 3, accentDim, 0.8);
            hand(26.8, 9.0);
            hand(35.0, 9.2);
        } else if (kind === 'smg') {
            seg(1, -3, 10, -3, dark, 1.2);
            seg(1, 3, 10, 3, dark, 1.2);
            panel(0, -4, 2.5, 4, dark, 0.3);
            panel(10, -4, 28, 4, body, 1.2);
            panel(28, -3, 34, 3, body, 0.7);
            panel(28, -1.5, 37, 1.5, steel, 0.8);
            panel(36, -2, 40, 2, dark, 0.8);
            panel(14, -6.5, 23, -4.0, dark, 0.7);
            panel(15, -6, 22, -4.6, metal, 0);
            dot(18.5, -5.3, 1.4, accent);
            shape([[18, 3], [23, 3], [23, 14], [19, 14]], dark);
            shape([[18.8, 3.5], [22.2, 3.5], [22.2, 13], [19.6, 13]], metal);
            shape([[12.5, 3], [17.5, 3], [17, 10], [13, 9]], dark);
            shape([[13.2, 3.3], [16.8, 3.3], [16.2, 9], [13.8, 8.2]], body);
            panel(10, -1.7, 25, -0.7, accentDim, 0);
            seg(28, -2.2, 28, 2.2, dark, 0.7);
            hand(15.0, 7.2);
        } else if (kind === 'rail') {
            shape([[0, -3], [12, -3], [13, 2.5], [5, 4], [0, 2]], dark);
            shape([[1, -2], [11, -2], [12, 1.8], [5, 3], [1, 1.5]], C(33, 46, 52));
            panel(11, -5, 36, 5, body, 1.4);
            shape([[24, 5], [36, 5], [36, 8], [24, 8]], dark);
            panel(35, -3.4, 65, -1.2, metal, 0.8);
            panel(35, 1.2, 65, 3.4, metal, 0.8);
            panel(64, -2.8, 68, -1.4, accent, 0.5);
            panel(64, 1.4, 68, 2.8, accent, 0.5);
            panel(42, -5.6, 43.6, 5.6, glow, 0.3);
            panel(50, -5.6, 51.6, 5.6, glow, 0.3);
            panel(58, -5.6, 59.6, 5.6, glow, 0.3);
            panel(18, -10, 29, -5.5, dark, 1.0);
            panel(19, -9.3, 28, -6.2, C(22, 35, 40), 0.2);
            dot(23.5, -7.7, 2.1, glow);
            dot(26.5, -7.7, 1.2, accent);
            shape([[13, 5], [19, 5], [18, 13], [14, 12]], dark);
            shape([[13.8, 5.4], [18.2, 5.4], [17.2, 12], [14.8, 11]], C(37, 52, 58));
            dot(23, 0, 4.0, C(20, 38, 43));
            dot(23, 0, 2.4, accent);
            dot(23, 0, 1.1, glow);
            seg(12, -1.8, 36, -1.8, accentDim, 0.8);
            hand(16.2, 7.4);
        } else if (kind === 'nuke') {
            // Heavy nuclear launcher: wide tube, twin rails, trefoil hazard disc.
            panel(2, -8, 58, 8, body, 1.6);
            shape([[0, -5], [4, -6.5], [4, 6.5], [0, 5]], dark);
            panel(56, -9, 70, 9, dark, 1.2);
            panel(57, -8, 68, -3.2, metal, 0.6);
            panel(57, 3.2, 68, 8, metal, 0.6);
            panel(59, -2.2, 72, 2.2, accent, 0.8);
            panel(5, -10, 8, 10, accentDim, 0.4);
            panel(44, -10, 47.5, 10, accentDim, 0.4);
            panel(20, -12.5, 40, -8.6, dark, 1.0);
            panel(21, -11.8, 39, -9.3, metal, 0);
            dot(26, -10.5, 2.4, glow);
            dot(34, -10.5, 1.6, accent);
            // hazard trefoil disc on the breech
            dot(14, 1, 8.2, C(14, 17, 15));
            dot(14, 1, 6.8, C(206, 173, 70));
            dot(14, 1, 2.0, C(24, 25, 18));
            for (let k = 0; k < 3; k++) {
                const a = -Math.PI / 2 + k * Math.PI * 2 / 3;
                dot(14 + Math.cos(a) * 4.2, 1 + Math.sin(a) * 4.2, 2.0, C(24, 25, 18));
            }
            panel(8, -1.6, 48, -0.7, accentDim, 0);
            seg(48, -1.2, 66, -1.2, accent, 1.1);
            seg(48, 1.2, 66, 1.2, accentDim, 0.8);
            shape([[47, 8], [53, 8], [52, 16], [48, 15]], dark);
            shape([[47.8, 8.4], [52.2, 8.4], [51.2, 15], [48.8, 14.2]], C(37, 40, 32));
            shape([[25, 8], [31, 8], [30, 17], [26, 16]], dark);
            shape([[25.8, 8.4], [30.2, 8.4], [29.2, 16], [26.8, 15.2]], metal);
            seg(62, -8.6, 67, -12, steel, 1.2);
            seg(62, 8.6, 67, 12, steel, 1.2);
            dot(67, -12, 1.8, dark);
            dot(67, 12, 1.8, dark);
            hand(28, 12.5);
        } else {
            // grenade launcher
            shape([[0, -3], [12, -3], [13, 3.5], [5, 4.5], [0, 2]], dark);
            shape([[1, -2], [11, -2], [12, 2.6], [5, 3.5], [1, 1.4]], body);
            panel(11, -5, 30, 5, body, 1.3);
            panel(30, -4, 42, 4, metal, 1.0);
            panel(41, -4.4, 45, 4.4, dark, 0.8);
            dot(42, 0, 4.2, C(10, 13, 12));
            dot(42, 0, 3.1, accent);
            dot(42, 0, 1.7, C(10, 13, 12));
            dot(22, 6.2, 7.0, dark);
            dot(22, 6.2, 5.6, body);
            dot(22, 6.2, 2.2, accentDim);
            shape([[15, 4], [20, 4], [19, 12], [15, 11]], dark);
            shape([[15.8, 4.4], [19.2, 4.4], [18.3, 11], [16, 10.2]], body);
            panel(18, -8, 26, -5, dark, 0.7);
            panel(19, -7.4, 25, -5.6, metal, 0);
            dot(22, -6.5, 1.4, glow);
            panel(12, -4.3, 28, -3.2, accentDim, 0);
            hand(17, 8.2);
        }
    }

    private drawFx() {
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

    private drawReticle() {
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

    private drawFloaters() {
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

    // ------------------------------------------------------------ overlays
    private drawFrame() {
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

    private drawDim(alpha = 150) { this.screenFill(this.uiGfx, C(4, 6, 8, alpha)); }

    private drawPause() {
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

    private drawUpgrade() {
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

    private drawUpgradeSide() {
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

    private drawRevive() {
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

    private drawResult() {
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

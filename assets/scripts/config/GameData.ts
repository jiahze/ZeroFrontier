import type { WeaponDef, UpgradeDef, BuffDef, CharLook, CharDef, MapDef, KindDef, SkinDef } from '../core/GameTypes';

export const WEAPONS: WeaponDef[] = [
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

export const UPGRADES: UpgradeDef[] = [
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

export const BUFFS: BuffDef[] = [
    { id: 'rapid', name: '急速射击', short: '攻速 +80%', icon: 'fire_rate', color: '#ffd36e' },
    { id: 'power', name: '火力超载', short: '伤害 +50%', icon: 'damage', color: '#ff9a55' },
    { id: 'heal', name: '战地复苏', short: '回血 3/s', icon: 'heal', color: '#6fcf7a' },
    { id: 'armor', name: '硬化护盾', short: '减伤 30%', icon: 'armor', color: '#91b5ae' },
    { id: 'haste', name: '疾行激素', short: '移速 +35%', icon: 'move', color: '#70e6ff' },
    { id: 'crit', name: '瞄准增幅', short: '暴击 +25%', icon: 'crit', color: '#ffd25e' },
    { id: 'magnet', name: '磁力场', short: '吸取 +120', icon: 'magnet', color: '#70e6ff' },
    { id: 'vamp', name: '嗜血协议', short: '击杀回血 +4', icon: 'lifesteal', color: '#e0716a' },
];

export const BASE_CHAR_LOOKS: Record<string, CharLook> = {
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

export const SKIN_LOOKS: Record<string, Partial<CharLook>> = {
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

export const CHARS: CharDef[] = [
    { id: 'ranger', name: '突击兵 · 均衡', line1: '生命 126 · 暴击 5%', line2: '伤害 100% · 移速 100%', hp: 126, speed: 1.0, damage: 1.0, crit: 0.05, regen: 0, dash: 2.6, frame: 'player_0', tint: '#ffffff', scale: 1.0, price: 0, power: 1000, look: BASE_CHAR_LOOKS.ranger },
    { id: 'medic', name: '医疗兵 · 耐久', line1: '生命 142 · 每秒回 0.7', line2: '伤害 91% · 移速 96%', hp: 142, speed: 0.96, damage: 0.91, crit: 0.02, regen: 0.7, dash: 2.8, frame: 'medic_0', tint: '#ffffff', scale: 1.0, price: 480, power: 1020, look: BASE_CHAR_LOOKS.medic },
    { id: 'scout', name: '侦察兵 · 机动', line1: '生命 110 · 暴击 12%', line2: '伤害 95% · 移速 114%', hp: 110, speed: 1.14, damage: 0.95, crit: 0.12, regen: 0, dash: 2.0, frame: 'scout_0', tint: '#ffffff', scale: 0.94, price: 480, power: 1030, look: BASE_CHAR_LOOKS.scout },
    { id: 'heavy', name: '重装兵 · 堡垒', line1: '生命 172 · 减伤 8%', line2: '伤害 102% · 移速 82%', hp: 172, speed: 0.82, damage: 1.02, crit: 0.03, regen: 0.2, dash: 3.1, frame: 'player_0', tint: '#91a58b', scale: 1.16, price: 980, power: 1150, look: BASE_CHAR_LOOKS.heavy },
    { id: 'engineer', name: '工兵 · 续航', line1: '生命 124 · 每秒回 0.4', line2: '伤害 93% · 移速 102%', hp: 124, speed: 1.02, damage: 0.93, crit: 0.08, regen: 0.4, dash: 2.4, frame: 'medic_1', tint: '#d8a265', scale: 0.98, price: 880, power: 1080, look: BASE_CHAR_LOOKS.engineer },
    { id: 'ghost', name: '幽灵 · 猎杀', line1: '生命 104 · 暴击 18%', line2: '伤害 112% · 移速 110%', hp: 104, speed: 1.10, damage: 1.12, crit: 0.18, regen: 0, dash: 2.2, frame: 'scout_1', tint: '#b79cff', scale: 0.96, price: 1280, power: 1180, look: BASE_CHAR_LOOKS.ghost },
];

export const MAPS: MapDef[] = [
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

export const OBSTACLE_PROPS: Record<string, string[]> = {
    wasteland: ['wreck', 'rock', 'prop_deadtree', 'woodcrate'],
    industrial: ['wreck', 'prop_pipe', 'prop_beam', 'barrel'],
    ruins: ['rubble', 'prop_slab', 'prop_brick', 'wreck'],
    metro: ['prop_rail', 'prop_bench', 'prop_signal', 'woodcrate'],
    core: ['prop_rod', 'barrel', 'rubble', 'prop_hazard'],
};

export const KINDS: Record<string, KindDef> = {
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


export const CHAR_SKINS: SkinDef[] = [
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

export const WEAPON_SKINS: SkinDef[] = [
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

export const ALL_SKINS = CHAR_SKINS.concat(WEAPON_SKINS);

export const META_DEFS = [
    { key: 'power', name: '战术弹药', desc: '永久伤害 +6%', cost: 70, max: 6 },
    { key: 'vitality', name: '野战医疗', desc: '永久生命 +12', cost: 60, max: 6 },
    { key: 'training', name: '战场训练', desc: '永久移速 +4%', cost: 55, max: 6 },
    { key: 'crit', name: '精准校准', desc: '永久暴击率 +2.5%', cost: 90, max: 6 },
    { key: 'fireRate', name: '快速换弹', desc: '永久攻速 +4%', cost: 85, max: 6 },
    { key: 'armor', name: '防弹插板', desc: '永久减伤 +3%', cost: 95, max: 6 },
];

// TapTap custom messages are capped at 2048 bytes per packet. Keep the
// snapshot comfortably below that or the room silently drops the whole thing.
export const ONLINE_ENEMY_KINDS: string[] = Object.keys(KINDS).concat(MAPS.map(m => m.boss));
export const ONLINE_ENEMY_KIND_INDEX: Record<string, number> = {};
ONLINE_ENEMY_KINDS.forEach((kind, i) => { ONLINE_ENEMY_KIND_INDEX[kind] = i; });

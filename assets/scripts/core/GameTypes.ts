import type { Color, Node, Sprite, SpriteFrame, UITransform } from 'cc';

export interface OnlineScoreRow { rank: number; name: string; score: number; }

export interface WeaponDef {
    id: string; name: string; damage: number; rate: number; range: number; speed: number; pellets: number;
    spread: number; explosive: boolean; pierce: number; sfx: string; kind: string;
    price: number; power: number; accent: string; shake: number; stop: number; recoil: number; impact: number;
    special?: string; ammo?: number; reload?: number;
}
export interface UpgradeDef { id: string; name: string; desc: string; icon: string; max: number; }
export type CharBuild = 'medium' | 'lean' | 'heavy' | 'tech' | 'ghost';
export type HeadGear = 'helmet' | 'medicHood' | 'scoutHood' | 'heavyHelm' | 'engineerHelm' | 'ghostHood'
    | 'urbanHood' | 'emberHelm' | 'hazmatHood' | 'furHood' | 'nvGoggles' | 'headwrap'
    | 'hornHelm' | 'mossHelm' | 'weldingMask' | 'hardHat' | 'voidHood' | 'bloodMask';
export type CapeStyle = 'none' | 'scarf' | 'short' | 'tattered' | 'parka' | 'poncho' | 'leaf' | 'tendrils' | 'bloodRag';
export type PackStyle = 'none' | 'radio' | 'medkit' | 'tanks' | 'chem' | 'antenna' | 'canteen'
    | 'shield' | 'brokenShield' | 'boiler' | 'exo' | 'core' | 'blade';
export type ShoulderStyle = 'plate' | 'fur' | 'spikes' | 'moss' | 'broken';
export type ArmStyle = 'normal' | 'tool' | 'shield' | 'blade';
export type CoatStyle = 'none' | 'jacket' | 'trench' | 'hazmat' | 'parka' | 'armor' | 'robe' | 'wrap' | 'spectral';

export interface CharLook {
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
export interface CharDef {
    id: string; name: string; line1: string; line2: string; hp: number; speed: number; damage: number;
    crit: number; regen: number; dash: number; frame: string; tint: string; scale: number; price: number; power: number;
    look: CharLook;
}
export interface MapDef {
    id: string; name: string; line: string; accent: string; price: number; powerReq: number;
    ground: string; tint: string; hpMult: number; dmgMult: number;
    props: string[]; propCount: number; propTint: string;
    roster: { kind: string; from: number; weight: number }[];
    boss: string; bossName: string; bossStyle: string; bossTint: string; dust: string;
}
export interface KindDef { hp: number; speed: number; radius: number; behavior: string; }
export interface SkinDef {
    id: string; target: 'char' | 'weapon'; owner: string; name: string; desc: string; tint: string; frame?: string;
    look?: Partial<CharLook>;
}

export interface BuffDef { id: string; name: string; short: string; icon: string; color: string; }

export type Mode = 'loading' | 'menu' | 'playing' | 'paused' | 'upgrade' | 'result' | 'armory' | 'endlessMenu' | 'onlineMenu' | 'friendRoom' | 'friendJoin' | 'settings' | 'revive';
export type ArmoryTab = 'char' | 'weapon' | 'charSkin' | 'weaponSkin' | 'map' | 'base';

export interface EndlessRecord { t: number; name: string; id: string; }

export interface SaveData {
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

export interface Sp { node: Node; sprite: Sprite; ut: UITransform; }

export interface Enemy {
    id: number; x: number; y: number; hp: number; maxHp: number; speed: number; radius: number;
    kind: string; elite: boolean; boss: number; attack: number; flash: number; flashMax: number;
    spawnAnim: number; chargeCd: number; chargeTime: number; chargeX: number; chargeY: number;
    spiral: number; spiralTimer: number; summonCd: number; phase: number; flip: number; tint: Color;
    target?: number; targetAt?: number;
    node: Node; body: Sp; flashSp: Sp; used: boolean; gen: number;
}
export interface Bullet { id?: number; netStamp?: number; x: number; y: number; px: number; py: number; sx?: number; sy?: number; fresh?: boolean; vx: number; vy: number; damage: number; life: number; crit: boolean; explosive: boolean; pierce: number; kind: string; hit: number[]; bounce?: number; }
export interface Obstacle { x: number; y: number; w: number; h: number; node: Node; kind: string; }
export interface EBullet { id?: number; x: number; y: number; px?: number; py?: number; vx: number; vy: number; life: number; damage: number; radius: number; boss: boolean; bounce?: number; }
export interface Orb { x: number; y: number; value: number; seed: number; life: number; }
export interface Pickup { id: number; x: number; y: number; kind: string; seed: number; life: number; buff?: string; }
export interface Particle { x: number; y: number; vx: number; vy: number; life: number; maxLife: number; color: Color; size: number; drag: number; }
export interface Floater { x: number; y: number; text: string; life: number; maxLife: number; color: Color; size: number; punch: number; }
export interface HitPulse { x: number; y: number; life: number; maxLife: number; crit: boolean; angle: number; color?: Color; }
export interface Decal { x: number; y: number; rot: number; life: number; maxLife: number; }
export interface Tracer { ax: number; ay: number; bx: number; by: number; life: number; maxLife: number; color?: Color; }
export interface Shell { x: number; y: number; vx: number; vy: number; rot: number; spin: number; life: number; }
export interface Ghost { x: number; y: number; rot: number; life: number; maxLife: number; flash: boolean; color?: Color; }
export interface Blast { x: number; y: number; radius: number; life: number; maxLife: number; color?: Color; core?: Color; }
export interface Prop { x: number; y: number; frame: SpriteFrame; rot: number; scale: number; }
export interface Dust { x: number; y: number; phase: number; }
export interface ArmoryItem {
    kind: ArmoryTab; id: string; index: number; title: string; desc: string; status: string;
    action: string; owned: boolean; selected: boolean; price: number; skin?: SkinDef; trial?: boolean;
}

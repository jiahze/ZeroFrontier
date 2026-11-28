export const W = 540, H = 960;
export const ARENA = { x: -700, y: -950, w: 1400, h: 1900 };
export const PLAY = { x: -680, y: -930, w: 1360, h: 1860 };
export const TOTAL_TIME = 600;
export const MAX_ENEMIES = 72;
export const PARTICLE_CAP = 260;
export const LOW_PARTICLE_CAP = 180;
// 1v1 balance: both sides use the same fixed HP pool and PvP-normalized weapon
// damage. This keeps every weapon useful instead of letting a single sniper/rail
// crit delete the opponent. Values are deliberately not tied to PvE upgrades.
export const PVP_MAX_HP = 180;
export const PVP_DAMAGE_SCALE = 0.5;
export const PVP_HIT_CAP = 38;
// Horizontal menu cards keep three full cards inside the 540px design width.
// 150px card + 25px gutter = 175px step; the fourth card starts at x=275 and is fully off-screen.
export const MENU_CARD_STEP = 175;

// TapTap 小游戏官方排行榜（无需自建服务器）。5 个“生存时长”榜已接入：
// 荒原边境 / 废弃工业区 / 沉没城区 / 幽暗地铁 / 辐射核心；留空会自动回退本地榜。
export const TAPTAP_LEADERBOARD_IDS: Record<string, string> = {
    wasteland: '0vpjd11lujkdmjknel',
    industrial: 'r7b21kbu971aj8z1e4',
    ruins: 'w54vgum0drkzp8wdz2',
    metro: 'zu68xf2c0ettuvb15n',
    core: 'ouzj0ldsf1oo3o3o57',
};

// 联机独立榜：需在 TapTap 开发者中心分别创建“双人合作/1v1 对战”榜后填入。
// 键名规则为 coop:<mapId> / pvp:<mapId>；留空时只写本地联机最佳并明确提示未配置。
export const TAPTAP_ONLINE_MODE_IDS: Record<string, string> = {
    'coop:wasteland': '', 'coop:industrial': '', 'coop:ruins': '', 'coop:metro': '', 'coop:core': '',
    'pvp:wasteland': '', 'pvp:industrial': '', 'pvp:ruins': '', 'pvp:metro': '', 'pvp:core': '',
};
// 用户提供的双人协作排行榜 ID；协作是无限生存，所有地图共用这一张榜。
export const TAPTAP_COOP_BOARD_ID = 't9mocvm6rjn09ymxi8';

export const ONLINE_PACKET_LIMIT = 1980;
export const ONLINE_SNAPSHOT_BUDGET = 1900;

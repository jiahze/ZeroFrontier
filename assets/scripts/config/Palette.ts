import { Color } from 'cc';

export const C = (r: number, g: number, b: number, a = 255) => new Color(r, g, b, a);
export const COL_BG = C(8, 11, 14);
export const COL_PANEL = C(19, 25, 29, 245);
export const COL_PANEL2 = C(26, 34, 38, 240);
export const COL_LINE = C(77, 93, 92, 200);
export const COL_GOLD = C(242, 193, 92);
export const COL_GOLD_DIM = C(178, 137, 63);
export const COL_TEXT = C(235, 236, 226);
export const COL_MUTED = C(144, 160, 158);
export const COL_RED = C(204, 82, 67);
export const COL_GREEN = C(111, 207, 122);
export const COL_BLUE = C(94, 167, 214);

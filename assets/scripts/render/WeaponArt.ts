import { Color, Graphics } from 'cc';
import type { WeaponDef } from '../core/GameTypes';
import { C } from '../config/Palette';
import { circle, line, poly } from './GraphicsPainter';

export interface WeaponFx { core: Color; glow: Color; trail: number; spark: number; ring: number; pattern: string; }

    export function gunLenFor(w: WeaponDef) {
        const m: Record<string, number> = { pistol: 30, rifle: 55, shotgun: 54, sniper: 66, rocket: 62, smg: 40, rail: 68, grenade: 46, nuke: 72 };
        return m[w.kind] || 42;
    }

    export function weaponBodyColor(kind: string) {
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

    export function drawWeaponIcon(g: Graphics, w: WeaponDef, cx: number, cy: number, fx: WeaponFx, scale = 1) {
        const len = gunLenFor(w);
        const s = Math.min(1.45, 48 / len) * scale;
        drawWeaponModel(g, w, cx - len * s * 0.5 + 1, cy, 0, fx, s, true);
    }

    // Top-down weapon silhouettes. Local +X points at the muzzle, so the same
    // model can be rotated to the aim angle in combat and laid flat in the HUD icon.
    export function drawWeaponModel(g: Graphics, w: WeaponDef, x: number, y: number, angle: number, fx: WeaponFx, scale = 1, icon = false) {
        const cos = Math.cos(angle), sin = Math.sin(angle);
        const P = (lx: number, ly: number) => [
            x + (lx * cos + ly * sin) * scale,
            y + (lx * sin - ly * cos) * scale,
        ];
        const shape = (pts: number[][], c: Color) => poly(g, pts.map(v => P(v[0], v[1])), c);
        const box = (x0: number, y0: number, x1: number, y1: number, c: Color, pad = 0) => {
            shape([[x0 - pad, y0 - pad], [x1 + pad, y0 - pad], [x1 + pad, y1 + pad], [x0 - pad, y1 + pad]], c);
        };
        const panel = (x0: number, y0: number, x1: number, y1: number, c: Color, pad = 1.1) => {
            box(x0, y0, x1, y1, C(12, 15, 14, 245), pad);
            box(x0, y0, x1, y1, c);
        };
        const seg = (x0: number, y0: number, x1: number, y1: number, c: Color, width = 1) => {
            const a = P(x0, y0), b = P(x1, y1);
            line(g, a[0], a[1], b[0], b[1], c, Math.max(0.8, width * scale));
        };
        const dot = (lx: number, ly: number, r: number, c: Color) => {
            const p = P(lx, ly);
            circle(g, p[0], p[1], Math.max(0.8, r * scale), c);
        };
        const hand = (lx: number, ly: number) => {
            if (icon) return;
            dot(lx, ly, 3.1, C(38, 34, 28, 255));
            dot(lx + 1.0, ly - 0.8, 2.1, C(133, 100, 73, 255));
            dot(lx + 2.3, ly + 0.2, 1.5, C(113, 85, 63, 255));
        };

        // fx is supplied by the caller
        const accent = fx.core;
        const accentDim = C(accent.r, accent.g, accent.b, 190);
        const glow = fx.glow;
        const dark = C(13, 16, 15, 250);
        const body = icon ? C(198, 207, 190, 255) : weaponBodyColor(w.kind);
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


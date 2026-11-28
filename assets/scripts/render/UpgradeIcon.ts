import { Graphics } from 'cc';
import { C } from '../config/Palette';
import { circle, cross, fill, line, poly, ring } from './GraphicsPainter';

    export function drawUpgradeIcon(g: Graphics, id: string, x: number, y: number, s = 40) {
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
                fill(g, px(-6), py(-15), 12 * k, 17 * k, C(182, 145, 92, 255));
                fill(g, px(-6), py(-11), 12 * k, 3 * k, gold);
                poly(g, [[px(-6), py(1)], [px(6), py(1)], [px(0), py(18)]], pale);
                line(g, px(-14), py(-7), px(-8), py(-7), gold, w);
                break;
            case 'fire_rate':
                poly(g, [[px(-3), py(18)], [px(8), py(1)], [px(2), py(1)], [px(6), py(-18)], [px(-8), py(-1)], [px(-2), py(-1)]], C(255, 213, 108, 255));
                line(g, px(-15), py(16), px(-9), py(16), C(255, 188, 78, 190), w);
                break;
            case 'move':
                poly(g, [[px(-11), py(13)], [px(-11), py(-6)], [px(-3), py(-12)], [px(0), py(-2)], [px(11), py(2)], [px(14), py(9)], [px(8), py(14)], [px(-6), py(14)]], C(118, 194, 136, 255));
                line(g, px(-20), py(8), px(-14), py(8), C(139, 211, 180, 210), w);
                line(g, px(-20), py(0), px(-15), py(0), C(139, 211, 180, 160), w);
                line(g, px(-19), py(-8), px(-15), py(-8), C(139, 211, 180, 120), w);
                break;
            case 'max_hp':
                circle(g, px(-5), py(5), 8 * k, red);
                circle(g, px(5), py(5), 8 * k, red);
                poly(g, [[px(-13), py(4)], [px(13), py(4)], [px(0), py(-14)]], red);
                cross(g, px(0), py(2), 9 * k, pale);
                break;
            case 'magnet':
                fill(g, px(-14), py(-16), 6 * k, 24 * k, blue);
                fill(g, px(8), py(-16), 6 * k, 24 * k, red);
                fill(g, px(-14), py(-19), 28 * k, 6 * k, steel);
                fill(g, px(-14), py(8), 6 * k, 3 * k, pale);
                fill(g, px(8), py(8), 6 * k, 3 * k, pale);
                break;
            case 'crit':
                ring(g, px(0), py(0), 16 * k, gold, w);
                ring(g, px(0), py(0), 8 * k, C(255, 214, 145, 190), w);
                line(g, px(0), py(10), px(0), py(19), gold, w);
                line(g, px(0), py(-10), px(0), py(-19), gold, w);
                line(g, px(10), py(0), px(19), py(0), gold, w);
                line(g, px(-10), py(0), px(-19), py(0), gold, w);
                circle(g, px(0), py(0), 4.5 * k, red);
                break;
            case 'range':
                fill(g, px(-16), py(-4), 25 * k, 8 * k, C(126, 155, 164, 255));
                fill(g, px(-16), py(2), 25 * k, 2 * k, gold);
                fill(g, px(9), py(-7), 7 * k, 14 * k, gold);
                line(g, px(13), py(0), px(22), py(0), pale, w);
                poly(g, [[px(22), py(0)], [px(17), py(5)], [px(17), py(-5)]], pale);
                break;
            case 'bullet_speed':
                fill(g, px(-13), py(-5), 17 * k, 10 * k, C(190, 151, 96, 255));
                fill(g, px(-13), py(-5), 3 * k, 10 * k, gold);
                poly(g, [[px(4), py(-6)], [px(15), py(0)], [px(4), py(6)]], pale);
                line(g, px(-20), py(7), px(-16), py(7), C(255, 206, 122, 220), w);
                line(g, px(-20), py(0), px(-16), py(0), C(255, 206, 122, 180), w);
                line(g, px(-20), py(-7), px(-16), py(-7), C(255, 206, 122, 140), w);
                break;
            case 'heal':
                fill(g, px(-15), py(-10), 30 * k, 20 * k, C(224, 231, 211, 255));
                fill(g, px(-15), py(-10), 30 * k, 4 * k, green);
                fill(g, px(-7), py(10), 14 * k, 4 * k, C(95, 128, 104, 255));
                cross(g, px(0), py(-1), 12 * k, red);
                break;
            case 'lifesteal':
                poly(g, [[px(-13), py(14)], [px(-3), py(14)], [px(-8), py(3)]], pale);
                poly(g, [[px(3), py(14)], [px(13), py(14)], [px(8), py(3)]], pale);
                circle(g, px(0), py(-3), 8 * k, red);
                poly(g, [[px(-8), py(-3)], [px(8), py(-3)], [px(0), py(15)]], red);
                break;
            case 'pierce':
                poly(g, [[px(0), py(17)], [px(14), py(10)], [px(14), py(-5)], [px(0), py(-16)], [px(-14), py(-5)], [px(-14), py(10)]], C(87, 111, 121, 255));
                line(g, px(-18), py(-13), px(18), py(13), gold, w);
                poly(g, [[px(18), py(13)], [px(10), py(10)], [px(13), py(4)]], gold);
                circle(g, px(0), py(0), 3.5 * k, pale);
                break;
            case 'armor':
                poly(g, [[px(0), py(18)], [px(15), py(10)], [px(15), py(-6)], [px(0), py(-18)], [px(-15), py(-6)], [px(-15), py(10)]], steel);
                line(g, px(0), py(15), px(0), py(-15), C(67, 88, 94, 255), w);
                line(g, px(-11), py(5), px(11), py(5), C(67, 88, 94, 190), w);
                circle(g, px(-8), py(11), 1.6 * k, pale);
                circle(g, px(8), py(11), 1.6 * k, pale);
                break;
            case 'dash':
                poly(g, [[px(-10), py(13)], [px(-10), py(-2)], [px(-2), py(-11)], [px(2), py(-2)], [px(12), py(3)], [px(14), py(10)], [px(7), py(14)]], blue);
                line(g, px(-20), py(10), px(-14), py(6), C(139, 211, 255, 210), w);
                line(g, px(-21), py(2), px(-15), py(-2), C(139, 211, 255, 170), w);
                line(g, px(-18), py(-7), px(-13), py(-10), C(139, 211, 255, 130), w);
                break;
            default:
                cross(g, px(0), py(0), 16 * k, gold);
                break;
        }
    }

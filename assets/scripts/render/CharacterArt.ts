import { Color, Graphics } from 'cc';
import type { CharLook } from '../core/GameTypes';
import { C } from '../config/Palette';
import { circle, cross, fill, line, parseHexColor, poly, ring, round, strokeRound } from './GraphicsPainter';

    export function drawCharacterModel(g: Graphics, look: CharLook) {
        g.clear();
        const p = parseHexColor(look.primary);
        const sec = parseHexColor(look.secondary);
        const trim = parseHexColor(look.trim);
        const skin = parseHexColor(look.skin);
        const visor = parseHexColor(look.visor);
        const dark = C(19, 22, 23, 255);
        const edge = C(9, 11, 12, 255);
        const bw = look.build === 'heavy' ? 24 : (look.build === 'lean' ? 16 : (look.build === 'ghost' ? 17 : (look.build === 'tech' ? 20 : 18)));
        const chestY = -2;

        // Void halo: a skin-only silhouette behind the hood.
        if (look.head === 'voidHood') {
            ring(g, 0, 18, 16, C(94, 69, 160, 95), 2);
            ring(g, 0, 18, 20, C(183, 143, 255, 65), 1);
            poly(g, [[-22, 20], [-17, 24], [-18, 15]], C(143, 108, 230, 120));
            poly(g, [[22, 20], [17, 24], [18, 15]], C(143, 108, 230, 120));
        }

        // Cape / scarf silhouette.
        if (look.cape !== 'none') {
            if (look.cape === 'scarf') {
                poly(g, [[-bw / 2 - 2, 7], [bw / 2 + 2, 7], [bw / 2 + 4, 3], [0, -2], [-bw / 2 - 4, 3]], sec);
                fill(g, -bw / 2 - 3, 5, bw + 6, 2, trim);
            } else if (look.cape === 'short') {
                poly(g, [[-bw / 2 - 2, 7], [bw / 2 + 2, 7], [bw / 2 + 4, -9], [0, -5], [-bw / 2 - 4, -9]], sec);
                line(g, -bw / 2 - 2, 5, -bw / 2 - 3, -8, C(23, 29, 28, 180), 1);
            } else if (look.cape === 'tattered' || look.cape === 'bloodRag') {
                const c = look.cape === 'bloodRag' ? C(104, 40, 43, 255) : sec;
                poly(g, [[-bw / 2 - 2, 7], [bw / 2 + 2, 7], [bw / 2 + 6, -7], [bw / 2 - 1, -5], [bw / 2 - 3, -15], [3, -8], [-2, -18], [-8, -8], [-bw / 2 - 2, -14], [-bw / 2 - 5, -5]], c);
                poly(g, [[-bw / 2 - 2, 7], [bw / 2 + 2, 7], [bw / 2 + 2, 1], [0, -3], [-bw / 2 - 2, 1]], trim);
            } else if (look.cape === 'parka') {
                round(g, -bw / 2 - 5, -15, bw + 10, 26, 8, sec);
                strokeRound(g, -bw / 2 - 5, -15, bw + 10, 26, 8, edge, 1);
                fill(g, -bw / 2 - 4, 4, bw + 8, 4, trim);
            } else if (look.cape === 'poncho') {
                poly(g, [[-bw / 2 - 5, 7], [bw / 2 + 5, 7], [bw / 2 + 2, -10], [0, -16], [-bw / 2 - 2, -10]], sec);
                line(g, -bw / 2 - 1, -2, 0, -13, trim, 1);
                line(g, bw / 2 + 1, -2, 0, -13, trim, 1);
            } else if (look.cape === 'leaf') {
                poly(g, [[-bw / 2 - 3, 5], [bw / 2 + 3, 5], [bw / 2 + 6, -6], [bw / 2 + 1, -13], [0, -8], [-bw / 2 - 6, -12], [-bw / 2 - 4, -3]], C(42, 70, 46, 255));
                poly(g, [[-6, 3], [1, 3], [0, -12]], C(74, 105, 62, 255));
                poly(g, [[bw / 2 - 1, 3], [bw / 2 + 6, 1], [bw / 2 + 1, -10]], C(89, 120, 70, 255));
            } else if (look.cape === 'tendrils') {
                for (let i = -2; i <= 2; i++) {
                    line(g, i * 6, 3, i * 9 + Math.sin(i) * 3, -17 - Math.abs(i) * 2, C(61, 46, 96, 230), 2);
                    circle(g, i * 9, -19 - Math.abs(i) * 2, 2, C(152, 113, 255, 180));
                }
            }
        }

        // Legs and boots.
        round(g, -bw * 0.31, -22, bw * 0.27, 13, 3, dark);
        round(g, bw * 0.04, -22, bw * 0.27, 13, 3, dark);
        round(g, -bw * 0.36, -23, bw * 0.34, 4, 1, edge);
        round(g, bw * 0.02, -23, bw * 0.34, 4, 1, edge);
        fill(g, -bw * 0.29, -12, bw * 0.21, 3, sec);
        fill(g, bw * 0.08, -12, bw * 0.21, 3, sec);

        // Coat / lower-body silhouette. This is what makes each skin read differently at a glance.
        if (look.coat === 'jacket') {
            poly(g, [[-bw / 2 - 1, -9], [-bw / 2 - 3, -22], [-bw / 2 + 2, -19], [-2, -11]], p);
            poly(g, [[bw / 2 + 1, -9], [bw / 2 + 3, -22], [bw / 2 - 2, -19], [2, -11]], p);
            line(g, -bw / 2 - 2, -18, -bw / 2, -22, trim, 1);
        } else if (look.coat === 'trench') {
            poly(g, [[-bw / 2 - 1, -8], [-bw / 2 - 7, -31], [-bw / 2 + 1, -28], [-2, -12]], p);
            poly(g, [[bw / 2 + 1, -8], [bw / 2 + 7, -31], [bw / 2 - 1, -28], [2, -12]], p);
            line(g, -bw / 2 - 5, -28, -bw / 2 - 1, -15, trim, 1.5);
            line(g, bw / 2 + 5, -28, bw / 2 + 1, -15, trim, 1.5);
            fill(g, -bw / 2 - 6, -16, bw + 12, 3, dark);
        } else if (look.coat === 'hazmat') {
            round(g, -bw / 2 - 4, -29, bw + 8, 21, 8, p);
            strokeRound(g, -bw / 2 - 4, -29, bw + 8, 21, 8, edge, 1.2);
            fill(g, -1, -27, 2, 18, trim);
            circle(g, 0, -13, 2.5, trim);
        } else if (look.coat === 'parka') {
            round(g, -bw / 2 - 7, -33, bw + 14, 26, 10, p);
            strokeRound(g, -bw / 2 - 7, -33, bw + 14, 26, 10, edge, 1.2);
            fill(g, -bw / 2 - 7, -33, bw + 14, 4, trim);
            fill(g, -bw / 2 - 7, -20, 3, 10, sec);
            fill(g, bw / 2 + 4, -20, 3, 10, sec);
        } else if (look.coat === 'armor') {
            poly(g, [[-bw / 2 - 2, -8], [-bw / 2 - 5, -23], [-bw / 2 + 4, -21], [-1, -10]], sec);
            poly(g, [[bw / 2 + 2, -8], [bw / 2 + 5, -23], [bw / 2 - 4, -21], [1, -10]], sec);
            fill(g, -bw * 0.44, -24, bw * 0.32, 9, sec);
            fill(g, bw * 0.12, -24, bw * 0.32, 9, sec);
            strokeRound(g, -bw * 0.44, -24, bw * 0.32, 9, 2, trim, 1);
            strokeRound(g, bw * 0.12, -24, bw * 0.32, 9, 2, trim, 1);
            fill(g, -bw / 2 - 5, -11, bw + 10, 3, dark);
        } else if (look.coat === 'robe') {
            poly(g, [[-bw / 2 - 2, -8], [-bw / 2 - 9, -33], [-bw / 2 + 1, -28], [0, -32], [bw / 2 - 1, -28], [bw / 2 + 9, -33], [bw / 2 + 2, -8]], sec);
            line(g, -bw / 2 - 4, -26, -bw / 2 + 1, -12, trim, 1);
            line(g, bw / 2 + 4, -26, bw / 2 - 1, -12, trim, 1);
            fill(g, -bw / 2 - 6, -16, bw + 12, 3, dark);
        } else if (look.coat === 'wrap') {
            poly(g, [[-bw / 2 - 2, -8], [-bw / 2 - 4, -27], [0, -24], [bw / 2 + 4, -27], [bw / 2 + 2, -8]], sec);
            line(g, -bw / 2 - 3, -15, bw / 2 + 3, -18, trim, 1.5);
            line(g, -bw / 2 - 2, -22, bw / 2 + 2, -25, trim, 1);
        } else if (look.coat === 'spectral') {
            poly(g, [[-bw / 2 - 4, -8], [-bw / 2 - 13, -20], [-bw / 2 - 7, -24], [-bw / 2 - 11, -34], [-3, -28], [0, -35], [3, -28], [bw / 2 + 11, -34], [bw / 2 + 7, -24], [bw / 2 + 13, -20], [bw / 2 + 4, -8]], C(59, 45, 103, 245));
            poly(g, [[-bw / 2 - 1, -8], [0, -30], [bw / 2 + 1, -8]], C(85, 67, 140, 235));
            line(g, -9, -12, -14, -31, C(183, 143, 255, 170), 1.2);
            line(g, 9, -12, 14, -31, C(183, 143, 255, 170), 1.2);
            circle(g, -17, -24, 1.8, C(196, 162, 255, 200));
            circle(g, 17, -27, 1.5, C(196, 162, 255, 190));
        }

        // Backpack silhouettes.
        if (look.pack !== 'none') {
            if (look.pack === 'radio') {
                round(g, 8, -6, 8, 10, 2, dark);
                strokeRound(g, 8, -6, 8, 10, 2, trim, 1);
                line(g, 14, 4, 17, 18, trim, 1);
                circle(g, 17, 19, 2, visor);
            } else if (look.pack === 'medkit') {
                round(g, 8, -9, 10, 13, 2, C(218, 222, 207, 255));
                cross(g, 13, -3, 7, C(174, 64, 56, 255));
                line(g, 13, 4, 15, 13, trim, 1);
            } else if (look.pack === 'tanks' || look.pack === 'chem') {
                const c = look.pack === 'chem' ? C(104, 137, 64, 255) : C(126, 184, 194, 255);
                round(g, 7, -10, 6, 15, 3, c);
                round(g, 14, -9, 6, 14, 3, c);
                fill(g, 8, 2, 4, 2, trim);
                fill(g, 15, 2, 4, 2, trim);
                if (look.pack === 'chem') circle(g, 17, 8, 1.5, C(196, 255, 112, 220));
            } else if (look.pack === 'antenna') {
                round(g, 8, -7, 5, 8, 2, dark);
                line(g, 11, 2, 14, 21, trim, 1.5);
                circle(g, 14, 22, 2, visor);
            } else if (look.pack === 'canteen') {
                round(g, 8, -7, 6, 8, 2, dark);
                circle(g, 13, -1, 4, sec);
                strokeRound(g, 8, -7, 6, 8, 2, trim, 1);
            } else if (look.pack === 'shield' || look.pack === 'brokenShield') {
                const pts = look.pack === 'brokenShield'
                    ? [[-bw / 2 - 4, 6], [-bw / 2 - 11, 4], [-bw / 2 - 15, -4], [-bw / 2 - 8, -13], [-bw / 2 - 2, -10], [-bw / 2 - 1, 2]]
                    : [[-bw / 2 - 5, 6], [-bw / 2 - 10, 4], [-bw / 2 - 12, -4], [-bw / 2 - 7, -14], [-bw / 2 - 2, -9]];
                poly(g, pts, sec);
                line(g, -bw / 2 - 9, 2, -bw / 2 - 6, -10, trim, 1);
                if (look.pack === 'brokenShield') line(g, -bw / 2 - 11, 4, -bw / 2 - 5, -5, edge, 2);
            } else if (look.pack === 'boiler') {
                round(g, 8, -10, 10, 16, 4, sec);
                strokeRound(g, 8, -10, 10, 16, 4, edge, 1);
                circle(g, 13, 1, 2.5, trim);
                line(g, 15, 6, 17, 12, trim, 1);
                circle(g, 17, 13, 2, visor);
            } else if (look.pack === 'exo') {
                line(g, -bw / 2, 7, -bw / 2 - 7, -12, trim, 2);
                line(g, bw / 2, 7, bw / 2 + 7, -12, trim, 2);
                fill(g, -bw / 2 - 9, -13, 4, 12, sec);
                fill(g, bw / 2 + 5, -13, 4, 12, sec);
            } else if (look.pack === 'core') {
                circle(g, 12, 2, 6, C(41, 24, 72, 255));
                circle(g, 12, 2, 3.5, visor);
                line(g, 8, -2, 3, -9, C(161, 126, 255, 220), 1);
                line(g, 15, 4, 18, 11, C(161, 126, 255, 220), 1);
            } else if (look.pack === 'blade') {
                line(g, 10, -10, 19, 14, trim, 2);
                line(g, 8, -7, 14, 16, edge, 3);
                circle(g, 19, 15, 2, visor);
            }
        }

        // Torso, vest and belt.
        round(g, -bw / 2, -11, bw, 21, 4, p);
        strokeRound(g, -bw / 2, -11, bw, 21, 4, edge, 1.5);
        round(g, -bw / 2 + 2, -8, bw - 4, 13, 3, sec);
        fill(g, -bw / 2 + 3, -5, bw - 6, 2, trim);
        fill(g, -bw / 2 + 3, -11, bw - 6, 3, dark);
        fill(g, -3, -10, 6, 3, trim);
        fill(g, -1, -10, 2, 2, dark);

        // Coat upper details: lapels, sealed collar and armor chest.
        if (look.coat === 'trench') {
            poly(g, [[-bw / 2 + 2, 6], [-2, -9], [-5, 7]], trim);
            poly(g, [[bw / 2 - 2, 6], [2, -9], [5, 7]], trim);
        } else if (look.coat === 'hazmat') {
            round(g, -bw / 2 + 1, 2, bw - 2, 6, 3, trim);
            fill(g, -1, -7, 2, 9, trim);
        } else if (look.coat === 'parka') {
            round(g, -bw / 2 - 2, 4, bw + 4, 8, 4, trim);
            fill(g, -bw / 2 + 1, 3, bw - 2, 3, sec);
        } else if (look.coat === 'armor') {
            round(g, -bw / 2 + 3, 1, bw - 6, 11, 3, sec);
            strokeRound(g, -bw / 2 + 3, 1, bw - 6, 11, 3, trim, 1);
        }

        // Arms.
        round(g, -bw / 2 - 4, -8, 5, 13, 2, p);
        strokeRound(g, -bw / 2 - 4, -8, 5, 13, 2, edge, 1);
        fill(g, -bw / 2 - 4, -10, 5, 3, dark);
        if (look.arm === 'shield') {
            poly(g, [[bw / 2 + 1, 6], [bw / 2 + 10, 4], [bw / 2 + 13, -6], [bw / 2 + 8, -15], [bw / 2 + 2, -8]], sec);
            line(g, bw / 2 + 8, 3, bw / 2 + 7, -12, trim, 1.5);
        } else {
            round(g, bw / 2 - 1, -8, 5, 13, 2, look.arm === 'normal' ? skin : p);
            strokeRound(g, bw / 2 - 1, -8, 5, 13, 2, edge, 1);
            fill(g, bw / 2 - 1, -10, 5, 3, look.arm === 'normal' ? C(62, 48, 40, 255) : dark);
            if (look.arm === 'tool') {
                line(g, bw / 2 + 3, -3, bw / 2 + 9, -7, trim, 2);
                circle(g, bw / 2 + 10, -8, 2.5, visor);
            } else if (look.arm === 'blade') {
                line(g, bw / 2 + 2, -7, bw / 2 + 9, 8, trim, 2);
                line(g, bw / 2 + 4, -8, bw / 2 + 12, 7, visor, 1);
            }
        }

        // Shoulders.
        if (look.shoulder === 'plate') {
            round(g, -bw / 2 - 5, 2, 8, 7, 2, sec);
            round(g, bw / 2 - 3, 2, 8, 7, 2, sec);
            strokeRound(g, -bw / 2 - 5, 2, 8, 7, 2, trim, 1);
            strokeRound(g, bw / 2 - 3, 2, 8, 7, 2, trim, 1);
        } else if (look.shoulder === 'spikes') {
            poly(g, [[-bw / 2 - 5, 3], [-bw / 2 - 10, 9], [-bw / 2 - 7, 1], [-bw / 2 - 2, 3]], sec);
            poly(g, [[bw / 2 + 5, 3], [bw / 2 + 10, 9], [bw / 2 + 7, 1], [bw / 2 + 2, 3]], sec);
            round(g, -bw / 2 - 5, 2, 7, 5, 2, sec);
            round(g, bw / 2 - 2, 2, 7, 5, 2, sec);
        } else if (look.shoulder === 'fur') {
            for (let i = 0; i < 6; i++) {
                const xx = i < 3 ? -bw / 2 - 5 + i * 3 : bw / 2 - 2 + (i - 3) * 3;
                circle(g, xx, 5 + (i % 2) * 2, 4, trim);
            }
        } else if (look.shoulder === 'moss') {
            round(g, -bw / 2 - 5, 2, 8, 7, 2, sec);
            round(g, bw / 2 - 3, 2, 8, 7, 2, sec);
            circle(g, -bw / 2 - 7, 7, 3, C(78, 105, 58, 255));
            circle(g, -bw / 2 - 1, 5, 2, C(110, 132, 74, 255));
            circle(g, bw / 2 + 4, 7, 3, C(78, 105, 58, 255));
        } else if (look.shoulder === 'broken') {
            round(g, -bw / 2 - 5, 2, 8, 7, 2, sec);
            poly(g, [[bw / 2 - 3, 3], [bw / 2 + 7, 8], [bw / 2 + 5, 1]], sec);
            line(g, bw / 2 + 1, 2, bw / 2 + 3, -2, edge, 2);
        }

        // Head and headgear.
        circle(g, 0, 13, look.build === 'heavy' ? 8 : (look.build === 'lean' ? 6.8 : 7.4), skin);
        drawCharacterHeadgear(g, look, p, sec, trim, skin, visor, edge, dark);

        // Chest insignia.
        if (look.head === 'medicHood' || look.head === 'hazmatHood' || look.head === 'furHood') {
            cross(g, 0, chestY, 7, C(207, 73, 65, 255));
        } else if (look.head === 'engineerHelm' || look.head === 'weldingMask' || look.head === 'hardHat') {
            circle(g, 0, chestY, 3, trim);
            circle(g, 0, chestY, 1.4, dark);
        } else if (look.build === 'ghost') {
            circle(g, 0, chestY, 2.2, visor);
            line(g, -4, chestY - 3, 0, chestY, visor, 1);
            line(g, 4, chestY - 3, 0, chestY, visor, 1);
        } else if (look.shoulder === 'spikes') {
            fill(g, -5, chestY - 1, 10, 1.5, trim);
            fill(g, -3, chestY + 2, 6, 1, trim);
        } else {
            poly(g, [[-4, chestY + 2], [0, chestY - 1], [4, chestY + 2]], trim);
        }
    }

    function drawCharacterHeadgear(g: Graphics, look: CharLook, p: Color, sec: Color, trim: Color, skin: Color, visor: Color, edge: Color, dark: Color) {
        const heavy = look.build === 'heavy';
        const r = heavy ? 8 : (look.build === 'lean' ? 6.8 : 7.4);
        if (look.head === 'helmet' || look.head === 'emberHelm') {
            circle(g, 0, 14, r + 1.2, p);
            fill(g, -r - 2, 12, r * 2 + 4, 4, edge);
            round(g, -r + 1, 12, r * 2 - 2, 3.5, 1, visor);
            fill(g, -r + 1, 17, r * 2 - 2, 1.5, trim);
            fill(g, -2, 15.5, 4, 1, dark);
            if (look.head === 'emberHelm') {
                poly(g, [[-r + 1, 16], [-r + 5, 19], [-r + 4, 23], [-r + 1, 20]], dark);
                circle(g, r - 2, 20, 2, C(255, 132, 58, 220));
                circle(g, r - 4, 17, 1.2, C(255, 209, 116, 230));
            }
        } else if (look.head === 'medicHood' || look.head === 'scoutHood' || look.head === 'urbanHood') {
            circle(g, 0, 14, r + 2.4, p);
            circle(g, 0, 13.2, r - 1.6, skin);
            if (look.head === 'medicHood') {
                fill(g, -r, 11, r * 2, 4, C(217, 221, 209, 255));
                cross(g, 0, 19, 5, C(183, 67, 57, 255));
                fill(g, -4, 10, 8, 2, sec);
            } else if (look.head === 'scoutHood') {
                circle(g, -3, 14, 2.6, dark);
                circle(g, 3, 14, 2.6, dark);
                circle(g, -3, 14, 1.6, visor);
                circle(g, 3, 14, 1.6, visor);
                line(g, r + 2, 17, r + 7, 25, trim, 1.5);
                circle(g, r + 7, 26, 1.6, visor);
            } else {
                fill(g, -r + 1, 10, r * 2 - 2, 4, sec);
                circle(g, -3, 9, 2, trim);
                circle(g, 3, 9, 2, trim);
                line(g, -r + 2, 11, -r + 2, 19, trim, 1);
            }
        } else if (look.head === 'heavyHelm' || look.head === 'hornHelm' || look.head === 'mossHelm') {
            round(g, -r - 2, 9, r * 2 + 4, 13, 5, p);
            strokeRound(g, -r - 2, 9, r * 2 + 4, 13, 5, edge, 1.5);
            fill(g, -r, 13, r * 2, 3.5, visor);
            fill(g, -r + 2, 17, r * 2 - 4, 2, trim);
            circle(g, -r + 3, 20, 2, dark);
            circle(g, r - 3, 20, 2, dark);
            if (look.head === 'hornHelm') {
                poly(g, [[-r - 1, 17], [-r - 7, 24], [-r - 4, 19]], trim);
                poly(g, [[r + 1, 17], [r + 7, 24], [r + 4, 19]], trim);
            }
            if (look.head === 'mossHelm') {
                circle(g, -r + 1, 21, 2.5, C(79, 105, 57, 255));
                circle(g, 1, 22, 2, C(108, 128, 70, 255));
                circle(g, r - 4, 20, 2, C(68, 91, 53, 255));
            }
        } else if (look.head === 'engineerHelm' || look.head === 'hardHat') {
            circle(g, 0, 16.5, r + 1.5, look.head === 'hardHat' ? C(232, 193, 83, 255) : p);
            fill(g, -r - 3, 12, r * 2 + 6, 2.5, edge);
            fill(g, -r, 13, r * 2, 3, visor);
            circle(g, 0, 18, 1.8, trim);
            line(g, r + 1, 15, r + 4, 8, trim, 1);
        } else if (look.head === 'ghostHood' || look.head === 'voidHood') {
            circle(g, 0, 14, r + 2.8, dark);
            poly(g, [[-r - 2, 17], [r + 2, 17], [r + 1, 5], [0, 1], [-r - 1, 5]], p);
            circle(g, 0, 13, r - 1, C(21, 18, 28, 255));
            fill(g, -4.5, 13, 3, 1.6, visor);
            fill(g, 1.5, 13, 3, 1.6, visor);
            line(g, -r - 4, 18, -r - 1, 26, C(116, 94, 196, 190), 1.5);
            line(g, r + 4, 18, r + 1, 26, C(116, 94, 196, 190), 1.5);
            if (look.head === 'voidHood') {
                circle(g, 0, 13, 2, visor);
                circle(g, -r - 5, 22, 1.8, C(156, 119, 255, 210));
                circle(g, r + 5, 22, 1.8, C(156, 119, 255, 210));
            }
        } else if (look.head === 'hazmatHood') {
            circle(g, 0, 14, r + 2.5, p);
            round(g, -5.5, 8, 11, 8, 3, sec);
            circle(g, -5, 10, 2.4, trim);
            circle(g, 5, 10, 2.4, trim);
            fill(g, -4, 13, 8, 2.2, visor);
            cross(g, 0, 19, 4.5, C(211, 255, 148, 255));
        } else if (look.head === 'furHood') {
            circle(g, 0, 14, r + 4, C(194, 214, 211, 255));
            for (let i = 0; i < 8; i++) {
                const a = i * Math.PI / 4;
                circle(g, Math.cos(a) * (r + 3), 14 + Math.sin(a) * (r + 3), 2.3, trim);
            }
            circle(g, 0, 13, r - 1.2, skin);
            fill(g, -r + 1, 12, r * 2 - 2, 3, visor);
            circle(g, 0, 19, 1.7, C(255, 222, 125, 255));
        } else if (look.head === 'nvGoggles') {
            circle(g, 0, 14, r + 2.3, dark);
            round(g, -r, 12, r * 2, 4, 1, C(42, 51, 55, 255));
            fill(g, -r + 1, 12.5, 3, 3, visor);
            fill(g, -1.5, 12.5, 3, 3, visor);
            fill(g, r - 4, 12.5, 3, 3, visor);
            line(g, r + 1, 17, r + 6, 25, trim, 1.2);
        } else if (look.head === 'headwrap') {
            circle(g, 0, 14, r + 1.5, p);
            fill(g, -r - 1, 12, r * 2 + 2, 3, sec);
            fill(g, -r - 1, 16, r * 2 + 2, 2, trim);
            fill(g, -r + 1, 11, r * 2 - 2, 2.5, visor);
            line(g, -r + 1, 10, -r - 2, 7, trim, 1);
        } else if (look.head === 'weldingMask') {
            circle(g, 0, 14, r + 1.2, dark);
            round(g, -r, 9, r * 2, 10, 3, p);
            round(g, -r + 2, 13, r * 2 - 4, 3, 1, visor);
            strokeRound(g, -r, 9, r * 2, 10, 3, trim, 1);
            line(g, r, 11, r + 5, 6, dark, 2);
        } else if (look.head === 'bloodMask') {
            circle(g, 0, 14, r + 1.5, p);
            round(g, -r + 1, 10, r * 2 - 2, 7, 2, sec);
            fill(g, -r + 2, 13, r * 2 - 4, 2, visor);
            fill(g, -r + 1, 9, r * 2 - 2, 2, C(39, 20, 24, 255));
            line(g, -r - 3, 18, -r - 1, 26, C(169, 60, 58, 210), 2);
            line(g, r + 3, 18, r + 1, 26, C(169, 60, 58, 210), 2);
        }
    }

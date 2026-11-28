import { Color, Graphics } from 'cc';

export function fill(g: Graphics, x: number, y: number, w: number, h: number, c: Color) {
    g.fillColor = c; g.rect(x, y, w, h); g.fill();
}

export function round(g: Graphics, x: number, y: number, w: number, h: number, r: number, c: Color) {
    g.fillColor = c; g.roundRect(x, y, w, h, r); g.fill();
}

export function strokeRound(g: Graphics, x: number, y: number, w: number, h: number, r: number, c: Color, width = 1) {
    g.strokeColor = c; g.lineWidth = width; g.roundRect(x, y, w, h, r); g.stroke();
}

export function circle(g: Graphics, x: number, y: number, r: number, c: Color) {
    g.fillColor = c; g.circle(x, y, r); g.fill();
}

export function ring(g: Graphics, x: number, y: number, r: number, c: Color, width = 2) {
    g.strokeColor = c; g.lineWidth = width; g.arc(x, y, r, 0, Math.PI * 2, false); g.stroke();
}

export function line(g: Graphics, ax: number, ay: number, bx: number, by: number, c: Color, width = 2) {
    g.strokeColor = c; g.lineWidth = width; g.moveTo(ax, ay); g.lineTo(bx, by); g.stroke();
}

export function poly(g: Graphics, points: number[][], c: Color) {
    if (!points.length) return;
    g.fillColor = c;
    g.moveTo(points[0][0], points[0][1]);
    for (let i = 1; i < points.length; i++) g.lineTo(points[i][0], points[i][1]);
    g.fill();
}

export function cross(g: Graphics, x: number, y: number, size: number, c: Color) {
    const t = Math.max(1, size / 3);
    fill(g, x - t / 2, y - size / 2, t, size, c);
    fill(g, x - size / 2, y - t / 2, size, t, c);
}

export function parseHexColor(s: string): Color {
    const n = parseInt(s.replace('#', ''), 16);
    return new Color((n >> 16) & 255, (n >> 8) & 255, n & 255);
}

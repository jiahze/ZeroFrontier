export function rad(d: number) { return d * Math.PI / 180; }
export function deg(r: number) { return r * 180 / Math.PI; }
export function clamp(v: number, a: number, b: number) { return v < a ? a : (v > b ? b : v); }
export function len(x: number, y: number) { return Math.sqrt(x * x + y * y); }
export function dist(ax: number, ay: number, bx: number, by: number) { return len(ax - bx, ay - by); }
// Signed shortest angular difference, always in [-PI, PI]. Aim filtering must
// use this instead of raw subtraction or a flick across the -PI/PI seam spins
// the gun all the way around the long way.
export function angleDelta(a: number, b: number) {
    let d = a - b;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    return d;
}
export function easeOut(t: number) { t = clamp(t, 0, 1); return 1 - (1 - t) * (1 - t) * (1 - t); }
export function fmtTime(v: number) { const m = Math.floor(v / 60), s = Math.floor(v % 60); return `${m < 10 ? '0' : ''}${m}:${s < 10 ? '0' : ''}${s}`; }
export function fmtClock(d: Date) { const p = (n: number) => (n < 10 ? '0' : '') + n; return p(d.getHours()) + ':' + p(d.getMinutes()); }
export function segDist(px: number, py: number, ax: number, ay: number, bx: number, by: number) {
    const abx = bx - ax, aby = by - ay, l2 = abx * abx + aby * aby;
    if (l2 <= 0.0001) return dist(px, py, ax, ay);
    let t = ((px - ax) * abx + (py - ay) * aby) / l2; t = clamp(t, 0, 1);
    return dist(px, py, ax + abx * t, ay + aby * t);
}

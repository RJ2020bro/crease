// Small 2D helpers for convex paper faces.
export const EPS = 1e-7;

export function area(poly) {
  let a = 0;
  for (let i = 0; i < poly.length; i++) {
    const p = poly[i], q = poly[(i + 1) % poly.length];
    a += p[0] * q[1] - q[0] * p[1];
  }
  return a / 2;
}

export function centroid(poly) {
  let x = 0, y = 0, a = 0;
  for (let i = 0; i < poly.length; i++) {
    const p = poly[i], q = poly[(i + 1) % poly.length];
    const c = p[0] * q[1] - q[0] * p[1];
    a += c; x += (p[0] + q[0]) * c; y += (p[1] + q[1]) * c;
  }
  if (Math.abs(a) < 1e-12) {
    // degenerate: average
    let sx = 0, sy = 0;
    for (const p of poly) { sx += p[0]; sy += p[1]; }
    return [sx / poly.length, sy / poly.length];
  }
  return [x / (3 * a), y / (3 * a)];
}

// Point in convex or simple polygon (ray cast).
export function inside(poly, x, y) {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i], b = poly[j];
    if ((a[1] > y) !== (b[1] > y) && x < ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]) + a[0]) c = !c;
  }
  return c;
}

// Strictly inside a convex polygon, with a margin (positive margin shrinks).
export function insideConvex(poly, x, y, margin = 1e-6) {
  const s = Math.sign(area(poly)) || 1;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i], b = poly[(i + 1) % poly.length];
    const ex = b[0] - a[0], ey = b[1] - a[1];
    const len = Math.hypot(ex, ey) || 1;
    const cr = (ex * (y - a[1]) - ey * (x - a[0])) / len * s;
    if (cr < margin) return false;
  }
  return true;
}

// Do two convex polygons overlap with positive area? (separating axis test)
export function overlap(A, B, tol = 1e-5) {
  for (const P of [A, B]) {
    for (let i = 0; i < P.length; i++) {
      const a = P[i], b = P[(i + 1) % P.length];
      const nx = a[1] - b[1], ny = b[0] - a[0];
      const len = Math.hypot(nx, ny);
      if (len < 1e-12) continue;
      let minA = Infinity, maxA = -Infinity, minB = Infinity, maxB = -Infinity;
      for (const p of A) { const d = (p[0] * nx + p[1] * ny) / len; if (d < minA) minA = d; if (d > maxA) maxA = d; }
      for (const p of B) { const d = (p[0] * nx + p[1] * ny) / len; if (d < minB) minB = d; if (d > maxB) maxB = d; }
      if (maxA <= minB + tol || maxB <= minA + tol) return false;
    }
  }
  return true;
}

// Split a polygon by values s[i] (signed distance per vertex). Returns [pos, neg].
// interp(i, j, t) returns the point between vertex i and j at fraction t.
export function splitBy(poly, s, tol = 1e-9) {
  const pos = [], neg = [];
  const n = poly.length;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    const a = poly[i], b = poly[j], sa = s[i], sb = s[j];
    if (sa >= -tol) pos.push(a);
    if (sa <= tol) neg.push(a);
    if ((sa > tol && sb < -tol) || (sa < -tol && sb > tol)) {
      const t = sa / (sa - sb);
      const p = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
      pos.push(p); neg.push(p);
    }
  }
  return [clean(pos), clean(neg)];
}

// Remove duplicate and collinear vertices.
export function clean(poly) {
  let out = [];
  for (const p of poly) {
    const q = out[out.length - 1];
    if (!q || Math.hypot(p[0] - q[0], p[1] - q[1]) > 1e-9) out.push(p);
  }
  if (out.length > 1) {
    const f = out[0], l = out[out.length - 1];
    if (Math.hypot(f[0] - l[0], f[1] - l[1]) <= 1e-9) out.pop();
  }
  let changed = true;
  while (changed && out.length > 3) {
    changed = false;
    for (let i = 0; i < out.length; i++) {
      const a = out[(i + out.length - 1) % out.length], b = out[i], c = out[(i + 1) % out.length];
      const cr = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
      if (Math.abs(cr) < 1e-10) { out.splice(i, 1); changed = true; break; }
    }
  }
  return out;
}

// Do two segments (in paper coords) overlap along a shared line with positive length?
export function segShare(a, b, c, d, tol = 1e-6) {
  const ex = b[0] - a[0], ey = b[1] - a[1];
  const len = Math.hypot(ex, ey);
  if (len < 1e-9) return false;
  const ux = ex / len, uy = ey / len;
  const dc = (c[0] - a[0]) * uy - (c[1] - a[1]) * ux;
  const dd = (d[0] - a[0]) * uy - (d[1] - a[1]) * ux;
  if (Math.abs(dc) > tol || Math.abs(dd) > tol) return false;
  const tc = (c[0] - a[0]) * ux + (c[1] - a[1]) * uy;
  const td = (d[0] - a[0]) * ux + (d[1] - a[1]) * uy;
  const lo = Math.max(0, Math.min(tc, td)), hi = Math.min(len, Math.max(tc, td));
  return hi - lo > tol * 10;
}

// Clip infinite line (p + t d) against convex polygon; returns [t0, t1] or null.
export function clipLine(poly, p, d) {
  let t0 = -Infinity, t1 = Infinity;
  const s = Math.sign(area(poly)) || 1;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i], b = poly[(i + 1) % poly.length];
    const ex = b[0] - a[0], ey = b[1] - a[1];
    // inside if s * cross(e, x - a) >= 0
    const num = s * (ex * (p[1] - a[1]) - ey * (p[0] - a[0]));
    const den = s * (ex * d[1] - ey * d[0]);
    if (Math.abs(den) < 1e-12) { if (num < -1e-9) return null; continue; }
    const t = -num / den;
    if (den > 0) t0 = Math.max(t0, t); else t1 = Math.min(t1, t);
    if (t0 > t1) return null;
  }
  return [t0, t1];
}

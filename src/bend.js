// Paper bending in mid-move. A flap curls the way a real sheet does when you carry it over by its
// edge: it bends along lines parallel to the crease, on a circular arc, so no length on the paper
// changes (paper bends but never stretches). The far edge stays where a rigid fold would put it,
// under your finger, and the paper near the crease trails behind and rounds off.
// Layers in a stack keep their spacing: each one follows the arc offset along its normal.

// B: { p: [x, y], z, d: [dx, dy] (unit), S: reach of the moving paper from the axis, beta: half the
//      bend in radians (0 = rigid), sign: Map faceId -> +1/-1 (which way that face turns) }
// e: the face's rigid transform (Matrix4.elements), (x, y): a point in paper coordinates.
// out[0..2] = bent position, out[3..5] = unit normal on the same side as the flat face's normal.
export function bendPoint(B, e, sigma, x, y, out) {
  const px = e[0] * x + e[4] * y + e[12] - B.p[0];
  const py = e[1] * x + e[5] * y + e[13] - B.p[1];
  const pz = e[2] * x + e[6] * y + e[14] - B.z;
  const dx = B.d[0], dy = B.d[1];
  const along = px * dx + py * dy;
  const ox = px - along * dx, oy = py - along * dy, oz = pz;
  // face normal (rigid transform: third column)
  const nx = e[8], ny = e[9], nz = e[10];
  // direction across the paper, away from the crease: t = d x n
  let tx = dy * nz, ty = -dx * nz, tz = dx * ny - dy * nx;
  const tl = Math.hypot(tx, ty, tz) || 1;
  tx /= tl; ty /= tl; tz /= tl;
  let s = ox * tx + oy * ty + oz * tz;
  if (s < 0) { s = -s; tx = -tx; ty = -ty; tz = -tz; }
  // m = d x t, the bend direction; h = how far this layer sits off the arc
  const mx = dy * tz, my = -dx * tz, mz = dx * ty - dy * tx;
  const h = ox * mx + oy * my + oz * mz;
  const flip = mx * nx + my * ny + mz * nz < 0 ? -1 : 1;
  let X = s, Y = 0, Nt = 0, Nm = 1;
  if (B.beta > 1e-5 && B.S > 1e-6) {
    const k = (sigma * 2 * B.beta) / B.S; // signed curvature
    const a0 = -sigma * B.beta;           // tangent at the crease trails by beta
    const th = a0 + k * s;
    const sa = Math.sin(a0), ca = Math.cos(a0), st = Math.sin(th), ct = Math.cos(th);
    X = (st - sa) / k; Y = (ca - ct) / k;
    Nt = -st; Nm = ct;
  }
  const bx = B.p[0] + along * dx, by = B.p[1] + along * dy, bz = B.z;
  out[0] = bx + X * tx + Y * mx + h * (Nt * tx + Nm * mx);
  out[1] = by + X * ty + Y * my + h * (Nt * ty + Nm * my);
  out[2] = bz + X * tz + Y * mz + h * (Nt * tz + Nm * mz);
  out[3] = flip * (Nt * tx + Nm * mx);
  out[4] = flip * (Nt * ty + Nm * my);
  out[5] = flip * (Nt * tz + Nm * mz);
  return out;
}

// How much to bend at fraction tt of a move: none at the start and end, most half way, and never
// so much that the paper near the crease dips back through the layers it leaves or lands on.
export function bendAmount(kind, tt, S, rigidAngle) {
  const w = Math.sin(Math.PI * Math.max(0, Math.min(1, tt)));
  if (w < 0.02) return 0;
  const reach = Math.min(1, S / 0.35);
  if (kind === 'turn') return 0.3 * w * reach;
  const phi = Math.abs(rigidAngle);
  return Math.min(0.42 * w * reach, 0.85 * phi, 0.85 * Math.max(0, Math.PI - phi));
}

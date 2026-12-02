// Track geometry: a closed centreline, its length table, and the nearest-point
// queries the physics, the AI and the lap counter all share.
import { TRACK_WIDTH } from './config.js';

export const HALF_WIDTH = TRACK_WIDTH / 2;

export function buildTrack(points) {
  const n = points.length;
  const cum = [0];
  let total = 0;
  for (let i = 0; i < n; i += 1) {
    const a = points[i];
    const b = points[(i + 1) % n];
    total += Math.hypot(b.x - a.x, b.y - a.y);
    cum.push(total);
  }
  // Curvature at each point: the turn angle over a short window, used for
  // kerbs, AI braking and the speed the racing line asks for.
  const curve = new Array(n).fill(0);
  for (let i = 0; i < n; i += 1) {
    const a = points[(i - 6 + n) % n];
    const b = points[(i + 6) % n];
    const p = points[i];
    const a1 = Math.atan2(p.y - a.y, p.x - a.x);
    const a2 = Math.atan2(b.y - p.y, b.x - p.x);
    let d = a2 - a1;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    curve[i] = d;
  }
  return { points, n, cum, total, curve };
}

/** Nearest centreline point to (x, y). Returns distance, along-track distance, segment and heading. */
export function nearestOnTrack(track, x, y) {
  let best = { dist: Infinity, along: 0, seg: 0, px: 0, py: 0, heading: 0 };
  for (let i = 0; i < track.n; i += 1) {
    const a = track.points[i];
    const b = track.points[(i + 1) % track.n];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len2 = dx * dx + dy * dy || 1;
    let t = ((x - a.x) * dx + (y - a.y) * dy) / len2;
    t = t < 0 ? 0 : t > 1 ? 1 : t;
    const px = a.x + dx * t;
    const py = a.y + dy * t;
    const d = Math.hypot(x - px, y - py);
    if (d < best.dist) {
      best = { dist: d, along: track.cum[i] + Math.sqrt(len2) * t, seg: i, px, py, heading: Math.atan2(dy, dx) };
    }
  }
  return best;
}

/** Centreline point `ahead` px beyond `along` (wraps). */
export function pointAt(track, along) {
  let a = ((along % track.total) + track.total) % track.total;
  let lo = 0;
  let hi = track.n;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (track.cum[mid + 1] <= a) lo = mid + 1;
    else hi = mid;
  }
  const i = Math.min(lo, track.n - 1);
  const segLen = track.cum[i + 1] - track.cum[i] || 1;
  const t = (a - track.cum[i]) / segLen;
  const p = track.points[i];
  const q = track.points[(i + 1) % track.n];
  return { x: p.x + (q.x - p.x) * t, y: p.y + (q.y - p.y) * t, heading: Math.atan2(q.y - p.y, q.x - p.x), curve: track.curve[i] };
}

/** Signed turn of the centreline over the next `span` px from `along`. */
export function turnAhead(track, along, span) {
  const a = pointAt(track, along).heading;
  const b = pointAt(track, along + span).heading;
  let d = b - a;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

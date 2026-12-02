// DUSKLINE GP — configuration: the world, the three tracks, the four cars.
// All numbers are in world pixels; the logical world is 1280 x 800 and the
// whole track is always on screen, so a screenshot tells the whole story.
export const WORLD = { width: 1280, height: 800 };
export const STEP = 1 / 60;
export const LAPS = 3;
export const TRACK_WIDTH = 92;
export const BEST_KEY = 'duskline-gp-best';
export const RESULTS_KEY = 'duskline-gp-last-result';

/** Catmull-Rom through closed control points, `samples` points per segment. */
function spline(points, samples) {
  const out = [];
  const n = points.length;
  for (let i = 0; i < n; i += 1) {
    const p0 = points[(i - 1 + n) % n];
    const p1 = points[i];
    const p2 = points[(i + 1) % n];
    const p3 = points[(i + 2) % n];
    for (let s = 0; s < samples; s += 1) {
      const t = s / samples;
      const t2 = t * t;
      const t3 = t2 * t;
      out.push({
        x: 0.5 * (2 * p1.x + (-p0.x + p2.x) * t + (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * t2 + (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * t3),
        y: 0.5 * (2 * p1.y + (-p0.y + p2.y) * t + (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * t2 + (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * t3),
      });
    }
  }
  return out;
}

/**
 * A rounded-rectangle loop: `cx, cy` centre, `rx, ry` radii, `k` corner
 * sharpness. `wobble(x, y, angle)` optionally displaces each sampled point,
 * which is how the switchbacks and the corkscrew get their shapes without
 * ever risking a self-intersecting loop.
 */
function loop(cx, cy, rx, ry, wobble) {
  const control = [];
  const N = 16;
  for (let i = 0; i < N; i += 1) {
    const a = (i / N) * Math.PI * 2;
    // Superellipse-ish rounded rect: p = 3 pulls the ellipse toward a rect.
    const c = Math.cos(a);
    const s = Math.sin(a);
    const p = 3;
    const x = cx + rx * Math.sign(c) * Math.pow(Math.abs(c), 2 / p);
    const y = cy + ry * Math.sign(s) * Math.pow(Math.abs(s), 2 / p);
    control.push({ x, y });
  }
  const pts = spline(control, 10);
  if (wobble) {
    for (const pt of pts) wobble(pt);
  }
  return pts;
}

function buildTracks() {
  const ring = loop(640, 400, 500, 285);
  // Switchbacks: the two long straights snake in opposite phase.
  const switchbacks = loop(640, 400, 500, 285, (pt) => {
    const edge = Math.abs(pt.y - 400) / 285; // 1 on the long straights
    if (edge > 0.86) {
      const phase = (pt.x / 1280) * Math.PI * 2.4;
      pt.y += Math.sin(phase) * 62 * (pt.y < 400 ? 1 : -1);
    }
  });
  // Corkscrew: a chicane bites into the bottom straight and the right
  // hander pinches in, so the braking point moves every lap.
  const corkscrew = loop(640, 400, 500, 285, (pt) => {
    if (pt.y > 620 && pt.x > 380 && pt.x < 900) {
      pt.y -= 88 * Math.sin(((pt.x - 380) / 520) * Math.PI);
    }
    if (pt.x > 1080 && pt.y > 260 && pt.y < 540) {
      pt.x -= 70 * Math.sin(((pt.y - 260) / 280) * Math.PI);
    }
  });
  return [
    { id: 'ring', name: 'DUSKDALE RING', tag: 'Fast oval — flat out, brake late', points: ring, sky: ['#1b2340', '#0d1020'], grass: '#233d2a' },
    { id: 'switchbacks', name: 'VIPER SWITCHBACKS', tag: 'Snake straights — lift early, carry speed', points: switchbacks, sky: ['#2a1e33', '#120e1c'], grass: '#2e3d24' },
    { id: 'corkscrew', name: 'HELIX CORKSCREW', tag: 'Chicane + pinched hairpin — brake, turn, go', points: corkscrew, sky: ['#1e2a33', '#0d1418'], grass: '#26382e' },
  ];
}

export const TRACKS = buildTracks();

/**
 * The four cars. Silhouette is drawn, not sprited: comet (open-wheel dart),
 * falcon (GT coupe), badger (boxy touring car), wasp (sleek prototype).
 * Stats are px/s units: accel, top speed, grip (lateral damping), steer.
 */
export const CARS = [
  { id: 'comet', name: 'COMET', body: '#ffcf3f', trim: '#1a1a22', shape: 'dart', accel: 280, top: 320, grip: 5.2, steer: 2.9, blurb: 'Open-wheel dart. Quickest launch.' },
  { id: 'falcon', name: 'FALCON', body: '#ff5a3c', trim: '#ffd9d0', shape: 'coupe', accel: 260, top: 310, grip: 6.0, steer: 2.7, blurb: 'GT coupe. Balanced everywhere.' },
  { id: 'badger', name: 'BADGER', body: '#3fa7ff', trim: '#e8f4ff', shape: 'box', accel: 235, top: 290, grip: 7.2, steer: 2.5, blurb: 'Boxy tourer. Grips the corners.' },
  { id: 'wasp', name: 'WASP', body: '#c86bff', trim: '#f2e4ff', shape: 'proto', accel: 270, top: 335, grip: 5.6, steer: 3.0, blurb: 'Sleek prototype. Fastest top end.' },
];

export const AI_NAMES = ['NOVA', 'PIKE', 'ORIN', 'SABLE', 'JUNO'];
export const AI_COLORS = ['#ff8a5c', '#7dff8a', '#ff7dd8', '#8ad8ff', '#ffe14d'];

// The race itself: grid, countdown, laps, positions, particles, collisions,
// and the finish. Pure state + step; render.js paints it.
import { LAPS, STEP, TRACKS, CARS, AI_NAMES, AI_COLORS } from './config.js';
import { buildTrack } from './track.js';
import { createCar, placeOnGrid, stepCar } from './car.js';
import { createDriver, driveAI } from './ai.js';

export const PHASE_GRID = 'grid';
export const PHASE_COUNTDOWN = 'countdown';
export const PHASE_RACING = 'racing';
export const PHASE_FINISHED = 'finished';

export function createWorld(random) {
  const state = {
    random,
    trackIndex: 0,
    carIndex: 0,
    track: buildTrack(TRACKS[0].points),
    cars: [],
    drivers: [],
    player: null,
    phase: PHASE_GRID,
    countdown: 0, // seconds since lights started
    light: 0, // 0..3 lit
    raceTime: 0,
    particles: [], // smoke, sparks, dust
    skids: [], // fading tyre marks
    message: '',
    messageTimer: 0,
    results: null,
    lastLapFlash: 0,
    startedAt: 0,
  };
  setupRace(state);
  return state;
}

function setupRace(state) {
  const trackDef = TRACKS[state.trackIndex];
  state.track = buildTrack(trackDef.points);
  const playerDef = CARS[state.carIndex];
  state.cars = [];
  state.drivers = [];
  // Player first on the grid is slot 5 (back of the grid — a comeback race).
  const player = createCar(playerDef, playerDef.body, 'YOU', true);
  state.cars.push(player);
  state.player = player;
  const used = new Set([state.carIndex]);
  for (let i = 0; i < 5; i += 1) {
    let ci = Math.floor(state.random() * CARS.length);
    while (used.has(ci) && used.size < CARS.length) ci = (ci + 1) % CARS.length;
    used.add(ci);
    const def = CARS[ci];
    const ai = createCar(def, AI_COLORS[i], AI_NAMES[i], false);
    state.cars.push(ai);
    // Skill 0.88–1.0: a close field, nobody walks away with it.
    state.drivers.push(createDriver(0.88 + state.random() * 0.12));
  }
  // Grid order: player at the back, AI ahead in shuffled order.
  const order = [5, 0, 1, 2, 3, 4];
  state.cars.forEach((car, i) => placeOnGrid(car, state.track, order[i]));
  state.phase = PHASE_GRID;
  state.countdown = 0;
  state.light = 0;
  state.raceTime = 0;
  state.particles = [];
  state.skids = [];
  state.results = null;
  state.message = '';
  state.messageTimer = 0;
}

/** Start the 3-2-1-GO lights. Returns the beep schedule the caller plays. */
export function startCountdown(state) {
  if (state.phase !== PHASE_GRID) return;
  state.phase = PHASE_COUNTDOWN;
  state.countdown = 0;
  state.light = 0;
}

export function setTrack(state, index) {
  state.trackIndex = index;
  setupRace(state);
}

export function setCar(state, index) {
  state.carIndex = index;
  setupRace(state);
}

export function restartRace(state) {
  setupRace(state);
  startCountdown(state);
}

function fmtTime(t) {
  if (t === null || t === undefined || !Number.isFinite(t)) return '--:--.---';
  const m = Math.floor(t / 60);
  const s = t - m * 60;
  return `${String(m).padStart(2, '0')}:${s.toFixed(3).padStart(6, '0')}`;
}

export { fmtTime };

/** Live position of `car` (1-based) by total progress. */
export function positionOf(state, car) {
  let pos = 1;
  for (const other of state.cars) {
    if (other === car) continue;
    if (other.finished && !car.finished) pos += 1;
    else if (!other.finished && car.finished) { /* finished cars rank ahead */ }
    else if (other.progress > car.progress) pos += 1;
  }
  return pos;
}

/** Display lap: 1..LAPS while racing, LAPS once finished. */
export function displayLap(state, car) {
  if (car.finished) return LAPS;
  const trackLen = state.track.total;
  return Math.max(1, Math.min(LAPS, Math.floor(car.progress / trackLen) + 1));
}

function checkLap(car, state, events) {
  const trackLen = state.track.total;
  const lapsDone = Math.floor(car.progress / trackLen);
  if (lapsDone > car.lap) {
    const now = state.raceTime;
    const lapTime = now - car.lapStart;
    car.lapTimes.push(lapTime);
    if (car.bestLap === null || lapTime < car.bestLap) car.bestLap = lapTime;
    car.lap = lapsDone;
    car.lapStart = now;
    if (car.isPlayer) {
      if (lapsDone >= LAPS) {
        car.finished = true;
        car.finishTime = now;
        events.push('player-finish');
      } else {
        events.push('lap');
        state.message = lapsDone === LAPS - 1 ? 'FINAL LAP' : `LAP ${lapsDone + 1}`;
        state.messageTimer = 1.6;
        state.lastLapFlash = 1.6;
      }
    } else if (lapsDone >= LAPS && !car.finished) {
      car.finished = true;
      car.finishTime = now;
    }
  }
}

function collideCars(state) {
  const cars = state.cars;
  for (let i = 0; i < cars.length; i += 1) {
    for (let j = i + 1; j < cars.length; j += 1) {
      const a = cars[i];
      const b = cars[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d = Math.hypot(dx, dy);
      const min = 30;
      if (d > 0.01 && d < min) {
        const push = (min - d) / 2;
        const nx = dx / d;
        const ny = dy / d;
        a.x -= nx * push; a.y -= ny * push;
        b.x += nx * push; b.y += ny * push;
        const rel = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
        if (rel < 0) {
          a.vx += nx * rel * 0.5; a.vy += ny * rel * 0.5;
          b.vx -= nx * rel * 0.5; b.vy -= ny * rel * 0.5;
        }
      }
    }
  }
}

function spawnParticles(state, car, dt) {
  if (car.drifting) {
    car.smokeTimer -= dt;
    if (car.smokeTimer <= 0) {
      car.smokeTimer = 0.02;
      const back = -14;
      const bx = car.x + Math.cos(car.angle) * back + (state.random() - 0.5) * 8;
      const by = car.y + Math.sin(car.angle) * back + (state.random() - 0.5) * 8;
      state.particles.push({ kind: 'smoke', x: bx, y: by, vx: (state.random() - 0.5) * 20, vy: (state.random() - 0.5) * 20, life: 1.4, max: 1.4, size: 8 + state.random() * 7 });
      state.skids.push({ x: bx, y: by, angle: car.angle, life: 1.6, max: 1.6 });
      if (state.skids.length > 220) state.skids.splice(0, state.skids.length - 220);
    }
  }
  if (car.offTrack && Math.abs(car.speed) > 120) {
    if (state.random() < 0.35) {
      state.particles.push({ kind: 'dust', x: car.x + (state.random() - 0.5) * 20, y: car.y + (state.random() - 0.5) * 20, vx: (state.random() - 0.5) * 30, vy: (state.random() - 0.5) * 30, life: 0.5, max: 0.5, size: 5 + state.random() * 5 });
    }
  }
  if (car.scraping) {
    car.sparkTimer -= dt;
    if (car.sparkTimer <= 0) {
      car.sparkTimer = 0.05;
      state.particles.push({ kind: 'spark', x: car.x, y: car.y, vx: (state.random() - 0.5) * 160, vy: (state.random() - 0.5) * 160, life: 0.3, max: 0.3, size: 2 });
    }
  }
}

/** Advance the world one fixed step. `playerInput` is the human drive input. Returns events. */
export function stepWorld(state, playerInput, dt) {
  const events = [];
  if (state.phase === PHASE_COUNTDOWN) {
    state.countdown += dt;
    const light = Math.min(3, Math.floor(state.countdown / 0.7) + 1);
    if (light !== state.light) {
      state.light = light;
      events.push('beep');
    }
    if (state.countdown >= 2.1) {
      state.phase = PHASE_RACING;
      state.raceTime = 0;
      state.cars.forEach((c) => { c.lapStart = 0; });
      events.push('go');
    }
    // Revving on the grid: cars shiver, no movement.
    for (const car of state.cars) stepCar(car, { throttle: 0, steer: 0, brake: 0 }, dt, state.track, 1, true);
    return events;
  }
  if (state.phase !== PHASE_RACING) return events;

  state.raceTime += dt;
  if (state.messageTimer > 0) state.messageTimer -= dt;
  if (state.lastLapFlash > 0) state.lastLapFlash -= dt;

  const player = state.player;
  const locked = false;
  stepCar(player, playerInput, dt, state.track, 1, locked);
  spawnParticles(state, player, dt);
  state.cars.forEach((car, i) => {
    if (car.isPlayer) return;
    const driver = state.drivers[i - 1];
    const input = driveAI(driver, car, state.track, player.progress, dt, false, state.random);
    stepCar(car, input, dt, state.track, 1, locked);
    spawnParticles(state, car, dt);
  });
  collideCars(state);
  for (const car of state.cars) checkLap(car, state, events);

  // Particles age.
  for (let i = state.particles.length - 1; i >= 0; i -= 1) {
    const p = state.particles[i];
    p.life -= dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    if (p.life <= 0) state.particles.splice(i, 1);
  }
  for (let i = state.skids.length - 1; i >= 0; i -= 1) {
    state.skids[i].life -= dt;
    if (state.skids[i].life <= 0) state.skids.splice(i, 1);
  }

  if (player.finished && !state.results) {
    state.results = buildResults(state);
    state.phase = PHASE_FINISHED;
    events.push('finish');
  }
  return events;
}

function buildResults(state) {
  const rows = state.cars.map((car) => ({
    name: car.name,
    color: car.color,
    isPlayer: car.isPlayer,
    progress: car.progress,
    finished: car.finished,
    time: car.finishTime,
    laps: car.lapTimes.slice(),
    best: car.bestLap,
  }));
  rows.sort((a, b) => {
    if (a.finished && b.finished) return a.time - b.time;
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.progress - a.progress;
  });
  return { rows, playerPos: rows.findIndex((r) => r.isPlayer) + 1, raceTime: state.raceTime };
}

/** Autopilot for the player car (shot mode + attract mode): same AI, no rubber-band. */
let autoDriver = null;
export function autopilotInput(state, car, dt) {
  if (!autoDriver) autoDriver = { skill: 0.97, wobble: 0, wobbleTarget: 0 };
  return driveAI(autoDriver, car, state.track, car.progress, dt, true, state.random);
}

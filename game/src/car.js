// One car: velocity-vector physics (so drift is real, not scripted), wall
// scrape, off-track drag, and the four drawn silhouettes.
import { HALF_WIDTH, nearestOnTrack } from './track.js';

export const CAR_HALF_LEN = 17;
export const CAR_HALF_WID = 9;

export function createCar(def, color, name, isPlayer) {
  return {
    def, color, name, isPlayer,
    x: 0, y: 0, angle: 0,
    vx: 0, vy: 0,
    speed: 0, // forward speed, px/s
    progress: 0, // distance along the centreline from the start line
    along: 0, lastAlong: 0,
    lap: 0, lapStart: 0, lapTimes: [], bestLap: null,
    finished: false, finishTime: null,
    offTrack: false, drifting: false, scraping: false,
    steerVis: 0, // smoothed steering, for the drawn wheels / body roll
    smokeTimer: 0, sparkTimer: 0,
    slip: 0, // lateral speed, px/s — the drift readout
  };
}

function wrapAngle(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

/**
 * Step one car. `input` is {throttle -1..1, steer -1..1, brake 0..1}.
 * `topScale` lets the AI rubber-band; `locked` holds the car on the grid.
 */
export function stepCar(car, input, dt, track, topScale, locked) {
  const def = car.def;
  const fx = Math.cos(car.angle);
  const fy = Math.sin(car.angle);
  // Forward / lateral split of the velocity vector.
  let fwd = car.vx * fx + car.vy * fy;
  let lat = -car.vx * fy + car.vy * fx;

  const near = nearestOnTrack(track, car.x, car.y);
  car.offTrack = near.dist > HALF_WIDTH - 4;
  const surface = car.offTrack ? 0.45 : 1; // grass/dirt: weak drive, heavy drag

  if (!locked) {
    const drive = input.throttle * def.accel * surface;
    fwd += drive * dt;
    if (input.brake > 0) fwd -= Math.sign(fwd) * def.accel * 1.5 * input.brake * dt;
    // Rolling drag + the off-track bog-down.
    fwd -= fwd * (car.offTrack ? 0.9 : 0.22) * dt;
    if (fwd < 0 && input.throttle <= 0) fwd = Math.max(fwd, -120); // slow reverse only
    if (fwd < 0 && input.throttle > 0) fwd = Math.min(fwd + def.accel * dt, 0);
    const top = def.top * topScale * (car.offTrack ? 0.55 : 1);
    if (fwd > top) fwd = top;
  } else {
    fwd = 0;
    lat = 0;
  }

  // Steering bites harder the faster you go, then washes out at the top.
  const speedAbs = Math.abs(fwd);
  const steerAuthority = Math.min(1, speedAbs / 140) * (1 - Math.min(0.45, speedAbs / (def.top * 2.2)));
  const steerRate = def.steer * steerAuthority;
  car.angle += input.steer * steerRate * dt * (fwd < 0 ? -1 : 1);
  car.steerVis += (input.steer - car.steerVis) * Math.min(1, dt * 10);

  // Grip eats lateral velocity; low grip + hard steer = a real slide.
  const grip = def.grip * (car.offTrack ? 0.45 : 1);
  const slide = Math.abs(input.steer) > 0.55 && speedAbs > 150;
  const damp = slide ? grip * 0.55 : grip;
  lat -= lat * Math.min(1, damp * dt);
  car.slip = lat;
  car.drifting = slide && Math.abs(lat) > 55;

  car.vx = fx * fwd + -fy * lat;
  car.vy = fy * fwd + fx * lat;
  car.x += car.vx * dt;
  car.y += car.vy * dt;
  car.speed = fwd;

  // Walls: the track edge pushes the car back in, sparks and speed lost.
  // The wall also deflects the car along the racing line, so a driver who
  // runs wide scrubs around the corner instead of wedging into the barrier.
  const after = nearestOnTrack(track, car.x, car.y);
  const limit = HALF_WIDTH + CAR_HALF_LEN * 0.4;
  car.scraping = false;
  if (after.dist > limit) {
    const nx = (car.x - after.px) / after.dist;
    const ny = (car.y - after.py) / after.dist;
    car.x = after.px + nx * limit;
    car.y = after.py + ny * limit;
    const intoWall = car.vx * nx + car.vy * ny;
    if (intoWall > 0) {
      car.vx -= nx * intoWall * 1.0;
      car.vy -= ny * intoWall * 1.0;
      car.speed *= 0.97;
      car.scraping = true;
      let dA = after.heading - car.angle;
      while (dA > Math.PI) dA -= Math.PI * 2;
      while (dA < -Math.PI) dA += Math.PI * 2;
      car.angle += dA * 0.05;
    }
  }

  // Progress along the centreline (wrap-safe): the lap counter reads this.
  const now = nearestOnTrack(track, car.x, car.y);
  let dAlong = now.along - car.lastAlong;
  if (dAlong > track.total / 2) dAlong -= track.total;
  if (dAlong < -track.total / 2) dAlong += track.total;
  // Ignore wild jumps (respawn / wall clamp teleport) so a lap can't fake.
  if (Math.abs(dAlong) < 120) car.progress += dAlong;
  car.lastAlong = now.along;
  car.along = now.along;
  return near;
}

/** Place a car on the grid: `slot` 0..5, two columns behind the line. */
export function placeOnGrid(car, track, slot) {
  const col = slot % 2;
  const row = Math.floor(slot / 2);
  const back = 34 + row * 46;
  const side = col === 0 ? -22 : 22;
  const start = track.points[0];
  const next = track.points[1];
  const heading = Math.atan2(next.y - start.y, next.x - start.x);
  const nx = -Math.sin(heading);
  const ny = Math.cos(heading);
  car.x = start.x - Math.cos(heading) * back + nx * side;
  car.y = start.y - Math.sin(heading) * back + ny * side;
  car.angle = heading;
  car.vx = 0;
  car.vy = 0;
  car.speed = 0;
  car.progress = -back;
  const near = nearestOnTrack(track, car.x, car.y);
  car.lastAlong = near.along;
  car.along = near.along;
  car.lap = 0;
  car.lapTimes = [];
  car.bestLap = null;
  car.finished = false;
  car.finishTime = null;
}

/** Draw one car, rotated to its heading. Each shape is a distinct silhouette. */
export function drawCar(ctx, car) {
  ctx.save();
  ctx.translate(car.x, car.y);
  ctx.rotate(car.angle);
  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath();
  ctx.ellipse(2, 3, 19, 11, 0, 0, Math.PI * 2);
  ctx.fill();
  const body = car.color;
  const trim = car.def.trim;
  ctx.fillStyle = body;
  ctx.strokeStyle = 'rgba(0,0,0,0.55)';
  ctx.lineWidth = 1.5;
  if (car.def.shape === 'dart') {
    // Open-wheel dart: long nose, exposed wheels.
    ctx.fillStyle = '#101018';
    for (const [wx, wy] of [[-12, -11], [-12, 11], [10, -11], [10, 11]]) {
      ctx.fillRect(wx - 4, wy - 5, 8, 10);
    }
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.moveTo(20, 0); ctx.lineTo(8, -6); ctx.lineTo(-8, -6); ctx.lineTo(-16, -3);
    ctx.lineTo(-16, 3); ctx.lineTo(-8, 6); ctx.lineTo(8, 6); ctx.closePath();
    ctx.fill(); ctx.stroke();
    ctx.fillStyle = trim;
    ctx.beginPath(); ctx.ellipse(-2, 0, 6, 4.5, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = body; ctx.fillRect(-19, -9, 4, 18); // rear wing
  } else if (car.def.shape === 'coupe') {
    ctx.beginPath();
    ctx.moveTo(19, 0); ctx.lineTo(13, -7); ctx.lineTo(-6, -8); ctx.lineTo(-15, -6);
    ctx.lineTo(-17, 0); ctx.lineTo(-15, 6); ctx.lineTo(-6, 8); ctx.lineTo(13, 7); ctx.closePath();
    ctx.fill(); ctx.stroke();
    ctx.fillStyle = trim;
    ctx.beginPath(); ctx.ellipse(1, 0, 7, 5, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(20,20,30,0.85)';
    ctx.beginPath(); ctx.ellipse(4, 0, 4.5, 3.5, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = body; ctx.fillRect(-18, -8, 3, 16);
  } else if (car.def.shape === 'box') {
    ctx.fillRect(-17, -8, 34, 16);
    ctx.strokeRect(-17, -8, 34, 16);
    ctx.fillStyle = trim;
    ctx.fillRect(-6, -6, 12, 12);
    ctx.fillStyle = 'rgba(20,20,30,0.85)';
    ctx.fillRect(-3, -5, 7, 10);
    ctx.fillStyle = body; ctx.fillRect(-19, -9, 3, 18);
    ctx.fillStyle = '#ffd94d'; ctx.fillRect(17, -5, 2, 3); ctx.fillRect(17, 2, 2, 3);
  } else {
    // Proto: sleek wedge with a fin.
    ctx.beginPath();
    ctx.moveTo(21, 0); ctx.lineTo(10, -5); ctx.lineTo(-10, -7); ctx.lineTo(-18, -4);
    ctx.lineTo(-18, 4); ctx.lineTo(-10, 7); ctx.lineTo(10, 5); ctx.closePath();
    ctx.fill(); ctx.stroke();
    ctx.fillStyle = trim;
    ctx.beginPath(); ctx.ellipse(0, 0, 6, 4, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = body; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(-14, 0); ctx.lineTo(-20, -7); ctx.stroke();
    ctx.strokeStyle = 'rgba(0,0,0,0.55)'; ctx.lineWidth = 1.5;
  }
  // Player marker: a small chevron above the car.
  if (car.isPlayer) {
    ctx.rotate(-car.angle);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(0, -26); ctx.lineTo(-6, -34); ctx.lineTo(6, -34); ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

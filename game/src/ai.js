// The AI drivers: follow a racing line with a lookahead, brake for the turn
// ahead, and rubber-band gently so the field stays close and raceable.
import { pointAt, turnAhead } from './track.js';

export function createDriver(skill) {
  return { skill, wobble: 0, wobbleTarget: 0 };
}

function wrapAngle(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

/**
 * Drive `car` toward the racing line. `playerProgress` is the yardstick for
 * rubber-banding; `aggressive` (shot mode) steers harder and brakes later.
 */
export function driveAI(driver, car, track, playerProgress, dt, aggressive, random = Math.random) {
  // Wandering racing line: each driver picks a slightly different line.
  driver.wobbleTarget += (random() - 0.5) * dt * 0.6;
  driver.wobbleTarget = Math.max(-16, Math.min(16, driver.wobbleTarget));
  driver.wobble += (driver.wobbleTarget - driver.wobble) * Math.min(1, dt * 0.8);

  const look = 90 + Math.abs(car.speed) * 0.28;
  const target = pointAt(track, car.along + look);
  const tx = target.x + -Math.sin(target.heading) * driver.wobble;
  const ty = target.y + Math.cos(target.heading) * driver.wobble;
  const want = Math.atan2(ty - car.y, tx - car.x);
  const steerErr = wrapAngle(want - car.angle);
  const steer = Math.max(-1, Math.min(1, steerErr * 2.4));

  // Brake for the corner ahead: the sharper the turn, the slower the entry.
  // Curvature is the turn angle per pixel; a 150 px-radius hairpin asks for
  // ~220 px/s, a gentle 400 px sweeper for ~410.
  const turn = Math.abs(turnAhead(track, car.along + 60, 170));
  const curvature = turn / 170;
  const cornerSpeed = Math.max(120, Math.min(340, 340 - curvature * 30000));
  const rubber = Math.max(-0.07, Math.min(0.11, (playerProgress - car.progress) / 2600));
  const top = car.def.top * driver.skill * (1 + rubber);
  const wantSpeed = Math.min(top, cornerSpeed);
  let throttle = 1;
  let brake = 0;
  if (car.speed > wantSpeed + 12) {
    throttle = 0;
    brake = aggressive ? 0.4 : 0.85;
  } else if (car.speed > wantSpeed) {
    throttle = 0.25;
  }
  // A slow car that has spun gets a nudge back onto the line.
  if (Math.abs(car.speed) < 30 && Math.abs(steerErr) > 0.6) throttle = 0.6;
  return { throttle, steer, brake };
}

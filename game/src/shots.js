// Deterministic screenshot scenes: each one plays the real rules forward
// from a fresh race for a fixed number of steps, the player steered by the
// same autopilot the AI uses, so the frame is what a short game really
// looks like and the same seed always gives the same frame.
import { STEP, LAPS } from './config.js';
import { createWorld, stepWorld, startCountdown, autopilotInput, PHASE_RACING, PHASE_FINISHED } from './world.js';
import { SCREEN_TITLE, SCREEN_PLAY, SCREEN_RESULTS } from './render.js';

/** Run `seconds` of racing with the autopilot driving the player. */
function raceFor(world, seconds) {
  startCountdown(world);
  const steps = Math.ceil(seconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    const input = world.phase === PHASE_RACING ? autopilotInput(world, world.player, STEP) : { throttle: 0, steer: 0, brake: 0 };
    stepWorld(world, input, STEP);
    if (world.phase === PHASE_FINISHED) break;
  }
}

function driftBurst(world) {
  // Hold a hard steer through the next corner so the frame carries smoke.
  for (let i = 0; i < Math.ceil(2.0 / STEP); i += 1) {
    const base = autopilotInput(world, world.player, STEP);
    const input = { throttle: 1, steer: base.steer > 0 ? 1 : -1, brake: 0 };
    stepWorld(world, input, STEP);
  }
}

/**
 * Set `world` to the named scene (start, race, drift or finish) and return
 * the screen to draw over it.
 */
export function stageShot(name, world) {
  if (name === 'finish') {
    raceFor(world, 400);
    // If the autopilot somehow hasn't finished, keep going in chunks.
    let guard = 0;
    while (world.phase !== PHASE_FINISHED && guard < 600) {
      raceFor(world, 10);
      guard += 1;
    }
    return { screen: SCREEN_RESULTS };
  }
  if (name === 'drift') {
    raceFor(world, 26);
    driftBurst(world);
    return { screen: SCREEN_PLAY };
  }
  if (name === 'race') {
    raceFor(world, 20);
    return { screen: SCREEN_PLAY };
  }
  // start: the grid, lights about to go.
  startCountdown(world);
  for (let i = 0; i < Math.ceil(0.75 / STEP); i += 1) {
    stepWorld(world, { throttle: 0, steer: 0, brake: 0 }, STEP);
  }
  return { screen: SCREEN_PLAY };
}

export { LAPS };

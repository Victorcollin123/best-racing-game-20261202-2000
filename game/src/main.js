// Boot and the one loop: input is read every frame, the world advances in
// fixed 1/60 s steps, and the renderer paints what is there. Screens: title,
// play, paused, help, results.
//
// ?seed=N fixes the race. ?shot=start|race|drift|finish (with &seed=N)
// stages that scene instead of running the loop, paints it twice and sets
// window.__shotReady for a screenshot. ?autodrive=N runs the real loop with
// the autopilot for N seconds, then writes the result into the page title
// and sets window.__testDone — a headless play-test hook.
import { BEST_KEY, RESULTS_KEY, STEP, TRACKS } from './config.js';
import { createRandom } from './random.js';
import { createWorld, stepWorld, startCountdown, restartRace, setTrack, setCar, autopilotInput, PHASE_RACING, PHASE_FINISHED } from './world.js';
import { ACTION_CONFIRM, ACTION_PAUSE, ACTION_RESTART, ACTION_MUTE, ACTION_HELP, ACTION_MENU, createInput } from './input.js';
import { createRenderer, SCREEN_TITLE, SCREEN_PLAY, SCREEN_PAUSED, SCREEN_HELP, SCREEN_RESULTS } from './render.js';
import { createAudio } from './audio.js';
import { stageShot } from './shots.js';

const MAX_FRAME = 0.25;
const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);
const autodrive = Number.parseFloat(params.get('autodrive') ?? '');

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
window.__world = world; // debug handle: lets a test read live race state
const renderer = createRenderer(canvas);
const audio = createAudio();

function readText(key) {
  try { return window.localStorage.getItem(key) ?? ''; } catch { return ''; }
}
function saveText(key, value) {
  try { window.localStorage.setItem(key, value); } catch { /* storage can be off */ }
}

function lastResultText() {
  const raw = readText(RESULTS_KEY);
  if (!raw) return '';
  try {
    const r = JSON.parse(raw);
    return `P${r.pos}/6 on ${r.track} — ${r.time}`;
  } catch { return ''; }
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world, scene.screen, { muted: audio.isMuted(), lastResult: lastResultText() });
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else {
      window.__shotReady = true;
      document.title = `SHOT ${name} ready pos=${world.player ? 'ok' : '?'}`;
      status.textContent = `Shot ${name} ready.`;
    }
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let accumulator = 0;
  let last = performance.now();
  let ui = { muted: false, lastResult: lastResultText() };
  let autoElapsed = 0;
  let testDone = false;

  function announce(message) { status.textContent = message; }

  function startRace() {
    audio.unlock();
    audio.click();
    startCountdown(world);
    screen = SCREEN_PLAY;
    announce('Race started. Three, two, one, go.');
  }

  // Headless play-test hook: start the race by itself so the real loop runs.
  if (Number.isFinite(autodrive)) startRace();

  function toMenu() {
    world.phase = 'grid';
    // Rebuild the grid without starting the lights.
    setTrack(world, world.trackIndex);
    screen = SCREEN_TITLE;
    ui.lastResult = lastResultText();
    announce('Menu.');
  }

  function showResults() {
    const res = world.results;
    saveText(RESULTS_KEY, JSON.stringify({
      pos: res.playerPos,
      track: TRACKS[world.trackIndex].name,
      time: world.player.finishTime ? world.player.finishTime.toFixed(3) : '',
    }));
    screen = SCREEN_RESULTS;
    audio.finish();
    announce(`Finished ${res.playerPos} of 6.`);
  }

  function frame(now) {
    requestAnimationFrame(frame);
    const dtReal = Math.min(MAX_FRAME, (now - last) / 1000 || 0);
    last = now;

    // Clicks first: menus are mouse-driven.
    const click = input.consumeClick();
    if (click) {
      audio.unlock();
      if (screen === SCREEN_TITLE) {
        const h = renderer.hit(click.x, click.y);
        if (h) {
          audio.click();
          if (h.action === 'track') setTrack(world, h.value);
          else if (h.action === 'car') setCar(world, h.value);
          else if (h.action === 'start') startRace();
          else if (h.action === 'help') screen = SCREEN_HELP;
        }
      } else if (screen === SCREEN_HELP) {
        screen = SCREEN_TITLE;
      } else if (screen === SCREEN_RESULTS) {
        const h = renderer.hit(click.x, click.y);
        if (h && h.action === 'again') { restartRace(world); screen = SCREEN_PLAY; }
        else if (h && h.action === 'menu') toMenu();
      }
    }

    if (input.action(ACTION_MUTE)) {
      ui.muted = !ui.muted;
      audio.setMuted(ui.muted);
    }
    if (input.action(ACTION_HELP)) {
      if (screen === SCREEN_HELP) screen = SCREEN_TITLE;
      else if (screen === SCREEN_TITLE) screen = SCREEN_HELP;
      else if (screen === SCREEN_PLAY) screen = SCREEN_PAUSED;
    }
    if (input.action(ACTION_PAUSE)) {
      if (screen === SCREEN_PLAY) { screen = SCREEN_PAUSED; audio.update(0, 0, false, false); }
      else if (screen === SCREEN_PAUSED) screen = SCREEN_PLAY;
    }
    if (input.action(ACTION_MENU)) {
      if (screen === SCREEN_PAUSED || screen === SCREEN_RESULTS) toMenu();
    }
    if (input.action(ACTION_RESTART)) {
      if (screen === SCREEN_PLAY || screen === SCREEN_PAUSED || screen === SCREEN_RESULTS) {
        restartRace(world);
        screen = SCREEN_PLAY;
      }
    }
    if (input.action(ACTION_CONFIRM)) {
      if (screen === SCREEN_TITLE) startRace();
      else if (screen === SCREEN_HELP) screen = SCREEN_TITLE;
      else if (screen === SCREEN_RESULTS) { restartRace(world); screen = SCREEN_PLAY; }
    }

    if (screen === SCREEN_PLAY) {
      accumulator += dtReal;
      let steps = 0;
      while (accumulator >= STEP && steps < 20) {
        let drive = input.drive();
        if (Number.isFinite(autodrive)) drive = autopilotInput(world, world.player, STEP);
        const events = stepWorld(world, drive, STEP);
        for (const e of events) {
          if (e === 'beep') audio.countBeep(false);
          else if (e === 'go') audio.countBeep(true);
          else if (e === 'lap') audio.lapChime();
          else if (e === 'finish') showResults();
        }
        accumulator -= STEP;
        steps += 1;
        if (Number.isFinite(autodrive)) {
          autoElapsed += STEP;
          if (autoElapsed >= autodrive && !testDone) {
            testDone = true;
            const p = world.player;
            window.__testDone = true;
            document.title = `AUTODRIVE done phase=${world.phase} x=${Math.round(p.x)} y=${Math.round(p.y)} speed=${Math.round(p.speed)} progress=${Math.round(p.progress)} lap=${p.lap}`;
            status.textContent = document.title;
          }
        }
      }
      if (steps >= 20) accumulator = 0;
      const p = world.player;
      audio.update(Math.min(1, Math.abs(p.speed) / p.def.top), input.drive().throttle, p.drifting, world.phase === PHASE_RACING);
    } else {
      audio.update(0, 0, false, false);
    }

    renderer.draw(world, screen, ui);
  }

  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();

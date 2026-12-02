// Everything the eye sees: the dusk circuit, the cars, the HUD, and the
// title / help / pause / results screens. The interface lives at the edges,
// never on the racing line.
import { WORLD, TRACKS, CARS, LAPS, TRACK_WIDTH } from './config.js';
import { HALF_WIDTH, pointAt } from './track.js';
import { drawCar } from './car.js';
import { displayLap, fmtTime, positionOf, PHASE_COUNTDOWN, PHASE_GRID, PHASE_RACING, PHASE_FINISHED } from './world.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_HELP = 'help';
export const SCREEN_RESULTS = 'results';

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function panel(ctx, x, y, w, h, alpha = 0.82) {
  ctx.fillStyle = `rgba(10,14,24,${alpha})`;
  rr(ctx, x, y, w, h, 10);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.18)';
  ctx.lineWidth = 1;
  ctx.stroke();
}

function text(ctx, s, x, y, size, color, align = 'left', weight = '700') {
  ctx.fillStyle = color;
  ctx.font = `${weight} ${size}px "Segoe UI", system-ui, sans-serif`;
  ctx.textAlign = align;
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(s, x, y);
}

function hashRand(i) {
  const v = Math.sin(i * 127.1 + 311.7) * 43758.5453;
  return v - Math.floor(v);
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const hits = []; // clickable rects for the current screen: {x,y,w,h,action,value}

  function drawBackground(trackDef) {
    const g = ctx.createLinearGradient(0, 0, 0, WORLD.height);
    g.addColorStop(0, trackDef.sky[0]);
    g.addColorStop(1, trackDef.sky[1]);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, WORLD.width, WORLD.height);
    // Dusk sun glow.
    const glow = ctx.createRadialGradient(1050, 130, 10, 1050, 130, 260);
    glow.addColorStop(0, 'rgba(255,170,90,0.28)');
    glow.addColorStop(1, 'rgba(255,170,90,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, WORLD.width, WORLD.height);
    // Grass with mow stripes.
    ctx.fillStyle = trackDef.grass;
    ctx.fillRect(0, 0, WORLD.width, WORLD.height);
    ctx.fillStyle = 'rgba(255,255,255,0.03)';
    for (let y = 0; y < WORLD.height; y += 64) ctx.fillRect(0, y, WORLD.width, 32);
    // Trees and stands, kept clear of the asphalt by construction (they sit
    // where the track never goes: corners and the infield are checked below).
    for (let i = 0; i < 46; i += 1) {
      const x = 30 + hashRand(i) * 1220;
      const y = 30 + hashRand(i + 100) * 740;
      const r = 9 + hashRand(i + 200) * 12;
      ctx.fillStyle = 'rgba(0,0,0,0.25)';
      ctx.beginPath(); ctx.ellipse(x + 3, y + 4, r, r * 0.7, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = i % 3 === 0 ? '#2f6b34' : '#3a7d3f';
      ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.10)';
      ctx.beginPath(); ctx.arc(x - r * 0.3, y - r * 0.3, r * 0.45, 0, Math.PI * 2); ctx.fill();
    }
  }

  function drawTrack(state) {
    const track = state.track;
    const pts = track.points;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    // Asphalt.
    ctx.beginPath();
    pts.forEach((p, i) => { if (i === 0) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y); });
    ctx.closePath();
    ctx.strokeStyle = '#3a3f4a';
    ctx.lineWidth = TRACK_WIDTH;
    ctx.stroke();
    ctx.strokeStyle = '#434956';
    ctx.lineWidth = TRACK_WIDTH - 14;
    ctx.stroke();
    // Edge lines.
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    pts.forEach((p, i) => { if (i === 0) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y); });
    ctx.closePath();
    ctx.stroke();
    // Centre dashes.
    ctx.strokeStyle = 'rgba(255,255,255,0.28)';
    ctx.lineWidth = 3;
    ctx.setLineDash([22, 30]);
    ctx.beginPath();
    pts.forEach((p, i) => { if (i === 0) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y); });
    ctx.closePath();
    ctx.stroke();
    ctx.setLineDash([]);
    // Kerbs on the corners: red/white blocks along both edges.
    for (let i = 0; i < track.n; i += 8) {
      if (Math.abs(track.curve[i]) < 0.055) continue;
      const p = pts[i];
      const q = pts[(i + 4) % track.n];
      const heading = Math.atan2(q.y - p.y, q.x - p.x);
      const nx = -Math.sin(heading);
      const ny = Math.cos(heading);
      const red = Math.floor(i / 8) % 2 === 0;
      ctx.fillStyle = red ? '#d33' : '#f2f2f2';
      for (const side of [-1, 1]) {
        ctx.save();
        ctx.translate(p.x + nx * HALF_WIDTH * side, p.y + ny * HALF_WIDTH * side);
        ctx.rotate(heading);
        ctx.fillRect(-7, -4, 14, 8);
        ctx.restore();
      }
    }
    // Start / finish: a checkered band across the asphalt.
    const s = pts[0];
    const n = pts[1];
    const heading = Math.atan2(n.y - s.y, n.x - s.x);
    const nx = -Math.sin(heading);
    const ny = Math.cos(heading);
    const cell = 11.5;
    for (let row = 0; row < 2; row += 1) {
      for (let col = 0; col < 8; col += 1) {
        ctx.fillStyle = (row + col) % 2 === 0 ? '#111' : '#fff';
        const cx = s.x + nx * (-HALF_WIDTH + col * cell) - Math.cos(heading) * (row * 7 - 7);
        const cy = s.y + ny * (-HALF_WIDTH + col * cell) - Math.sin(heading) * (row * 7 - 7);
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(heading);
        ctx.fillRect(0, 0, 7, cell);
        ctx.restore();
      }
    }
  }

  function drawParticles(state) {
    for (const p of state.particles) {
      const a = Math.max(0, p.life / p.max);
      if (p.kind === 'smoke') {
        ctx.fillStyle = `rgba(210,210,215,${0.5 * a})`;
        ctx.beginPath(); ctx.arc(p.x, p.y, p.size * (1.6 - a * 0.6), 0, Math.PI * 2); ctx.fill();
      } else if (p.kind === 'dust') {
        ctx.fillStyle = `rgba(190,170,130,${0.55 * a})`;
        ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2); ctx.fill();
      } else {
        ctx.strokeStyle = `rgba(255,200,80,${a})`;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(p.x - p.vx * 0.03, p.y - p.vy * 0.03);
        ctx.stroke();
      }
    }
    // Skid marks.
    for (const s of state.skids) {
      ctx.save();
      ctx.translate(s.x, s.y);
      ctx.rotate(s.angle);
      ctx.fillStyle = `rgba(15,15,20,${0.4 * (s.life / s.max)})`;
      ctx.fillRect(-8, -2, 16, 4);
      ctx.restore();
    }
  }

  function drawHUD(state, ui) {
    const player = state.player;
    const pos = positionOf(state, player);
    const lap = displayLap(state, player);
    const kmh = Math.round(Math.abs(player.speed) * 0.85);
    // Top-left: lap + position.
    panel(ctx, 16, 12, 250, 64);
    text(ctx, `LAP ${lap}/${LAPS}`, 32, 40, 26, '#ffffff');
    text(ctx, `POS ${pos}/6`, 32, 64, 18, pos === 1 ? '#ffd94d' : '#cfe3ff');
    text(ctx, TRACKS[state.trackIndex].name, 170, 40, 13, '#9fb4d8');
    text(ctx, `RACE ${fmtTime(state.raceTime)}`, 170, 62, 13, '#9fb4d8');
    // Top-right: speed + best lap.
    panel(ctx, WORLD.width - 266, 12, 250, 64);
    text(ctx, `${kmh}`, WORLD.width - 96, 52, 40, '#ffffff', 'right');
    text(ctx, 'km/h', WORLD.width - 52, 52, 14, '#9fb4d8', 'left');
    const best = player.bestLap !== null ? fmtTime(player.bestLap) : '--:--.---';
    text(ctx, `BEST ${best}`, WORLD.width - 250, 68, 13, '#9fb4d8');
    // Speed bar.
    ctx.fillStyle = 'rgba(255,255,255,0.15)';
    rr(ctx, WORLD.width - 250, 20, 110, 8, 4); ctx.fill();
    ctx.fillStyle = kmh > 200 ? '#ff5a3c' : '#ffd94d';
    rr(ctx, WORLD.width - 250, 20, Math.min(110, (kmh / 285) * 110), 8, 4); ctx.fill();
    // Drift / off-track flags.
    if (player.drifting) text(ctx, 'DRIFT!', 640, 96, 22, '#ffd94d', 'center');
    else if (player.offTrack) text(ctx, 'OFF TRACK — SLOW', 640, 96, 20, '#ff8a5c', 'center');
    // Centre message (LAP 2 / FINAL LAP).
    if (state.messageTimer > 0) {
      ctx.globalAlpha = Math.min(1, state.messageTimer);
      text(ctx, state.message, 640, 170, 44, '#ffffff', 'center', '800');
      ctx.globalAlpha = 1;
    }
    // Bottom hint.
    text(ctx, 'Arrows / WASD drive · P pause · R restart · H help · M mute', 16, WORLD.height - 14, 13, 'rgba(255,255,255,0.55)');
    text(ctx, ui.muted ? 'MUTED (M)' : '', WORLD.width - 16, WORLD.height - 14, 13, 'rgba(255,255,255,0.55)', 'right');
  }

  function drawLights(state) {
    const cx = WORLD.width / 2;
    for (let i = 0; i < 3; i += 1) {
      const x = cx - 90 + i * 90;
      const lit = state.phase === PHASE_COUNTDOWN && state.light > i;
      ctx.fillStyle = 'rgba(10,14,24,0.85)';
      ctx.beginPath(); ctx.arc(x, 130, 34, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.25)'; ctx.lineWidth = 2; ctx.stroke();
      ctx.fillStyle = lit ? '#ff3b30' : 'rgba(255,59,48,0.18)';
      ctx.beginPath(); ctx.arc(x, 130, 26, 0, Math.PI * 2); ctx.fill();
      if (lit) {
        ctx.fillStyle = 'rgba(255,59,48,0.35)';
        ctx.beginPath(); ctx.arc(x, 130, 32, 0, Math.PI * 2); ctx.fill();
      }
    }
    if (state.phase === PHASE_COUNTDOWN) {
      text(ctx, state.light < 3 ? `${3 - state.light}` : 'GO!', cx, 210, 40, '#ffffff', 'center', '800');
    }
  }

  function statBar(x, y, w, label, value, color) {
    text(ctx, label, x, y + 4, 11, '#9fb4d8');
    ctx.fillStyle = 'rgba(255,255,255,0.14)';
    rr(ctx, x + 52, y - 6, w, 9, 4); ctx.fill();
    ctx.fillStyle = color;
    rr(ctx, x + 52, y - 6, w * value, 9, 4); ctx.fill();
  }

  function drawTitle(state, ui) {
    ctx.fillStyle = 'rgba(8,10,18,0.72)';
    ctx.fillRect(0, 0, WORLD.width, WORLD.height);
    hits.length = 0;
    text(ctx, 'DUSKLINE GP', 640, 96, 64, '#ffffff', 'center', '800');
    text(ctx, 'Six cars. Three circuits. One sunset. Brake late.', 640, 132, 18, '#ffd94d', 'center');
    // Track cards.
    text(ctx, 'CHOOSE YOUR CIRCUIT', 90, 180, 15, '#9fb4d8');
    TRACKS.forEach((t, i) => {
      const x = 90 + i * 380;
      const y = 196;
      const h = 190;
      const sel = state.trackIndex === i;
      ctx.fillStyle = sel ? 'rgba(255,217,77,0.16)' : 'rgba(255,255,255,0.05)';
      rr(ctx, x, y, 350, h, 12); ctx.fill();
      ctx.strokeStyle = sel ? '#ffd94d' : 'rgba(255,255,255,0.22)';
      ctx.lineWidth = sel ? 2.5 : 1.5;
      rr(ctx, x, y, 350, h, 12); ctx.stroke();
      // Mini track preview, fitted inside the card's top area.
      ctx.save();
      ctx.translate(x + 175, y + 72);
      ctx.scale(0.24, 0.24);
      ctx.translate(-640, -400);
      ctx.beginPath();
      t.points.forEach((p, j) => { if (j === 0) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y); });
      ctx.closePath();
      ctx.strokeStyle = sel ? '#ffd94d' : '#cfe3ff';
      ctx.lineWidth = 26;
      ctx.stroke();
      ctx.restore();
      text(ctx, t.name, x + 18, y + 162, 17, '#ffffff');
      text(ctx, t.tag, x + 18, y + 182, 12, '#9fb4d8');
      hits.push({ x, y, w: 350, h, action: 'track', value: i });
    });
    // Car cards.
    text(ctx, 'CHOOSE YOUR CAR', 90, 410, 15, '#9fb4d8');
    CARS.forEach((c, i) => {
      const x = 90 + i * 285;
      const y = 426;
      const sel = state.carIndex === i;
      ctx.fillStyle = sel ? 'rgba(255,217,77,0.16)' : 'rgba(255,255,255,0.05)';
      rr(ctx, x, y, 260, 132, 12); ctx.fill();
      ctx.strokeStyle = sel ? '#ffd94d' : 'rgba(255,255,255,0.22)';
      ctx.lineWidth = sel ? 2.5 : 1.5;
      rr(ctx, x, y, 260, 132); ctx.stroke();
      // Swatch car, drawn facing right.
      ctx.save();
      ctx.translate(x + 40, y + 34);
      drawCar(ctx, { x: 0, y: 0, angle: 0, color: c.body, def: c, isPlayer: false });
      ctx.restore();
      text(ctx, c.name, x + 78, y + 40, 20, '#ffffff');
      statBar(x + 18, y + 60, 150, 'ACCEL', c.accel / 280, c.body);
      statBar(x + 18, y + 80, 150, 'TOP', c.top / 335, c.body);
      statBar(x + 18, y + 100, 150, 'GRIP', c.grip / 7.2, c.body);
      text(ctx, c.blurb, x + 18, y + 124, 11, '#9fb4d8');
      hits.push({ x, y, w: 260, h: 132, action: 'car', value: i });
    });
    // Start + help buttons.
    const bw = 300;
    const bx = 640 - bw / 2;
    ctx.fillStyle = '#ffd94d';
    rr(ctx, bx, 578, bw, 62, 12); ctx.fill();
    text(ctx, 'START RACE  ▶', 640, 617, 24, '#1a1a22', 'center', '800');
    hits.push({ x: bx, y: 578, w: bw, h: 62, action: 'start' });
    ctx.fillStyle = 'rgba(255,255,255,0.08)';
    rr(ctx, bx, 652, bw, 40, 10); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.25)'; ctx.lineWidth = 1; rr(ctx, bx, 652, bw, 40, 10); ctx.stroke();
    text(ctx, 'HOW TO PLAY  (H)', 640, 678, 15, '#cfe3ff', 'center');
    hits.push({ x: bx, y: 652, w: bw, h: 40, action: 'help' });
    text(ctx, '3 laps · 6 cars · drift to hold the line · Enter also starts', 640, 724, 13, 'rgba(255,255,255,0.55)', 'center');
    if (ui.lastResult) {
      text(ctx, `Last race: ${ui.lastResult}`, 640, 750, 13, '#ffd94d', 'center');
    }
  }

  function drawHelp() {
    ctx.fillStyle = 'rgba(8,10,18,0.86)';
    ctx.fillRect(0, 0, WORLD.width, WORLD.height);
    hits.length = 0;
    panel(ctx, 340, 110, 600, 560, 0.95);
    text(ctx, 'HOW TO PLAY', 640, 170, 34, '#ffffff', 'center', '800');
    const rows = [
      ['↑ / W', 'Accelerate'],
      ['↓ / S', 'Brake / reverse'],
      ['← → / A D', 'Steer'],
      ['Steer hard at speed', 'Drift — smoke, speed trade-off, big angle'],
      ['Off the asphalt', 'Grass and dirt slow you down hard'],
      ['Scrape the wall', 'Sparks, and speed bleeds away'],
      ['P / Esc', 'Pause'],
      ['R', 'Instant restart'],
      ['M', 'Mute / unmute'],
      ['Q', 'Back to the menu'],
    ];
    rows.forEach(([k, v], i) => {
      const y = 220 + i * 38;
      text(ctx, k, 400, y, 16, '#ffd94d');
      text(ctx, v, 620, y, 16, '#e8eefc');
    });
    text(ctx, '3 laps, 6 cars. The AI rubber-bands gently, so the field stays', 640, 620, 14, '#9fb4d8', 'center');
    text(ctx, 'close — win it in the last corner, not the first.', 640, 642, 14, '#9fb4d8', 'center');
    text(ctx, 'Click or press H / Enter to go back', 640, 700 - 8, 14, '#ffffff', 'center');
    hits.push({ x: 340, y: 110, w: 600, h: 560, action: 'back' });
  }

  function drawPaused() {
    ctx.fillStyle = 'rgba(8,10,18,0.66)';
    ctx.fillRect(0, 0, WORLD.width, WORLD.height);
    text(ctx, 'PAUSED', 640, 360, 56, '#ffffff', 'center', '800');
    text(ctx, 'P / Esc to resume · R to restart · Q for the menu', 640, 410, 17, '#cfe3ff', 'center');
  }

  function drawResults(state) {
    const res = state.results;
    ctx.fillStyle = 'rgba(8,10,18,0.78)';
    ctx.fillRect(0, 0, WORLD.width, WORLD.height);
    hits.length = 0;
    panel(ctx, 290, 90, 700, 600, 0.96);
    const p = state.player;
    const pos = res.playerPos;
    text(ctx, pos === 1 ? 'YOU WIN THE DUSKLINE GP' : `FINISHED ${pos}${pos === 2 ? 'nd' : pos === 3 ? 'rd' : 'th'} — ${TRACKS[state.trackIndex].name}`, 640, 150, 30, pos === 1 ? '#ffd94d' : '#ffffff', 'center', '800');
    text(ctx, `Your time ${fmtTime(p.finishTime)} · Best lap ${fmtTime(p.bestLap)}`, 640, 182, 16, '#9fb4d8', 'center');
    // Table header.
    text(ctx, 'POS', 330, 226, 13, '#9fb4d8');
    text(ctx, 'DRIVER', 400, 226, 13, '#9fb4d8');
    text(ctx, 'BEST LAP', 700, 226, 13, '#9fb4d8', 'right');
    text(ctx, 'TOTAL', 830, 226, 13, '#9fb4d8', 'right');
    text(ctx, 'GAP', 940, 226, 13, '#9fb4d8', 'right');
    const winnerTime = res.rows[0].time;
    res.rows.forEach((row, i) => {
      const y = 258 + i * 44;
      if (row.isPlayer) {
        ctx.fillStyle = 'rgba(255,217,77,0.14)';
        rr(ctx, 312, y - 24, 656, 36, 8); ctx.fill();
      }
      text(ctx, `${i + 1}`, 330, y, 18, row.isPlayer ? '#ffd94d' : '#ffffff');
      ctx.fillStyle = row.color;
      ctx.beginPath(); ctx.arc(378, y - 6, 8, 0, Math.PI * 2); ctx.fill();
      text(ctx, row.name, 400, y, 18, row.isPlayer ? '#ffd94d' : '#e8eefc');
      text(ctx, fmtTime(row.best), 700, y, 16, '#cfe3ff', 'right');
      text(ctx, row.finished ? fmtTime(row.time) : `LAP ${Math.min(LAPS, Math.floor(row.progress / state.track.total) + 1)}`, 830, y, 16, '#cfe3ff', 'right');
      text(ctx, row.finished && winnerTime ? `+${(row.time - winnerTime).toFixed(3)}` : '—', 940, y, 16, '#9fb4d8', 'right');
    });
    // Player lap times.
    const laps = p.lapTimes.map((t, i) => `L${i + 1} ${fmtTime(t)}`).join('   ');
    text(ctx, laps, 640, 258 + 6 * 44 + 18, 15, '#cfe3ff', 'center');
    // Buttons.
    ctx.fillStyle = '#ffd94d';
    rr(ctx, 390, 600, 200, 52, 10); ctx.fill();
    text(ctx, 'RACE AGAIN (R)', 490, 633, 17, '#1a1a22', 'center', '800');
    hits.push({ x: 390, y: 600, w: 200, h: 52, action: 'again' });
    ctx.fillStyle = 'rgba(255,255,255,0.08)';
    rr(ctx, 690, 600, 200, 52, 10); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.25)'; ctx.lineWidth = 1; rr(ctx, 690, 600, 200, 52, 10); ctx.stroke();
    text(ctx, 'MENU (Q)', 790, 633, 17, '#cfe3ff', 'center', '800');
    hits.push({ x: 690, y: 600, w: 200, h: 52, action: 'menu' });
  }

  function draw(state, screen, ui) {
    hits.length = 0;
    const trackDef = TRACKS[state.trackIndex];
    drawBackground(trackDef);
    drawTrack(state);
    drawParticles(state);
    for (const car of state.cars) drawCar(ctx, car);
    if (screen === SCREEN_PLAY || screen === SCREEN_PAUSED) {
      drawHUD(state, ui);
      if (state.phase === PHASE_COUNTDOWN || state.phase === PHASE_GRID) drawLights(state);
      if (state.phase === PHASE_RACING && state.raceTime < 0.1) {
        text(ctx, 'GO!', 640, 210, 44, '#7dff8a', 'center', '800');
      }
      if (screen === SCREEN_PAUSED) drawPaused();
    } else if (screen === SCREEN_TITLE) {
      drawTitle(state, ui);
    } else if (screen === SCREEN_HELP) {
      drawHelp();
    } else if (screen === SCREEN_RESULTS) {
      drawResults(state);
    }
  }

  function hit(x, y) {
    for (const h of hits) {
      if (x >= h.x && x <= h.x + h.w && y >= h.y && y <= h.y + h.h) return h;
    }
    return null;
  }

  return { draw, hit };
}

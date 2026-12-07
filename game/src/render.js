// Lapangan Senja — render: everything the eye sees, drawn in code.
// Evening sky, striped pitch, goals with nets, kit-coloured players,
// the scoreboard HUD, banners, confetti and the title / full-time screens.

import { VIEW, PITCH, COLORS, PLAYER, BALL } from './config.js';
import { clamp } from './random.js';
import { MID_X, MID_Y } from './world.js';
import { GOAL_TOP, GOAL_BOTTOM } from './physics.js';

function fmtClock(seconds) {
  const total = Math.max(0, Math.ceil(seconds));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawSky(ctx, world) {
  const g = ctx.createLinearGradient(0, 0, 0, PITCH.top);
  g.addColorStop(0, COLORS.skyTop);
  g.addColorStop(1, COLORS.skyBottom);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, VIEW.width, PITCH.top);
  // Low sun and a few early stars.
  ctx.fillStyle = '#ffd9a0';
  ctx.beginPath();
  ctx.arc(1080, 52, 26, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.7)';
  for (let i = 0; i < 14; i++) {
    const x = (i * 173) % VIEW.width;
    const y = (i * 47) % 46 + 6;
    ctx.fillRect(x, y, 2, 2);
  }
  // Floodlight glow.
  ctx.fillStyle = 'rgba(255,240,200,0.16)';
  ctx.beginPath();
  ctx.ellipse(180, PITCH.top, 260, 46, 0, 0, Math.PI * 2);
  ctx.ellipse(1100, PITCH.top, 260, 46, 0, 0, Math.PI * 2);
  ctx.fill();
}

function drawStands(ctx, world) {
  // Crowd ring: dots around the pitch that bounce when excited.
  ctx.fillStyle = COLORS.stand;
  ctx.fillRect(0, PITCH.top, VIEW.width, PITCH.bottom - PITCH.top);
  const excite = world.crowdExcite;
  for (let i = 0; i < 260; i++) {
    const side = i % 4;
    let x;
    let y;
    if (side === 0) {
      x = 18 + ((i * 37) % 60);
      y = PITCH.top + 14 + ((i * 53) % (PITCH.bottom - PITCH.top - 28));
    } else if (side === 1) {
      x = VIEW.width - 78 + ((i * 37) % 60);
      y = PITCH.top + 14 + ((i * 53) % (PITCH.bottom - PITCH.top - 28));
    } else if (side === 2) {
      x = PITCH.left + 20 + ((i * 41) % (PITCH.right - PITCH.left - 40));
      y = PITCH.top - 74 + ((i * 13) % 44);
    } else {
      x = PITCH.left + 20 + ((i * 41) % (PITCH.right - PITCH.left - 40));
      y = PITCH.bottom + 30 + ((i * 13) % 44);
    }
    const bounce = excite > 0.05 ? Math.abs(Math.sin(i * 1.7 + world.phaseTime * 9)) * excite * 7 : 0;
    ctx.fillStyle = i % 5 === 0 ? COLORS.crowdDot : i % 3 === 0 ? '#9db8e8' : '#d8d8d8';
    ctx.beginPath();
    ctx.arc(x, y - bounce, 3.4, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawPitch(ctx) {
  // Outer apron, then mown stripes.
  ctx.fillStyle = COLORS.pitchOuter;
  ctx.fillRect(PITCH.left - 14, PITCH.top - 14, PITCH.right - PITCH.left + 28, PITCH.bottom - PITCH.top + 28);
  const stripeW = (PITCH.right - PITCH.left) / 10;
  for (let i = 0; i < 10; i++) {
    ctx.fillStyle = i % 2 === 0 ? COLORS.pitchA : COLORS.pitchB;
    ctx.fillRect(PITCH.left + i * stripeW, PITCH.top, stripeW + 1, PITCH.bottom - PITCH.top);
  }
  ctx.strokeStyle = COLORS.pitchLine;
  ctx.lineWidth = 3;
  ctx.strokeRect(PITCH.left, PITCH.top, PITCH.right - PITCH.left, PITCH.bottom - PITCH.top);
  // Halfway line and centre circle.
  ctx.beginPath();
  ctx.moveTo(MID_X, PITCH.top);
  ctx.lineTo(MID_X, PITCH.bottom);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(MID_X, MID_Y, 92, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = COLORS.pitchLine;
  ctx.beginPath();
  ctx.arc(MID_X, MID_Y, 5, 0, Math.PI * 2);
  ctx.fill();
  // Penalty boxes.
  ctx.strokeRect(PITCH.left, MID_Y - 150, 150, 300);
  ctx.strokeRect(PITCH.right - 150, MID_Y - 150, 150, 300);
  ctx.strokeRect(PITCH.left, MID_Y - 78, 62, 156);
  ctx.strokeRect(PITCH.right - 62, MID_Y - 78, 62, 156);
  // Penalty spots.
  ctx.beginPath();
  ctx.arc(PITCH.left + 108, MID_Y, 4, 0, Math.PI * 2);
  ctx.arc(PITCH.right - 108, MID_Y, 4, 0, Math.PI * 2);
  ctx.fill();
  // Corner arcs.
  for (const [cx, cy, a0] of [
    [PITCH.left, PITCH.top, 0],
    [PITCH.right, PITCH.top, Math.PI / 2],
    [PITCH.right, PITCH.bottom, Math.PI],
    [PITCH.left, PITCH.bottom, -Math.PI / 2],
  ]) {
    ctx.beginPath();
    ctx.arc(cx, cy, 18, a0, a0 + Math.PI / 2);
    ctx.stroke();
  }
}

function drawGoals(ctx) {
  for (const side of [-1, 1]) {
    const gx = side < 0 ? PITCH.left : PITCH.right;
    const netX = side < 0 ? gx - PITCH.goalDepth : gx;
    // Net.
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    ctx.fillRect(netX, GOAL_TOP, PITCH.goalDepth, GOAL_BOTTOM - GOAL_TOP);
    ctx.strokeStyle = 'rgba(255,255,255,0.45)';
    ctx.lineWidth = 1;
    for (let y = GOAL_TOP; y <= GOAL_BOTTOM; y += 13) {
      ctx.beginPath();
      ctx.moveTo(netX, y);
      ctx.lineTo(netX + PITCH.goalDepth, y);
      ctx.stroke();
    }
    for (let x = netX; x <= netX + PITCH.goalDepth; x += 13) {
      ctx.beginPath();
      ctx.moveTo(x, GOAL_TOP);
      ctx.lineTo(x, GOAL_BOTTOM);
      ctx.stroke();
    }
    // Frame and posts.
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(gx, GOAL_TOP);
    ctx.lineTo(side < 0 ? gx - PITCH.goalDepth : gx + PITCH.goalDepth, GOAL_TOP);
    ctx.lineTo(side < 0 ? gx - PITCH.goalDepth : gx + PITCH.goalDepth, GOAL_BOTTOM);
    ctx.lineTo(gx, GOAL_BOTTOM);
    ctx.stroke();
    for (const py of [GOAL_TOP, GOAL_BOTTOM]) {
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(gx, py, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#e23b3b';
      ctx.beginPath();
      ctx.arc(gx, py, 3.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function drawPlayer(ctx, world, p) {
  const isControlled = world.controlledId === p.id;
  const main = p.team === 'merah' ? COLORS.merah : COLORS.biru;
  const dark = p.team === 'merah' ? COLORS.merahDark : COLORS.biruDark;
  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  ctx.beginPath();
  ctx.ellipse(p.x + 2, p.y + PLAYER.radius * 0.75, PLAYER.radius * 0.95, PLAYER.radius * 0.4, 0, 0, Math.PI * 2);
  ctx.fill();
  // Control ring under the human's player.
  if (isControlled && world.phase !== 'title') {
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(p.x, p.y, PLAYER.radius + 7, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(p.x, p.y - PLAYER.radius - 16);
    ctx.lineTo(p.x - 7, p.y - PLAYER.radius - 26);
    ctx.lineTo(p.x + 7, p.y - PLAYER.radius - 26);
    ctx.closePath();
    ctx.fill();
  }
  // Body: kit circle with a darker ring, head, facing tick.
  ctx.fillStyle = dark;
  ctx.beginPath();
  ctx.arc(p.x, p.y, PLAYER.radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = main;
  ctx.beginPath();
  ctx.arc(p.x, p.y, PLAYER.radius - 2.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = COLORS.skin;
  ctx.beginPath();
  ctx.arc(p.x + Math.cos(p.face) * 4, p.y + Math.sin(p.face) * 4, 6.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.9)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(p.x + Math.cos(p.face) * 8, p.y + Math.sin(p.face) * 8);
  ctx.lineTo(p.x + Math.cos(p.face) * 15, p.y + Math.sin(p.face) * 15);
  ctx.stroke();
  // Number, big enough to read at small size.
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 13px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(p.num), p.x, p.y + 0.5);
  // Tired players get a small sweat mark.
  if (p.stamina < PLAYER.tiredBelow) {
    ctx.fillStyle = '#9fd8ff';
    ctx.beginPath();
    ctx.arc(p.x - 12, p.y - 14, 3, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawBall(ctx, world) {
  const ball = world.ball;
  // Motion streak.
  if (ball.trail.length > 2 && Math.hypot(ball.vx, ball.vy) > 320) {
    ctx.strokeStyle = 'rgba(255,255,255,0.5)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(ball.trail[ball.trail.length - 1].x, ball.trail[ball.trail.length - 1].y);
    ctx.lineTo(ball.x, ball.y);
    ctx.stroke();
  }
  // Shadow stays on the grass; the ball rises above it.
  const lift = ball.z * 0.55;
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath();
  ctx.ellipse(ball.x + 2, ball.y + 6, 9, 4, 0, 0, Math.PI * 2);
  ctx.fill();
  const by = ball.y - lift;
  ctx.fillStyle = '#20242c';
  ctx.beginPath();
  ctx.arc(ball.x, by, BALL.radius + 1.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = COLORS.ball;
  ctx.beginPath();
  ctx.arc(ball.x, by, BALL.radius, 0, Math.PI * 2);
  ctx.fill();
  // Patches so the ball reads at speed.
  ctx.fillStyle = COLORS.ballPatch;
  ctx.beginPath();
  ctx.arc(ball.x - 3, by - 3, 2.6, 0, Math.PI * 2);
  ctx.arc(ball.x + 4, by + 2, 2.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.25)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(ball.x, by, BALL.radius, 0, Math.PI * 2);
  ctx.stroke();
}

function drawHud(ctx, world, input) {
  const w = 460;
  const h = 62;
  const x = (VIEW.width - w) / 2;
  const y = 10;
  ctx.fillStyle = COLORS.hudBg;
  roundRect(ctx, x, y, w, h, 12);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.25)';
  ctx.lineWidth = 1.5;
  roundRect(ctx, x, y, w, h, 12);
  ctx.stroke();

  ctx.textBaseline = 'middle';
  ctx.font = 'bold 24px system-ui, sans-serif';
  ctx.fillStyle = COLORS.merah;
  ctx.textAlign = 'right';
  ctx.fillText('MERAH', x + 118, y + 24);
  ctx.fillStyle = COLORS.biru;
  ctx.textAlign = 'left';
  ctx.fillText('BIRU', x + w - 118, y + 24);
  ctx.fillStyle = COLORS.hudText;
  ctx.textAlign = 'center';
  ctx.font = 'bold 30px system-ui, sans-serif';
  ctx.fillText(`${world.score.merah}  –  ${world.score.biru}`, x + w / 2, y + 24);

  ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.fillStyle = COLORS.hudAccent;
  const halfLabel = world.phase === 'fulltime' ? 'FULL TIME' : `BABAK ${world.half}`;
  ctx.fillText(`${fmtClock(world.clock)}   •   ${halfLabel}`, x + w / 2, y + 50);

  // Stamina bar for the controlled player, bottom-left.
  const me = world.players.find((p) => p.id === world.controlledId);
  if (me && world.phase !== 'title') {
    const bx = 24;
    const by = VIEW.height - 44;
    ctx.fillStyle = COLORS.hudBg;
    roundRect(ctx, bx - 8, by - 8, 238, 30, 8);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 12px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(`STAMINA  #${me.num}`, bx, by + 7);
    ctx.fillStyle = 'rgba(255,255,255,0.22)';
    roundRect(ctx, bx + 96, by, 124, 12, 6);
    ctx.fill();
    ctx.fillStyle = me.stamina < PLAYER.tiredBelow ? '#ff9d5c' : '#7ee787';
    roundRect(ctx, bx + 96, by, Math.max(8, 124 * (me.stamina / 100)), 12, 6);
    ctx.fill();
    // Shot charge bar appears above the stamina bar while Space is held.
    if (world.charging) {
      ctx.fillStyle = COLORS.hudBg;
      roundRect(ctx, bx - 8, by - 40, 238, 24, 8);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.fillText('TEMBAKAN', bx, by - 28);
      ctx.fillStyle = 'rgba(255,255,255,0.22)';
      roundRect(ctx, bx + 96, by - 32, 124, 12, 6);
      ctx.fill();
      ctx.fillStyle = world.charge > 0.75 ? '#ff5c5c' : COLORS.hudAccent;
      roundRect(ctx, bx + 96, by - 32, Math.max(8, 124 * world.charge), 12, 6);
      ctx.fill();
    }
  }

  // Controls hint, bottom-right.
  ctx.fillStyle = COLORS.hudBg;
  roundRect(ctx, VIEW.width - 330, VIEW.height - 44, 306, 30, 8);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.font = '12px system-ui, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText('WASD gerak • Klik = umpan • Spasi = tembak • Shift = sprint', VIEW.width - 36, VIEW.height - 29);
}

function drawBanner(ctx, world) {
  if (!world.message || world.messageTime <= 0) return;
  const alpha = clamp(world.messageTime / 0.6, 0, 1);
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.font = 'bold 64px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = 10;
  ctx.strokeStyle = 'rgba(0,0,0,0.55)';
  ctx.strokeText(world.message, VIEW.width / 2, 250);
  ctx.fillStyle = COLORS.banner;
  ctx.fillText(world.message, VIEW.width / 2, 250);
  ctx.restore();
}

function drawConfetti(ctx, world) {
  for (const c of world.confetti) {
    ctx.save();
    ctx.translate(c.x, c.y);
    ctx.rotate(c.rot);
    ctx.fillStyle = c.color;
    ctx.fillRect(-4, -2.5, 8, 5);
    ctx.restore();
  }
}

function drawFloaters(ctx, world) {
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (const f of world.floaters) {
    ctx.globalAlpha = clamp(f.life / 0.8, 0, 1);
    ctx.font = 'bold 22px system-ui, sans-serif';
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, f.x, f.y);
  }
  ctx.globalAlpha = 1;
}

function drawTitle(ctx, world) {
  ctx.fillStyle = 'rgba(8,10,20,0.62)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = COLORS.banner;
  ctx.font = 'bold 84px system-ui, sans-serif';
  ctx.fillText('LAPANGAN SENJA', VIEW.width / 2, 240);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 26px system-ui, sans-serif';
  ctx.fillText('Street Soccer  •  5 lawan 5 di lapangan kampung', VIEW.width / 2, 306);
  ctx.font = '20px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(255,255,255,0.88)';
  const lines = [
    'Kamu main sebagai MERAH. Pemain terdekat bola ikut perintahmu otomatis.',
    'WASD / panah — gerak      Klik mouse — umpan (Shift+klik = terobosan)',
    'Tahan Spasi — tembak (makin lama makin keras & bola naik)      Shift — sprint',
    'P — jeda      R — ulang      M — bisu',
    'Dua babak @ 90 detik. Menang di akhir waktu, atau balas dendam kalau seri.',
  ];
  lines.forEach((line, i) => ctx.fillText(line, VIEW.width / 2, 380 + i * 34));
  const pulse = 0.65 + 0.35 * Math.sin(world.phaseTime * 4);
  ctx.globalAlpha = pulse;
  ctx.font = 'bold 26px system-ui, sans-serif';
  ctx.fillStyle = '#ffffff';
  ctx.fillText('Tekan tombol apa saja / klik untuk mulai', VIEW.width / 2, 610);
  ctx.globalAlpha = 1;
}

function drawFulltime(ctx, world) {
  ctx.fillStyle = 'rgba(8,10,20,0.66)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  const w = 560;
  const h = 300;
  const x = (VIEW.width - w) / 2;
  const y = (VIEW.height - h) / 2 - 20;
  ctx.fillStyle = '#141a2a';
  roundRect(ctx, x, y, w, h, 18);
  ctx.fill();
  ctx.strokeStyle = COLORS.hudAccent;
  ctx.lineWidth = 2;
  roundRect(ctx, x, y, w, h, 18);
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = COLORS.hudAccent;
  ctx.font = 'bold 30px system-ui, sans-serif';
  ctx.fillText('FULL TIME', VIEW.width / 2, y + 44);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 56px system-ui, sans-serif';
  ctx.fillText(`MERAH ${world.score.merah} – ${world.score.biru} BIRU`, VIEW.width / 2, y + 116);
  const result =
    world.score.merah > world.score.biru
      ? 'MERAH MENANG!'
      : world.score.biru > world.score.merah
        ? 'BIRU MENANG.'
        : 'SERI — Draw.';
  const flavor =
    world.score.merah > world.score.biru
      ? 'Lapangan ini milikmu malam ini.'
      : world.score.biru > world.score.merah
        ? 'Balas dendam di laga berikut.'
        : 'Rematch?';
  ctx.font = 'bold 24px system-ui, sans-serif';
  ctx.fillStyle = '#ffffff';
  ctx.fillText(result, VIEW.width / 2, y + 168);
  ctx.font = '18px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.fillText(flavor, VIEW.width / 2, y + 200);
  const pulse = 0.65 + 0.35 * Math.sin(world.phaseTime * 4);
  ctx.globalAlpha = pulse;
  ctx.font = '20px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  ctx.fillText('Tekan R untuk main lagi', VIEW.width / 2, y + 238);
  ctx.globalAlpha = 1;
}

function drawPaused(ctx) {
  ctx.fillStyle = 'rgba(8,10,20,0.55)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 52px system-ui, sans-serif';
  ctx.fillText('JEDA  —  PAUSED', VIEW.width / 2, VIEW.height / 2 - 10);
  ctx.font = '20px system-ui, sans-serif';
  ctx.fillText('Tekan P untuk lanjut', VIEW.width / 2, VIEW.height / 2 + 40);
}

/** Draw one frame of the game. */
export function render(ctx, world, input) {
  ctx.clearRect(0, 0, VIEW.width, VIEW.height);
  drawSky(ctx, world);
  drawStands(ctx, world);
  drawPitch(ctx);
  drawGoals(ctx);
  // Players, sorted so lower ones draw over higher ones.
  const sorted = [...world.players].sort((a, b) => a.y - b.y);
  for (const p of sorted) drawPlayer(ctx, world, p);
  drawBall(ctx, world);
  drawConfetti(ctx, world);
  drawFloaters(ctx, world);
  drawHud(ctx, world, input);
  drawBanner(ctx, world);
  if (world.phase === 'title') drawTitle(ctx, world);
  if (world.phase === 'fulltime') drawFulltime(ctx, world);
  if (world.phase === 'paused') drawPaused(ctx);
}

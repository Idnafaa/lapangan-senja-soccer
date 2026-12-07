// Lapangan Senja — screenshot staging (?shot=start|play|goal|end).
// Each shot builds one frozen, readable scene with a seeded layout, so the
// four screenshots are deterministic: same seed, same picture.

import { PITCH, MATCH, COLORS } from './config.js';
import { makeRng, range, pick } from './random.js';
import { MID_X, MID_Y, resetKickoff, teamPlayers } from './world.js';
import { clampToPitch } from './world.js';

function scatterMidfield(world, rng, withBall) {
  // Spread both teams across the pitch for a lively mid-match frame.
  const spots = [
    [300, 250], [330, 540], [520, 330], [560, 470], [700, 400],
    [940, 260], [900, 540], [760, 330], [720, 480], [1080, 400],
  ];
  const merah = teamPlayers(world, 'merah');
  const biru = teamPlayers(world, 'biru');
  for (let i = 0; i < 5; i++) {
    merah[i].x = spots[i][0] + range(rng, -30, 30);
    merah[i].y = spots[i][1] + range(rng, -30, 30);
    merah[i].homeX = merah[i].x;
    merah[i].homeY = merah[i].y;
    biru[i].x = spots[i + 5][0] + range(rng, -30, 30);
    biru[i].y = spots[i + 5][1] + range(rng, -30, 30);
    biru[i].homeX = biru[i].x;
    biru[i].homeY = biru[i].y;
  }
  // Keepers stay home on their lines.
  merah[0].x = PITCH.left + 16;
  merah[0].y = MID_Y + 10;
  biru[0].x = PITCH.right - 16;
  biru[0].y = MID_Y - 12;
  if (withBall) {
    const carrier = merah[4];
    world.ball.owner = carrier.id;
    world.ball.x = carrier.x + 20;
    world.ball.y = carrier.y + 6;
    world.ball.vx = 260;
    world.ball.vy = -60;
    world.ball.trail = [
      { x: carrier.x - 10, y: carrier.y + 12 },
      { x: carrier.x - 40, y: carrier.y + 18 },
      { x: carrier.x - 70, y: carrier.y + 24 },
      { x: carrier.x - 100, y: carrier.y + 30 },
    ];
    world.controlledId = carrier.id;
  }
}

function burstConfetti(world, rng, x, y) {
  world.confetti = [];
  for (let i = 0; i < 130; i++) {
    world.confetti.push({
      x: x + range(rng, -260, 260),
      y: y + range(rng, -170, 170),
      vx: range(rng, -40, 40),
      vy: range(rng, 12, 70),
      rot: range(rng, 0, Math.PI * 2),
      color: pick(rng, COLORS.confetti),
    });
  }
}

/**
 * Stage one screenshot scene. Returns the shot name, or null when the URL
 * asks for no shot (normal play). The world is left frozen: the main loop
 * renders it once and does not advance the clock.
 */
export function applyShot(world, query) {
  const shot = query.get('shot');
  if (!shot) return null;
  const seed = Number(query.get('seed') ?? 1) || 1;
  const rng = makeRng(seed * 7919 + shot.length * 131);
  world.rng = rng;

  if (shot === 'start') {
    // Kickoff: both teams lined up, ball on the centre spot, 0–0, 03:00.
    resetKickoff(world, 'merah');
    world.phase = 'kickoff';
    world.phaseTime = 0;
    world.clock = MATCH.totalSeconds;
    world.half = 1;
    world.score = { merah: 0, biru: 0 };
    world.message = 'KICK OFF!';
    world.messageTime = 99;
    return 'start';
  }

  if (shot === 'play') {
    // Mid-match: Merah lead 1–0, second half, ball being dribbled up.
    resetKickoff(world, 'merah');
    scatterMidfield(world, rng, true);
    world.phase = 'play';
    world.clock = 97;
    world.half = 2;
    world.score = { merah: 1, biru: 0 };
    world.message = '';
    world.messageTime = 0;
    const me = world.players.find((p) => p.id === world.controlledId);
    if (me) me.stamina = 72;
    return 'play';
  }

  if (shot === 'goal') {
    // Celebration: Merah just scored, 2–0, confetti and the GOOOL banner.
    resetKickoff(world, 'merah');
    scatterMidfield(world, rng, false);
    world.ball.owner = null;
    world.ball.x = PITCH.right - 14;
    world.ball.y = MID_Y + 12;
    world.ball.z = 0;
    world.ball.vx = 0;
    world.ball.vy = 0;
    world.ball.trail = [];
    world.phase = 'goal';
    world.phaseTime = 1.2;
    world.clock = 52;
    world.half = 2;
    world.score = { merah: 2, biru: 0 };
    world.lastScorer = 'merah';
    world.crowdExcite = 1;
    world.message = 'GOOOL!  MERAH!';
    world.messageTime = 99;
    burstConfetti(world, rng, PITCH.right - 190, MID_Y);
    world.floaters = [{ text: '+1  MERAH', x: MID_X, y: 320, life: 2, color: '#ffd166' }];
    return 'goal';
  }

  if (shot === 'end') {
    // Full time: Merah win 2–1, result panel and restart prompt.
    resetKickoff(world, 'merah');
    scatterMidfield(world, rng, false);
    world.ball.x = MID_X;
    world.ball.y = MID_Y;
    world.phase = 'fulltime';
    world.phaseTime = 0.5;
    world.clock = 0;
    world.half = 2;
    world.score = { merah: 2, biru: 1 };
    world.message = '';
    world.messageTime = 0;
    return 'end';
  }

  return null;
}

export { clampToPitch };

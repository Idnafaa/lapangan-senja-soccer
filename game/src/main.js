// Lapangan Senja — main: the game loop and the match state machine.
// Owns the phases (title → kickoff → play → goal → halftime → full time),
// the human's controls, goals, and the clock. AI, physics and drawing
// live in their own files; this one only conducts them.

import { VIEW, MATCH, PLAYER, PASS, SHOOT } from './config.js';
import { clamp, dist, angleTo, range } from './random.js';
import {
  createWorld,
  startMatch,
  resetKickoff,
  controlledPlayer,
  teamPlayers,
  attackGoalCentre,
} from './world.js';
import { createInput, moveDirection, clearPressed } from './input.js';
import { stepBall, carryBall, kickBall, tryTrap, looseBall } from './physics.js';
import { updateAiPlayer, updateControlled, moveToward, drainStamina, playerSpeed } from './ai.js';
import { render } from './render.js';
import {
  createAudio,
  unlockAudio,
  playKick,
  playWhistle,
  playGoalCheer,
  playTick,
  setCrowd,
  toggleMute,
} from './audio.js';
import { applyShot } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const params = new URLSearchParams(window.location.search);
const seed = Number(params.get('seed') ?? 1) || 1;

const world = createWorld(seed);
const input = createInput(canvas);
const audio = createAudio();
const shot = applyShot(world, params);
// Screenshot mode: stage the scene and paint it once, frozen.
const shotMode = shot !== null;

// Fixed-step simulation: the game advances in 1/60 s steps so it runs at
// real speed even when the browser paints slowly (software rendering).
const STEP = 1 / 60;
let lastTime = performance.now();
let accumulator = 0;

/** Confetti pieces rain down during a celebration. */
function spawnConfetti(x, y) {
  for (let i = 0; i < 130; i++) {
    world.confetti.push({
      x: x + range(world.rng, -240, 240),
      y: y + range(world.rng, -160, 160),
      vx: range(world.rng, -40, 40),
      vy: range(world.rng, 12, 70),
      rot: range(world.rng, 0, Math.PI * 2),
      color: world.rng() < 0.2 ? '#ffd166' : ['#e23b3b', '#3b82e2', '#7ee787', '#ff8fd1', '#ffffff'][Math.floor(world.rng() * 5)],
    });
  }
}

/** A goal was scored: banner, crowd, confetti, whistle, scoreboard. */
function onGoal(scoringTeam, goalX) {
  world.score[scoringTeam] += 1;
  world.lastScorer = scoringTeam;
  world.phase = 'goal';
  world.phaseTime = 0;
  world.message = scoringTeam === 'merah' ? 'GOOOL!  MERAH!' : 'GOOL!  BIRU MENANGKAN BOLA';
  world.messageTime = MATCH.goalCelebrateSeconds;
  world.crowdExcite = 1;
  spawnConfetti(goalX, 400);
  world.floaters.push({ text: `+1  ${scoringTeam === 'merah' ? 'MERAH' : 'BIRU'}`, x: 640, y: 320, life: 2, color: '#ffd166' });
  playGoalCheer(audio);
  playWhistle(audio, 1);
}

/** The match clock hits zero: full-time screen and whistle. */
function onFullTime() {
  world.phase = 'fulltime';
  world.phaseTime = 0;
  world.message = '';
  world.messageTime = 0;
  playWhistle(audio, 2);
}

/** Pass toward the click: the best-aligned teammate, or a loose ball. */
function doPass(through) {
  const me = controlledPlayer(world);
  if (world.ball.owner !== me.id) return;
  const mates = teamPlayers(world, 'merah').filter((p) => p.role !== 'GK' && p.id !== me.id);
  const clickAngle = angleTo(me.x, me.y, input.mouseX, input.mouseY);
  let best = null;
  let bestScore = -Infinity;
  for (const mate of mates) {
    const toMate = angleTo(me.x, me.y, mate.x, mate.y);
    let diff = Math.abs(toMate - clickAngle);
    if (diff > Math.PI) diff = 2 * Math.PI - diff;
    if (diff > 1.1) continue;
    const forward = (mate.x - me.x) * 1;
    const score = (1 - diff) * 100 + forward * 0.15;
    if (score > bestScore) {
      bestScore = score;
      best = mate;
    }
  }
  if (best) {
    const lead = through ? PASS.throughLead : 30;
    const tx = best.x + (through ? attackGoalCentre('merah').x - best.x > 0 ? lead : -lead : 0);
    const ty = best.y;
    const d = dist(me.x, me.y, tx, ty);
    const speed = clamp(PASS.minSpeed + d * 0.9, PASS.minSpeed, PASS.maxSpeed);
    kickBall(world.ball, angleTo(me.x, me.y, tx, ty), speed, 0, me.id);
    looseBall(world);
    world.controlledId = best.id;
  } else {
    // No mate in that direction: knock it toward the click point.
    const d = dist(me.x, me.y, input.mouseX, input.mouseY);
    const speed = clamp(PASS.minSpeed + d * 0.7, PASS.minSpeed, PASS.maxSpeed);
    kickBall(world.ball, clickAngle, speed, 0, me.id);
    looseBall(world);
  }
  playKick(audio, false);
}

/** Release a charged shot toward the enemy goal. */
function doShoot() {
  const me = controlledPlayer(world);
  if (world.ball.owner !== me.id || world.charge <= 0) return;
  const goal = attackGoalCentre('merah');
  const aimY = goal.y + range(world.rng, -52, 52) * (1 - world.charge * 0.6);
  const aim = angleTo(me.x, me.y, goal.x, aimY) + range(world.rng, -SHOOT.spread, SHOOT.spread) * (1 - world.charge);
  let power = SHOOT.minSpeed + (SHOOT.maxSpeed - SHOOT.minSpeed) * world.charge;
  if (me.stamina < PLAYER.tiredBelow) power *= PLAYER.tiredShot;
  kickBall(world.ball, aim, power, SHOOT.maxRise * world.charge, me.id);
  looseBall(world);
  playKick(audio, world.charge > 0.7);
  world.charge = 0;
  world.charging = false;
}

/** Drive the human's player: move, sprint, pass, charge and shoot. */
function updateHuman(dt) {
  const me = controlledPlayer(world);
  const dir = moveDirection(input);
  const sprinting = input.held.sprint && me.stamina > 0 && dir !== null;
  if (dir) {
    const speed = playerSpeed(world, me, sprinting);
    me.x += dir.x * speed * dt;
    me.y += dir.y * speed * dt;
    me.face = Math.atan2(dir.y, dir.x);
    const clamped = { x: clamp(me.x, 96 + 16, 1184 - 16), y: clamp(me.y, 108 + 16, 692 - 16) };
    me.x = clamped.x;
    me.y = clamped.y;
    drainStamina(me, sprinting, dt, true);
    if (world.ball.owner === me.id) carryBall(world, me);
  } else {
    drainStamina(me, false, dt, false);
    if (world.ball.owner === me.id) carryBall(world, me);
  }

  // Passes: one click, one pass.
  while (input.clicks.length > 0) {
    const click = input.clicks.shift();
    input.mouseX = click.x;
    input.mouseY = click.y;
    doPass(click.through);
  }

  // Shooting: hold Space to charge, release to strike. Losing the ball
  // (tackle, pass) cancels a charge instead of leaving it stuck.
  if (world.ball.owner !== me.id) {
    world.charge = 0;
    world.charging = false;
  } else if (input.held.shoot) {
    if (!world.charging) world.charging = true;
    world.charge = clamp(world.charge + dt / SHOOT.chargeSeconds, 0, 1);
  } else if (world.charging) {
    doShoot();
  }
}

/** One simulation step while the match is live. */
function updatePlay(dt) {
  world.phaseTime += dt;
  world.clock -= dt;
  world.crowdExcite = Math.max(0, world.crowdExcite - dt * 0.25);
  if (world.messageTime > 0) world.messageTime -= dt;

  // Half-time whistle at 1:30 left.
  if (world.half === 1 && world.clock <= MATCH.halfSeconds) {
    world.half = 2;
    world.phase = 'halftime';
    world.phaseTime = 0;
    world.message = 'BABAK KEDUA';
    world.messageTime = MATCH.halftimeSeconds;
    playWhistle(audio, 1);
    return;
  }
  if (world.clock <= 0) {
    world.clock = 0;
    onFullTime();
    return;
  }

  updateControlled(world);
  updateHuman(dt);

  // Everyone else thinks.
  for (const p of world.players) {
    if (p.id === world.controlledId) continue;
    updateAiPlayer(world, p, dt);
    if (world.ball.owner === p.id) carryBall(world, p);
  }

  // The ball rolls, bounces and sometimes finds the net.
  const goal = stepBall(world, dt, () => playTick(audio));
  if (goal === 'merah-goal') onGoal('merah', 1184);
  else if (goal === 'biru-goal') onGoal('biru', 96);

  // A loose ball near a player is trapped.
  if (!world.ball.owner && goal === null) {
    const trapper = tryTrap(world);
    if (trapper) {
      playTick(audio);
      if (trapper.team === 'merah' && trapper.role !== 'GK') world.controlledId = trapper.id;
    }
  }

  // Confetti and floaters drift.
  for (const c of world.confetti) {
    c.x += c.vx * dt;
    c.y += c.vy * dt;
    c.rot += dt * 2;
  }
  world.confetti = world.confetti.filter((c) => c.y < 820);
  for (const f of world.floaters) {
    f.y -= 26 * dt;
    f.life -= dt;
  }
  world.floaters = world.floaters.filter((f) => f.life > 0);
  setCrowd(audio, world.crowdExcite);
}

/** One fixed simulation step: read global keys, advance the phase. */
function stepGame(dt, anyPressed, hadClick) {
  switch (world.phase) {
    case 'title': {
      world.phaseTime += dt;
      if (anyPressed || hadClick) {
        input.clicks.length = 0;
        startMatch(world);
        playWhistle(audio, 1);
      }
      // Idle attract mode: the ball sits on the spot, teams in formation.
      break;
    }
    case 'kickoff': {
      world.phaseTime += dt;
      if (world.messageTime > 0) world.messageTime -= dt;
      if (world.phaseTime >= MATCH.kickoffSeconds) {
        world.phase = 'play';
        world.phaseTime = 0;
        world.message = '';
      }
      break;
    }
    case 'play': {
      updatePlay(dt);
      break;
    }
    case 'goal': {
      world.phaseTime += dt;
      if (world.messageTime > 0) world.messageTime -= dt;
      world.crowdExcite = Math.max(0, world.crowdExcite - dt * 0.2);
      for (const c of world.confetti) {
        c.x += c.vx * dt;
        c.y += c.vy * dt;
        c.rot += dt * 2;
      }
      world.confetti = world.confetti.filter((c) => c.y < 820);
      if (world.phaseTime >= MATCH.goalCelebrateSeconds) {
        const conceded = world.lastScorer === 'merah' ? 'biru' : 'merah';
        resetKickoff(world, conceded);
        world.phase = 'kickoff';
        world.phaseTime = 0;
        world.message = 'KICK OFF!';
        world.messageTime = MATCH.kickoffSeconds;
      }
      break;
    }
    case 'halftime': {
      world.phaseTime += dt;
      if (world.messageTime > 0) world.messageTime -= dt;
      if (world.phaseTime >= MATCH.halftimeSeconds) {
        resetKickoff(world, 'biru');
        world.phase = 'kickoff';
        world.phaseTime = 0;
        world.message = 'KICK OFF — BABAK 2';
        world.messageTime = MATCH.kickoffSeconds;
      }
      break;
    }
    case 'fulltime': {
      world.phaseTime += dt;
      break;
    }
    case 'paused': {
      break;
    }
    default:
      break;
  }
}

/** One animation frame: global keys once, then fixed steps, then draw. */
function frame(now) {
  const rawDt = Math.min((now - lastTime) / 1000, 0.25);
  lastTime = now;

  if (input.pressed.mute) {
    const muted = toggleMute(audio);
    world.floaters.push({ text: muted ? 'SUARA MATI' : 'SUARA NYALA', x: 640, y: 120, life: 1.2, color: '#ffffff' });
  }
  if (input.pressed.restart && world.phase !== 'title') {
    startMatch(world);
    playWhistle(audio, 1);
  }
  if (input.pressed.pause && (world.phase === 'play' || world.phase === 'paused')) {
    if (world.phase === 'play') {
      world.phaseBeforePause = 'play';
      world.phase = 'paused';
    } else {
      world.phase = world.phaseBeforePause;
    }
  }
  if (input.pressed.any) unlockAudio(audio);
  // Read the edge presses before clearing them: the title screen needs them.
  const anyPressed = input.pressed.any;
  const hadClick = input.clicks.length > 0;
  clearPressed(input);

  accumulator += rawDt;
  let steps = 0;
  // One bad step must never kill the game: log it and keep the loop alive.
  try {
    while (accumulator >= STEP && steps < 6) {
      stepGame(STEP, anyPressed && steps === 0, hadClick && steps === 0);
      accumulator -= STEP;
      steps++;
    }
  } catch (err) {
    console.error('Lapangan Senja step error:', err);
    accumulator = 0;
  }
  if (steps === 6) accumulator = 0;

  try {
    render(ctx, world, input);
  } catch (err) {
    console.error('Lapangan Senja render error:', err);
  }
  if (!shotMode) requestAnimationFrame(frame);
}

if (shotMode) {
  // Frozen scene: paint once so the screenshot is deterministic.
  render(ctx, world, input);
} else {
  requestAnimationFrame(frame);
}

// Expose the world for debugging and for the play-test driver.
window.__lapanganSenja = { world, input };

// Lapangan Senja — brains: pressing, marking, runs and keepers.
// Every player except the human-controlled one is driven here. The AI is
// deliberately simple and readable: chase, mark, support, dive.

import { PITCH, PLAYER, PASS, SHOOT } from './config.js';
import { clamp, dist, angleTo, range } from './random.js';
import {
  teamPlayers,
  keeperOf,
  clampToPitch,
  attackGoalCentre,
  defendGoalCentre,
  controlledPlayer,
} from './world.js';
import { kickBall, looseBall } from './physics.js';

/** Speed of one player right now (sprint, tiredness, second-half ramp). */
export function playerSpeed(world, p, sprinting) {
  let speed = PLAYER.baseSpeed;
  if (p.team === 'biru' && world.half === 2) speed *= 1.08;
  if (p.stamina < PLAYER.tiredBelow) speed *= PLAYER.tiredSpeed;
  if (sprinting && p.stamina > 0) speed *= PLAYER.sprintMultiplier;
  return speed;
}

/** Walk a player toward a target point at its current speed. */
export function moveToward(world, p, tx, ty, dt, sprinting = false) {
  const speed = playerSpeed(world, p, sprinting);
  const d = dist(p.x, p.y, tx, ty);
  if (d < 2) return;
  const step = Math.min(d, speed * dt);
  p.x += ((tx - p.x) / d) * step;
  p.y += ((ty - p.y) / d) * step;
  p.face = Math.atan2(ty - p.y, tx - p.x);
  const clamped = clampToPitch(p.x, p.y);
  p.x = clamped.x;
  p.y = clamped.y;
  drainStamina(p, sprinting, dt, true);
}

/** Sprint drains stamina, everything else slowly restores it. */
export function drainStamina(p, sprinting, dt, moving) {
  if (sprinting && p.stamina > 0) {
    p.stamina = Math.max(0, p.stamina - PLAYER.sprintDrain * dt);
  } else {
    p.stamina = Math.min(100, p.stamina + (moving ? PLAYER.regenMoving : PLAYER.regenIdle) * dt);
  }
}

/** Where a player stands when his team has the ball: spread out, offer lanes. */
function supportSpot(world, p) {
  const goal = attackGoalCentre(p.team);
  const ball = world.ball;
  // Push up the pitch as the ball advances; wingers stay wide.
  const push = clamp((ball.x - (PITCH.left + PITCH.right) / 2) / 500, -1, 1) * 130;
  const lane = p.num % 2 === 0 ? -1 : 1;
  const tx = clamp(p.homeX + push * 0.9 + (p.role === 'FW' ? 90 : 0), PITCH.left + 40, PITCH.right - 40);
  const ty = clamp(p.homeY + lane * 60 + (ball.y - 400) * 0.12, PITCH.top + 40, PITCH.bottom - 40);
  return { x: tx, y: ty, goal };
}

/** Where a player stands when the other team has the ball: goal-side. */
function defendSpot(world, p) {
  const ball = world.ball;
  const ownGoal = defendGoalCentre(p.team);
  // Stay between the ball and our own goal, a little behind the ball.
  const t = 0.32;
  const tx = clamp(ball.x + (ownGoal.x - ball.x) * t, PITCH.left + 40, PITCH.right - 40);
  const ty = clamp(ball.y + (ownGoal.y - ball.y) * t + (p.homeY - 400) * 0.35, PITCH.top + 40, PITCH.bottom - 40);
  return { x: tx, y: ty };
}

/** Keeper positioning: on the line, shuffling with the ball, diving at shots. */
function keeperBrain(world, keeper, dt) {
  const ball = world.ball;
  const ownGoal = defendGoalCentre(keeper.team);
  const ballSpeed = Math.hypot(ball.vx, ball.vy);
  const ballComing = ball.owner !== keeper.team && ballSpeed > 260;
  // Danger: ball flying toward our goal.
  const toGoal = Math.atan2(ownGoal.y - ball.y, ownGoal.x - ball.x);
  const ballAngle = Math.atan2(ball.vy, ball.vx);
  let angleDiff = Math.abs(ballAngle - toGoal);
  if (angleDiff > Math.PI) angleDiff = 2 * Math.PI - angleDiff;
  // Keepers react late and guess the height: they only dive once the ball
  // is close, and their intercept point is off by a random margin — so a
  // hard, well-placed shot beats them.
  const threatening =
    ballComing && angleDiff < 0.5 && dist(ball.x, ball.y, ownGoal.x, ownGoal.y) < 320;

  if (threatening) {
    // Dive: run to where the ball will cross our line, guessed imperfectly.
    const t = ball.vx !== 0 ? (ownGoal.x - ball.x) / ball.vx : 0;
    const meetY = clamp(ball.y + ball.vy * Math.max(0, t) + range(world.rng, -55, 55), PITCH.top + 30, PITCH.bottom - 30);
    moveToward(world, keeper, ownGoal.x + (keeper.team === 'merah' ? 14 : -14), meetY, dt, false);
    return;
  }
  // Shuffle along the goal line, tracking the ball's height on the pitch.
  const lineX = ownGoal.x + (keeper.team === 'merah' ? 16 : -16);
  const trackY = clamp(400 + (ball.y - 400) * 0.45, PITCH.top + 60, PITCH.bottom - 60);
  moveToward(world, keeper, lineX, trackY, dt, false);
}

/** An AI outfield player with the ball: dribble up, pass, or shoot. */
function carrierBrain(world, p, dt, rng) {
  const ball = world.ball;
  const goal = attackGoalCentre(p.team);
  const goalDist = dist(p.x, p.y, goal.x, goal.y);
  const mates = teamPlayers(world, p.team).filter((m) => m.role !== 'GK' && m.id !== p.id);

  // Close enough and with a lane: shoot. AI shoots less from far out.
  const shootChance = goalDist < 300 ? 0.9 : goalDist < 430 ? 0.45 : 0.08;
  if (goalDist < 470 && rng() < shootChance * dt * 2.2) {
    const charge = clamp(1 - goalDist / 700, 0.35, 1);
    let power = SHOOT.minSpeed + (SHOOT.maxSpeed - SHOOT.minSpeed) * charge;
    if (p.stamina < PLAYER.tiredBelow) power *= PLAYER.tiredShot;
    const aim = angleTo(p.x, p.y, goal.x, goal.y + range(rng, -46, 46));
    kickBall(ball, aim, power, SHOOT.maxRise * charge, p.id);
    looseBall(world);
    return;
  }

  // A mate is open up the pitch: pass to the best lane.
  if (rng() < dt * 0.9) {
    let best = null;
    let bestScore = 0;
    for (const mate of mates) {
      const forward = (mate.x - p.x) * (p.team === 'merah' ? 1 : -1);
      if (forward < 20) continue;
      const nearestFoe = Math.min(...teamPlayers(world, p.team === 'merah' ? 'biru' : 'merah').map((f) => dist(mate.x, mate.y, f.x, f.y)));
      const score = forward * 0.6 + nearestFoe;
      if (score > bestScore) {
        bestScore = score;
        best = mate;
      }
    }
    if (best) {
      const passDist = dist(p.x, p.y, best.x, best.y);
      const speed = clamp(PASS.minSpeed + passDist * 0.9, PASS.minSpeed, PASS.maxSpeed);
      kickBall(ball, angleTo(p.x, p.y, best.x, best.y), speed, 0, p.id);
      looseBall(world);
      return;
    }
  }

  // Otherwise dribble toward the goal, veering away from the nearest foe.
  const foes = teamPlayers(world, p.team === 'merah' ? 'biru' : 'merah');
  let nearestFoe = null;
  let nearestD = Infinity;
  for (const foe of foes) {
    const d = dist(p.x, p.y, foe.x, foe.y);
    if (d < nearestD) {
      nearestD = d;
      nearestFoe = foe;
    }
  }
  let tx = goal.x;
  let ty = goal.y + (p.y > 400 ? -70 : 70);
  if (nearestFoe && nearestD < 90) {
    // Sidestep the presser.
    const away = angleTo(nearestFoe.x, nearestFoe.y, p.x, p.y);
    tx = p.x + Math.cos(away) * 120;
    ty = p.y + Math.sin(away) * 120;
  }
  moveToward(world, p, tx, ty, dt, false);
}

/** One AI frame for a single player. */
export function updateAiPlayer(world, p, dt) {
  const ball = world.ball;
  const rng = world.rng;
  if (p.touchCooldown > 0) p.touchCooldown -= dt;

  if (p.role === 'GK') {
    keeperBrain(world, p, dt);
    return;
  }

  const hasBall = ball.owner === p.id;
  const ourBall = ball.owner && world.players.find((q) => q.id === ball.owner)?.team === p.team;

  if (hasBall) {
    carrierBrain(world, p, dt, rng);
    return;
  }

  if (!ball.owner) {
    // Loose ball: the closest player of each team chases it.
    const myTeam = teamPlayers(world, p.team);
    const closest = myTeam.reduce((a, b) => (dist(a.x, a.y, ball.x, ball.y) < dist(b.x, b.y, ball.x, ball.y) ? a : b));
    if (closest.id === p.id) {
      moveToward(world, p, ball.x, ball.y, dt, true);
    } else {
      const spot = ourBall ? supportSpot(world, p) : defendSpot(world, p);
      moveToward(world, p, spot.x, spot.y, dt, false);
    }
    return;
  }

  if (ourBall) {
    const spot = supportSpot(world, p);
    moveToward(world, p, spot.x, spot.y, dt, false);
    return;
  }

  // Defending: the nearest outfield player presses the carrier, rest hold shape.
  const carrier = world.players.find((q) => q.id === ball.owner);
  const myTeam = teamPlayers(world, p.team).filter((q) => q.role !== 'GK');
  const presser = myTeam.reduce((a, b) => (dist(a.x, a.y, ball.x, ball.y) < dist(b.x, b.y, ball.x, ball.y) ? a : b));
  if (presser.id === p.id) {
    moveToward(world, p, carrier.x, carrier.y, dt, true);
    // Glued to the carrier long enough: poke the ball loose.
    if (dist(p.x, p.y, carrier.x, carrier.y) < PLAYER.tackleRadius) {
      p.pressTime += dt;
      if (p.pressTime > PLAYER.tackleSeconds) {
        p.pressTime = 0;
        const away = angleTo(carrier.x, carrier.y, p.x, p.y) + range(rng, -0.7, 0.7);
        kickBall(ball, away, 260, 0, p.id);
        looseBall(world);
      }
    } else {
      p.pressTime = 0;
    }
  } else {
    const spot = defendSpot(world, p);
    moveToward(world, p, spot.x, spot.y, dt, false);
  }
}

/**
 * Pick who the human drives: the nearest Merah outfield player to the ball,
 * with a little stickiness so control does not flicker every frame.
 */
export function updateControlled(world) {
  const ball = world.ball;
  const current = controlledPlayer(world);
  const candidates = teamPlayers(world, 'merah').filter((p) => p.role !== 'GK');
  let best = current;
  let bestD = dist(current.x, current.y, ball.x, ball.y);
  for (const p of candidates) {
    const d = dist(p.x, p.y, ball.x, ball.y);
    if (d < bestD - 26) {
      bestD = d;
      best = p;
    }
  }
  // The pass receiver takes control at once.
  if (ball.owner) {
    const owner = world.players.find((p) => p.id === ball.owner);
    if (owner && owner.team === 'merah' && owner.role !== 'GK') best = owner;
  }
  world.controlledId = best.id;
}

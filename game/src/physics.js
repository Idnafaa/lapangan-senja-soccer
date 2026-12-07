// Lapangan Senja — ball physics: rolling, rising, posts and goals.
// The ball is a point with height (z): it rolls on the grass, rises on
// hard shots, and bounces off the posts and the ground.

import { PITCH, BALL, PLAYER, MATCH } from './config.js';
import { clamp, dist } from './random.js';
import { MID_Y } from './world.js';

const GOAL_TOP = MID_Y - PITCH.goalHalfWidth;
const GOAL_BOTTOM = MID_Y + PITCH.goalHalfWidth;

/** Is the ball between the posts (vertically) right now? */
function insideMouth(y) {
  return y > GOAL_TOP + PITCH.postRadius && y < GOAL_BOTTOM - PITCH.postRadius;
}

/** Posts as circles the ball bounces off: two per goal. */
function posts() {
  return [
    { x: PITCH.left, y: GOAL_TOP },
    { x: PITCH.left, y: GOAL_BOTTOM },
    { x: PITCH.right, y: GOAL_TOP },
    { x: PITCH.right, y: GOAL_BOTTOM },
  ];
}

/**
 * Advance the ball one step. Returns 'merah-goal' | 'biru-goal' | null.
 * A goal counts when the ball fully crosses a goal line inside the mouth
 * while below crossbar height.
 */
export function stepBall(world, dt, onPost) {
  const ball = world.ball;
  if (ball.owner) return null;
  if (ball.noTrap > 0) ball.noTrap -= dt;

  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;
  ball.z += ball.vz * dt;
  if (ball.z > 0 || ball.vz !== 0) {
    ball.vz -= BALL.gravity * dt;
    if (ball.z <= 0) {
      ball.z = 0;
      if (Math.abs(ball.vz) > 60) {
        ball.vz = -ball.vz * BALL.heightBounce;
      } else {
        ball.vz = 0;
      }
    }
  }

  // Ground friction slows a rolling ball (less while it flies).
  const keep = ball.z > 1 ? Math.pow(0.12, dt) : Math.pow(BALL.friction, dt);
  ball.vx *= keep;
  ball.vy *= keep;
  if (Math.hypot(ball.vx, ball.vy) < BALL.stopSpeed && ball.z === 0) {
    ball.vx = 0;
    ball.vy = 0;
  }

  // Trail for the motion streak the render draws.
  ball.trail.unshift({ x: ball.x, y: ball.y });
  if (ball.trail.length > 10) ball.trail.pop();

  // Bounce off the posts (only while the ball is low enough to hit one).
  if (ball.z < 26) {
    for (const post of posts()) {
      const d = dist(ball.x, ball.y, post.x, post.y);
      const min = BALL.radius + PITCH.postRadius;
      if (d < min && d > 0.01) {
        const nx = (ball.x - post.x) / d;
        const ny = (ball.y - post.y) / d;
        const dot = ball.vx * nx + ball.vy * ny;
        if (dot < 0) {
          ball.vx -= 2 * dot * nx;
          ball.vy -= 2 * dot * ny;
          ball.vx *= BALL.postBounce;
          ball.vy *= BALL.postBounce;
          if (onPost) onPost(post.x, post.y);
        }
        ball.x = post.x + nx * min;
        ball.y = post.y + ny * min;
      }
    }
  }

  // Goals: fully past the line, inside the mouth, under the crossbar.
  // Merah attacks the right goal, Biru the left one.
  if (ball.z < 34) {
    if (ball.x < PITCH.left - 4 && insideMouth(ball.y)) return 'biru-goal';
    if (ball.x > PITCH.right + 4 && insideMouth(ball.y)) return 'merah-goal';
  }

  // Walls: the ball stays in play except through a goal mouth.
  const inMouthNow = insideMouth(ball.y) && ball.z < 34;
  if (ball.x < PITCH.left + BALL.radius) {
    if (inMouthNow && ball.vx < 0 && ball.x > PITCH.left - PITCH.goalDepth) {
      // Rolling into the net: let it travel to the back of the goal.
      if (ball.x <= PITCH.left - PITCH.goalDepth + BALL.radius) {
        ball.x = PITCH.left - PITCH.goalDepth + BALL.radius;
        ball.vx = Math.abs(ball.vx) * 0.3;
      }
    } else {
      ball.x = PITCH.left + BALL.radius;
      if (ball.vx < 0) ball.vx = -ball.vx * 0.55;
    }
  }
  if (ball.x > PITCH.right - BALL.radius) {
    if (inMouthNow && ball.vx > 0 && ball.x < PITCH.right + PITCH.goalDepth) {
      if (ball.x >= PITCH.right + PITCH.goalDepth - BALL.radius) {
        ball.x = PITCH.right + PITCH.goalDepth - BALL.radius;
        ball.vx = -Math.abs(ball.vx) * 0.3;
      }
    } else {
      ball.x = PITCH.right - BALL.radius;
      if (ball.vx > 0) ball.vx = -ball.vx * 0.55;
    }
  }
  if (ball.y < PITCH.top + BALL.radius) {
    ball.y = PITCH.top + BALL.radius;
    if (ball.vy < 0) ball.vy = -ball.vy * 0.55;
  }
  if (ball.y > PITCH.bottom - BALL.radius) {
    ball.y = PITCH.bottom - BALL.radius;
    if (ball.vy > 0) ball.vy = -ball.vy * 0.55;
  }
  return null;
}

/** Kick the loose ball: set its velocity and height. */
export function kickBall(ball, angle, speed, rise = 0, by = null) {
  ball.owner = null;
  ball.vx = Math.cos(angle) * speed;
  ball.vy = Math.sin(angle) * speed;
  ball.vz = rise;
  ball.lastKickBy = by;
  ball.noTrap = 0.3;
}

/** Keep a dribbled ball glued just ahead of its owner. */
export function carryBall(world, player) {
  const ball = world.ball;
  const ahead = 20;
  ball.x = player.x + Math.cos(player.face) * ahead;
  ball.y = player.y + Math.sin(player.face) * ahead;
  ball.z = 0;
  ball.vx = 0;
  ball.vy = 0;
  ball.vz = 0;
  ball.trail.unshift({ x: ball.x, y: ball.y });
  if (ball.trail.length > 6) ball.trail.pop();
}

/** The nearest player of either team to the ball, within a radius. */
export function nearestToBall(world, maxDist = Infinity) {
  let best = null;
  let bestD = maxDist;
  for (const p of world.players) {
    const d = dist(p.x, p.y, world.ball.x, world.ball.y);
    if (d < bestD) {
      bestD = d;
      best = p;
    }
  }
  return best;
}

/**
 * A loose ball near a player is trapped: the player takes ownership.
 * Returns the new owner or null. Keepers trap anything within reach.
 */
export function tryTrap(world) {
  const ball = world.ball;
  if (ball.owner || ball.z > 26 || ball.noTrap > 0) return null;
  const speed = Math.hypot(ball.vx, ball.vy);
  if (speed > 900) return null;
  const near = nearestToBall(world, PLAYER.controlRadius);
  if (!near) return null;
  // A screaming shot can only be stopped by a keeper, and only with a
  // genuine reaction save (close range), not by standing in its path.
  if (speed > 620) {
    if (near.role !== 'GK') return null;
    if (dist(near.x, near.y, ball.x, ball.y) > 22) return null;
  }
  ball.owner = near.id;
  near.touchCooldown = 0.25;
  return near;
}

/** Release the ball from its owner (pass, shot or tackle). */
export function looseBall(world) {
  world.ball.owner = null;
}

/** Seconds left in the current half, for the HUD. */
export function halfClock(world) {
  const elapsed = MATCH.totalSeconds - world.clock;
  const inHalf = elapsed % MATCH.halfSeconds;
  return MATCH.halfSeconds - inHalf;
}

export { GOAL_TOP, GOAL_BOTTOM };

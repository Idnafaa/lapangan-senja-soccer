// Lapangan Senja — the world: pitch, teams, players and kickoff.
// This file owns the match state shape: scores, clock, ball, players,
// and the formations both teams line up in.

import { PITCH, MATCH, PLAYER, TEAMS } from './config.js';
import { makeRng, clamp } from './random.js';

const MID_X = (PITCH.left + PITCH.right) / 2;
const MID_Y = (PITCH.top + PITCH.bottom) / 2;

// Kickoff spots for one side, listed goalkeeper first, then outfield.
// `attack` is +1 when the side attacks toward the right-hand goal.
function formationSpots(attack) {
  const dir = attack;
  const x = (fromOwnGoal) => MID_X + dir * fromOwnGoal;
  return [
    { role: 'GK', x: MID_X + dir * -520, y: MID_Y, num: 1 },
    { role: 'DF', x: x(-330), y: MID_Y - 150, num: 2 },
    { role: 'DF', x: x(-330), y: MID_Y + 150, num: 3 },
    { role: 'MF', x: x(-140), y: MID_Y - 70, num: 8 },
    { role: 'FW', x: x(-40), y: MID_Y + 46, num: 9 },
  ];
}

function makePlayer(team, spot, index) {
  return {
    id: `${team}-${index}`,
    team,
    role: spot.role,
    num: spot.num,
    x: spot.x,
    y: spot.y,
    homeX: spot.x,
    homeY: spot.y,
    vx: 0,
    vy: 0,
    stamina: 100,
    // Facing angle, for the little direction tick drawn on each player.
    face: team === 'merah' ? 0 : Math.PI,
    // Who this player is marking / chasing right now (ai.js sets it).
    targetX: spot.x,
    targetY: spot.y,
    // Seconds a defender has stayed glued to the ball carrier.
    pressTime: 0,
    // Seconds since this player last touched the ball.
    touchCooldown: 0,
  };
}

/** A brand-new match state. `seed` drives the deterministic extras. */
export function createWorld(seed = 1) {
  const rng = makeRng(seed);
  const merah = formationSpots(TEAMS.merah.attackDir).map((s, i) => makePlayer('merah', s, i));
  const biru = formationSpots(TEAMS.biru.attackDir).map((s, i) => makePlayer('biru', s, i));
  return {
    seed,
    rng,
    // 'title' | 'kickoff' | 'play' | 'goal' | 'halftime' | 'fulltime' | 'paused'
    phase: 'title',
    // Phase remembered under a pause, so P resumes where it left off.
    phaseBeforePause: 'play',
    phaseTime: 0,
    half: 1,
    // Seconds left in the whole match (3:00 at kickoff).
    clock: MATCH.totalSeconds,
    score: { merah: 0, biru: 0 },
    // Who scored last, for the celebration banner.
    lastScorer: null,
    players: [...merah, ...biru],
    ball: {
      x: MID_X,
      y: MID_Y,
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      // 'merah' | 'biru' | null — who is dribbling it right now.
      owner: null,
      // Pixels of trail the render keeps for fast balls.
      trail: [],
      lastKickBy: null,
      // Seconds after a kick during which nobody may trap the ball,
      // so a pass cannot be instantly re-trapped by its own passer.
      noTrap: 0,
    },
    // Which Merah outfield player the human drives.
    controlledId: 'merah-4',
    // Shot charge while Space is held, 0..1.
    charge: 0,
    charging: false,
    confetti: [],
    crowdExcite: 0,
    // Little floating texts ("GOOOL!", "+stamina") the render draws.
    floaters: [],
    // Who kicks off after a goal: the side that conceded.
    kickoffTeam: 'merah',
    message: '',
    messageTime: 0,
  };
}

/** Put both teams on their kickoff spots and the ball on the centre spot. */
export function resetKickoff(world, kickingTeam) {
  const merah = formationSpots(TEAMS.merah.attackDir).map((s, i) => makePlayer('merah', s, i));
  const biru = formationSpots(TEAMS.biru.attackDir).map((s, i) => makePlayer('biru', s, i));
  // The kicking team's forward stands beside the ball, not on his spot.
  const kicker = (kickingTeam === 'merah' ? merah : biru).find((p) => p.role === 'FW');
  kicker.x = MID_X + (kickingTeam === 'merah' ? -26 : 26);
  kicker.y = MID_Y + 20;
  world.players = [...merah, ...biru];
  world.ball.x = MID_X;
  world.ball.y = MID_Y;
  world.ball.z = 0;
  world.ball.vx = 0;
  world.ball.vy = 0;
  world.ball.vz = 0;
  world.ball.owner = null;
  world.ball.trail = [];
  world.ball.lastKickBy = null;
  world.ball.noTrap = 0;
  world.controlledId = 'merah-4';
  world.charge = 0;
  world.charging = false;
  world.kickoffTeam = kickingTeam;
}

/** Start a match from the title screen. */
export function startMatch(world) {
  world.score = { merah: 0, biru: 0 };
  world.half = 1;
  world.clock = MATCH.totalSeconds;
  world.lastScorer = null;
  world.confetti = [];
  world.floaters = [];
  world.crowdExcite = 0;
  resetKickoff(world, 'merah');
  world.phase = 'kickoff';
  world.phaseTime = 0;
  world.message = 'KICK OFF!';
  world.messageTime = MATCH.kickoffSeconds;
}

/** The player the human currently drives. */
export function controlledPlayer(world) {
  return world.players.find((p) => p.id === world.controlledId) ?? world.players[4];
}

/** All players of one team. */
export function teamPlayers(world, team) {
  return world.players.filter((p) => p.team === team);
}

/** The goalkeeper of one team. */
export function keeperOf(world, team) {
  return world.players.find((p) => p.team === team && p.role === 'GK');
}

/** Keep a point inside the pitch (players never leave the grass). */
export function clampToPitch(x, y, margin = PLAYER.radius) {
  return {
    x: clamp(x, PITCH.left + margin, PITCH.right - margin),
    y: clamp(y, PITCH.top + margin, PITCH.bottom - margin),
  };
}

/** Centre of the goal a team attacks (x of the goal line, y middle). */
export function attackGoalCentre(team) {
  const dir = TEAMS[team].attackDir;
  return { x: dir > 0 ? PITCH.right : PITCH.left, y: MID_Y };
}

/** Centre of the goal a team defends. */
export function defendGoalCentre(team) {
  const dir = TEAMS[team].attackDir;
  return { x: dir > 0 ? PITCH.left : PITCH.right, y: MID_Y };
}

export { MID_X, MID_Y };

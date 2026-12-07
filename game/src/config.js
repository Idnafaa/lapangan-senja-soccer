// Lapangan Senja — shared tuning numbers for the whole game.
// One place for every size, speed and rule so the other files stay readable.

export const VIEW = { width: 1280, height: 800 };

// The pitch, in canvas pixels. Goals sit on the left and right edges.
export const PITCH = {
  left: 96,
  top: 108,
  right: 1184,
  bottom: 692,
  // Goal mouth: vertical opening centred on the pitch middle line.
  goalHalfWidth: 78,
  goalDepth: 30,
  postRadius: 6,
};

// Match rules: two halves of 90 seconds, a 3:00 clock counting down.
export const MATCH = {
  halfSeconds: 90,
  totalSeconds: 180,
  halftimeSeconds: 4,
  goalCelebrateSeconds: 3,
  kickoffSeconds: 1.2,
};

export const BALL = {
  radius: 9,
  // Ground friction: velocity kept per second while rolling.
  friction: 0.42,
  // How much speed a bounce off a post keeps.
  postBounce: 0.62,
  // Gravity on the ball's height (z), pixels per second squared.
  gravity: 950,
  // Height bounce keeps this much of the vertical speed.
  heightBounce: 0.45,
  // A rolling ball slower than this is treated as stopped.
  stopSpeed: 14,
};

export const PLAYER = {
  radius: 16,
  baseSpeed: 235,
  sprintMultiplier: 1.5,
  // Stamina: sprint drains this much per second, rest restores this much.
  sprintDrain: 30,
  regenIdle: 14,
  regenMoving: 7,
  // Below this stamina a player cannot sprint and plays slower.
  tiredBelow: 30,
  tiredSpeed: 0.85,
  tiredShot: 0.8,
  // How close the ball must be to count as controlled by a player.
  controlRadius: 30,
  // A tackle needs the defender this close for this long.
  tackleRadius: 24,
  tackleSeconds: 0.35,
};

export const SHOOT = {
  // Seconds holding Space to reach full charge.
  chargeSeconds: 0.7,
  minSpeed: 520,
  maxSpeed: 1250,
  // Full-power shots rise this fast (pixels per second of height).
  maxRise: 300,
  // Aim wobble at low charge, in radians.
  spread: 0.16,
};

export const PASS = {
  minSpeed: 380,
  maxSpeed: 720,
  // A through-ball leads the receiver this far toward the enemy goal.
  throughLead: 90,
};

// Evening kampung palette: dusk sky above the pitch, warm floodlights.
export const COLORS = {
  page: '#101623',
  skyTop: '#2b2a55',
  skyBottom: '#c96f3f',
  pitchA: '#3f9e4d',
  pitchB: '#379245',
  pitchLine: 'rgba(255,255,255,0.85)',
  pitchOuter: '#2c6b34',
  stand: '#1c2436',
  crowdDot: '#e8d27a',
  merah: '#e23b3b',
  merahDark: '#a41f1f',
  biru: '#3b82e2',
  biruDark: '#1f4fa4',
  skin: '#f2c79b',
  ball: '#f8f8f2',
  ballPatch: '#22242a',
  hudBg: 'rgba(10,14,24,0.82)',
  hudText: '#ffffff',
  hudAccent: '#ffd166',
  banner: '#ffd166',
  confetti: ['#ffd166', '#e23b3b', '#3b82e2', '#7ee787', '#ff8fd1', '#ffffff'],
};

// Team names shown on the scoreboard.
export const TEAMS = {
  merah: { name: 'MERAH', short: 'MER', attackDir: 1 },
  biru: { name: 'BIRU', short: 'BIR', attackDir: -1 },
};

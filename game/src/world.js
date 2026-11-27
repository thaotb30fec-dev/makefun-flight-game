// The valley, the rings and the flight itself for Ridgeline Run. The world is a
// winding river valley between ridge walls: a centreline wanders with distance,
// the ground rises steeply away from it, and target rings hang over the valley
// floor. The plane flies in fixed 1/60 s steps; the step returns a bitmask of
// what happened so the loop can play sounds and change screens.
import {
  CEILING,
  CLEARANCE,
  CLIMB_RATE,
  DISTANCE_POINTS,
  GOAL_DISTANCE,
  MAX_BANK,
  RIDGE_HEIGHT,
  RING_POINTS,
  RING_RADIUS,
  RING_SPACING,
  RUNWAY_LENGTH,
  SPEED_MAX,
  SPEED_MIN,
  SPEED_RESPONSE,
  TREE_LINE,
  TURN_RATE,
  VALLEY_HALF_WIDTH,
  WIN_BONUS,
} from './config.js';
import { createRandom, noise2 } from './random.js';

export const EVENT_RING = 1;
export const EVENT_CRASH = 2;
export const EVENT_WIN = 4;
export const EVENT_OVER = 8;

/** Where the valley's middle runs at distance z, in metres. */
export function valleyCenterAt(z) {
  return 120 * Math.sin(z * 0.0011) + 60 * Math.sin(z * 0.00043 + 1.7);
}

/**
 * Ground height, in metres, at world (x, z): a flat river floor near the
 * centreline, then slopes that steepen into ridge walls, roughened by noise.
 * The runway strip near the start is graded flat.
 */
export function terrainHeightAt(x, z) {
  const centre = valleyCenterAt(z);
  const d = Math.abs(x - centre);
  const t = Math.max(0, Math.min(1, (d - 90) / (VALLEY_HALF_WIDTH - 90)));
  const rough = 0.72 + 0.55 * noise2(x * 0.7, z * 0.7, 260);
  let height = Math.pow(t, 2.2) * RIDGE_HEIGHT * rough;
  height += noise2(x, z, 90) * 7 * (1 - t);
  if (z < RUNWAY_LENGTH) {
    const flat = Math.max(0, 1 - z / RUNWAY_LENGTH) * Math.max(0, 1 - d / 90);
    height *= 1 - flat;
  }
  return height;
}

/** True when the ground at (x, z) is low meadow where pines grow. */
export function isMeadow(x, z) {
  const h = terrainHeightAt(x, z);
  return h > 4 && h < TREE_LINE;
}

export function createWorld(random) {
  const rng = random ?? createRandom((Math.random() * 4294967296) >>> 0);
  const state = {
    x: 0,
    y: 0,
    z: 0,
    heading: 0,
    roll: 0,
    pitchVis: 0,
    speed: 0,
    throttle: 0.55,
    score: 0,
    rings: 0,
    ringsTotal: 0,
    combo: 0,
    lives: 3,
    time: 0,
    invuln: 0,
    over: null,
  };
  let rings = [];

  function buildRings() {
    rings = [];
    let z = 650;
    while (z < GOAL_DISTANCE - 300) {
      z += RING_SPACING * rng.range(0.9, 1.25);
      const x = valleyCenterAt(z) + rng.range(-75, 75);
      const y = Math.min(240, terrainHeightAt(x, z) + rng.range(30, 95));
      rings.push({ z, x, y, passed: false, missed: false });
    }
    state.ringsTotal = rings.length;
  }

  function reset() {
    state.x = valleyCenterAt(0);
    state.y = 26;
    state.z = 0;
    state.heading = 0;
    state.roll = 0;
    state.pitchVis = 0;
    state.speed = SPEED_MIN;
    state.throttle = 0.55;
    state.score = 0;
    state.rings = 0;
    state.combo = 0;
    state.lives = 3;
    state.time = 0;
    state.invuln = 0;
    state.over = null;
    buildRings();
  }

  /** Gentle hands for the title screen and the screenshot pilots. */
  function autopilot(dt) {
    const next = rings.find((ring) => !ring.passed);
    const centre = valleyCenterAt(state.z + 120);
    const targetX = next ? next.x : centre;
    const targetY = next ? next.y : 60;
    const steer = Math.max(-1, Math.min(1, (targetX - state.x) / 60 - Math.sin(state.heading) * 2.2));
    const pitch = Math.max(-1, Math.min(1, (targetY - state.y) / 45));
    return { steer, pitch, throttle: 0.6 };
  }

  function step(dt, input, attract) {
    if (state.over) return 0;
    const control = attract ? autopilot(dt) : input;
    let events = 0;

    state.throttle = Math.max(0.15, Math.min(1, state.throttle + control.throttle * dt * 0.7));
    const targetSpeed = SPEED_MIN + state.throttle * (SPEED_MAX - SPEED_MIN);
    state.speed += (targetSpeed - state.speed) * Math.min(1, SPEED_RESPONSE * dt);
    const bankTarget = control.steer * MAX_BANK;
    state.roll += (bankTarget - state.roll) * Math.min(1, 6 * dt);
    state.heading += Math.sin(state.roll) * TURN_RATE * dt;
    state.pitchVis += (control.pitch - state.pitchVis) * Math.min(1, 5 * dt);
    state.y += control.pitch * CLIMB_RATE * dt;
    if (state.y > CEILING) state.y = CEILING;
    if (state.y < 2) state.y = 2;
    state.x += Math.sin(state.heading) * state.speed * dt;
    state.z += Math.cos(state.heading) * state.speed * dt;
    state.time += dt;
    if (state.invuln > 0) state.invuln -= dt;
    state.score += state.speed * dt * DISTANCE_POINTS;

    const ground = terrainHeightAt(state.x, state.z);
    if (!attract && state.invuln <= 0 && state.y - ground < CLEARANCE) {
      state.lives -= 1;
      events |= EVENT_CRASH;
      if (state.lives <= 0) {
        state.over = 'crashed';
        events |= EVENT_OVER;
        return events;
      }
      // A hard bounce back into the air, clear of the slope, with two
      // seconds of grace so the same ridge cannot end the run twice.
      state.y = ground + 60;
      state.speed *= 0.55;
      state.invuln = 2;
      state.combo = 0;
    }

    for (let i = 0; i < rings.length; i += 1) {
      const ring = rings[i];
      if (ring.passed || ring.z > state.z) continue;
      ring.passed = true;
      const dx = state.x - ring.x;
      const dy = state.y - ring.y;
      if (Math.hypot(dx, dy) < RING_RADIUS) {
        state.rings += 1;
        state.combo += 1;
        state.score += RING_POINTS * state.combo;
        events |= EVENT_RING;
      } else {
        ring.missed = true;
        state.combo = 0;
      }
    }

    if (state.z >= GOAL_DISTANCE) {
      state.over = 'cleared';
      state.score += WIN_BONUS + Math.max(0, Math.round((300 - state.time) * 5));
      events |= EVENT_WIN | EVENT_OVER;
    }
    return events;
  }

  reset();

  return {
    state,
    get rings() {
      return rings;
    },
    reset,
    step,
    terrainHeightAt,
    valleyCenterAt,
  };
}

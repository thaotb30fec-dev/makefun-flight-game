// The screenshot scenes behind ?shot=start|play|chase|end. Each one plays the real
// rules forward from a fresh world for a fixed number of steps, steered by a
// simple autopilot, so the frame is what a short game really looks like and the
// same seed always gives the same frame.
import { STEP } from './config.js';
import { EVENT_OVER, terrainHeightAt, valleyCenterAt } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const START_SECONDS = 5;
const PLAY_SECONDS = 26;
const CHASE_SECONDS = 16;
const END_LIMIT_SECONDS = 600;
const SAMPLE = STEP;

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

/**
 * The careful pilot: aims at the next ring, climbs when the ground ahead
 * rises, and keeps a margin above the slopes. `low` hugs the river instead.
 */
function goodPilot(state, rings, low) {
  const next = rings.find((ring) => !ring.passed);
  const targetX = next ? next.x : valleyCenterAt(state.z + 150);
  const targetY = next ? next.y : Math.min(120, terrainHeightAt(state.x, state.z + 60) + 55);
  const steer = clamp((targetX - state.x) / 70 - Math.sin(state.heading) * 2.0, -1, 1);
  const safeY = terrainHeightAt(state.x, state.z + 80) + (low ? 16 : 30);
  let pitch = clamp((targetY - state.y) / 40, -1, 1);
  if (state.y < safeY) pitch = Math.max(pitch, 0.6);
  return { steer, pitch, throttle: 0.5 };
}

/** The hurried pilot: full throttle, straight ahead, never looks down. */
function recklessPilot() {
  return { steer: 0, pitch: -0.1, throttle: 0.8 };
}

/**
 * Set `world` to the named scene (start, play, chase or end; any other name is
 * start) and return the screen to draw over it and the best score to show.
 */
export function stageShot(name, world) {
  world.reset();
  if (name !== 'play' && name !== 'chase' && name !== 'end') {
    for (let t = 0; t < START_SECONDS; t += SAMPLE) {
      world.step(SAMPLE, goodPilot(world.state, world.rings, false), false);
    }
    return { screen: SCREEN_TITLE, best: 0 };
  }
  if (name === 'end') {
    for (let t = 0; t < END_LIMIT_SECONDS; t += SAMPLE) {
      if (world.step(SAMPLE, recklessPilot(), false) & EVENT_OVER) break;
    }
    const over = world.state.lives === 0 || world.state.over === 'crashed';
    return { screen: over ? SCREEN_OVER : SCREEN_PLAY, best: world.state.score };
  }
  const seconds = name === 'chase' ? CHASE_SECONDS : PLAY_SECONDS;
  const low = name === 'chase';
  for (let t = 0; t < seconds; t += SAMPLE) {
    if (world.step(SAMPLE, goodPilot(world.state, world.rings, low), false) & EVENT_OVER) break;
  }
  const over = world.state.lives === 0;
  return { screen: over ? SCREEN_OVER : SCREEN_PLAY, best: world.state.score };
}

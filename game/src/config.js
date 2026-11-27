// Shared constants for Ridgeline Run: one place for every number the world, the
// renderer and the loop agree on, so a tune in one place stays consistent.
export const STEP = 1 / 60;
export const LIVES = 3;
export const BEST_KEY = 'ridgeline-run-best';

/** Distance, in metres, the pilot must cover to clear the ridge pass. */
export const GOAL_DISTANCE = 10000;
/** The valley the pilot flies down is this wide, in metres, wall to wall. */
export const VALLEY_HALF_WIDTH = 420;
/** How far ahead, in metres, the renderer draws. */
export const VIEW_DISTANCE = 900;
/** Ring spacing, in metres, at the start of the run. */
export const RING_SPACING = 340;
/** Radius, in metres, of a target ring. */
export const RING_RADIUS = 16;
/** Points for threading one ring. */
export const RING_POINTS = 100;
/** Points per metre of valley covered. */
export const DISTANCE_POINTS = 1;
/** Bonus for clearing the pass, before the time bonus is added. */
export const WIN_BONUS = 1000;

/** Lowest speed, in m/s, at full idle; top speed at full throttle. */
export const SPEED_MIN = 38;
export const SPEED_MAX = 132;
/** How fast the speed chases its throttle target, per second. */
export const SPEED_RESPONSE = 0.55;
/** Maximum bank angle, in radians, at full steering. */
export const MAX_BANK = 0.96;
/** Heading change, in radians per second, at full bank. */
export const TURN_RATE = 0.42;
/** Climb and descent rate, in m/s, at full pitch. */
export const CLIMB_RATE = 19;
/** Highest the plane may fly, in metres. */
export const CEILING = 400;
/** The plane must stay this far, in metres, above the ground to be safe. */
export const CLEARANCE = 3;
/** Below this clearance, in metres, the PULL UP warning shows. */
export const WARNING_CLEARANCE = 26;

/** The runway runs this far, in metres, from the start line. */
export const RUNWAY_LENGTH = 420;
/** Half the runway's width, in metres. */
export const RUNWAY_HALF = 14;

/** Height, in metres, of the ridge walls above the valley floor at their peak. */
export const RIDGE_HEIGHT = 300;
/** Above this height, in metres, the rock turns to snow. */
export const SNOW_LINE = 205;
/** Below this height, in metres, the slopes are meadow and pine. */
export const TREE_LINE = 120;

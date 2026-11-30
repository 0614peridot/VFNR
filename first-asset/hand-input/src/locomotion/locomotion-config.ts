/**
 * Tuning values for move / turn / joystick. Kept apart from core/config.ts so locomotion can be
 * taken or dropped as one folder.
 * Units: metres, seconds / milliseconds, radians.
 */
export const locomotionConfig = {
  move: {
    /** Walking speed at full joystick deflection. */
    maxSpeed: 1.5,
  },
  turn: {
    /** Snap-turn step. Comfortable default; smooth turning is intentionally not offered. */
    snapAngle: (30 * Math.PI) / 180,
    cooldownMs: 350,
  },
  joystick: {
    /** Pinch within this distance of the handle to grab it. */
    grabRadius: 0.07,
    /** A hand within this distance counts as hovering (UI: state=hover). */
    hoverRadius: 0.15,
    /** Handle displacement that equals full speed. */
    maxDisplacement: 0.07,
    /** Ignore tiny displacements (fraction of maxDisplacement). */
    deadzone: 0.15,
    /** Left / right turn arrows: distance from the handle centre, and their touch radius. */
    arrowOffset: 0.055,
    arrowRadius: 0.035,
    /** UI keeps the arrow highlighted this long after a turn. */
    arrowHighlightMs: 300,
  },
  anchor: {
    /** Where the joystick floats, relative to the head (metres). Lower-left, in reach, out of view centre. */
    forward: 0.4,
    right: -0.22,
    belowHead: 0.2,
    /** Re-anchor only after the user has moved / turned this much (lazy follow, avoids jitter). */
    followDistance: 0.35,
    followAngle: (35 * Math.PI) / 180,
  },
} as const;

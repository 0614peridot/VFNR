/**
 * Every tuning value in one place.
 *
 * Role:   Thresholds for the detectors and timings for debouncing.
 * Porting: Copy only the numbers. Re-tune on device (Quest 3, Android XR) and record what changed here.
 *          Units: metres, milliseconds, dot products in [-1, 1].
 */
export const config = {
  pinch: {
    /** Thumb tip to index tip distance that starts a pinch. */
    startDistance: 0.02,
    /** Distance that ends a pinch. Larger than start = hysteresis, so the pinch does not flicker. */
    endDistance: 0.035,
  },
  point: {
    /** Finger "straightness" (0..1). 1 = fully straight. Above this the finger counts as extended. */
    extendedMin: 0.9,
    /** Below this the finger counts as curled. */
    curledMax: 0.75,
  },
  palmUp: {
    /** Palm normal · world up. Above this the palm faces up. */
    startDot: 0.7,
    /** Below this the palm no longer faces up (hysteresis). */
    endDot: 0.45,
  },
  timing: {
    /** A gesture must hold this long before 'start' fires. Filters tracking noise. */
    startHoldMs: 120,
    /** A gesture must be gone this long before 'end' fires. */
    endHoldMs: 150,
    /** Palm-up uses longer holds so the menu does not pop up while the hand moves. */
    palmUpStartHoldMs: 250,
    palmUpEndHoldMs: 200,
  },
  teleport: {
    /** After pointing stops, the aim stays alive this long so a pinch can still confirm it. */
    aimGraceMs: 350,
    /** No new aim right after a teleport. */
    cooldownMs: 400,
  },
} as const;

export type Config = typeof config;

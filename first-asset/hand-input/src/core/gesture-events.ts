/**
 * Turns per-frame detector results into clean start / end events.
 *
 * Role:   Debounce raw booleans (tracking is noisy) and emit GestureEvents.
 * Input:  One HandFrame per hand per XR frame via update().
 * Output: GestureEvent[] for that frame + current state via isActive().
 * Porting: The only state in core. If your app already has an input/event system, keep
 *          the detectors and re-create this small debounce in your own style.
 */
import { config } from './config';
import { detectPalmUp } from './detect-palm-up';
import { detectPinch } from './detect-pinch';
import { detectPoint } from './detect-point';
import type { GestureEvent, GestureName, HandFrame, Handedness } from './types';

interface Debounced {
  active: boolean;
  /** Time the raw value first differed from `active`, or null if it agrees. */
  changedAt: number | null;
}

const holds: Record<GestureName, { start: number; end: number }> = {
  pinch: { start: config.timing.startHoldMs, end: config.timing.endHoldMs },
  point: { start: config.timing.startHoldMs, end: config.timing.endHoldMs },
  palmUp: { start: config.timing.palmUpStartHoldMs, end: config.timing.palmUpEndHoldMs },
};

export class GestureTracker {
  private state: Record<Handedness, Record<GestureName, Debounced>> = {
    left: GestureTracker.fresh(),
    right: GestureTracker.fresh(),
  };

  private static fresh(): Record<GestureName, Debounced> {
    return {
      pinch: { active: false, changedAt: null },
      point: { active: false, changedAt: null },
      palmUp: { active: false, changedAt: null },
    };
  }

  isActive(hand: Handedness, gesture: GestureName): boolean {
    return this.state[hand][gesture].active;
  }

  /** Call when a hand is no longer tracked: ends every active gesture of that hand. */
  lose(hand: Handedness, time: number): GestureEvent[] {
    const events: GestureEvent[] = [];
    for (const gesture of Object.keys(this.state[hand]) as GestureName[]) {
      if (this.state[hand][gesture].active) events.push({ hand, gesture, phase: 'end', time });
    }
    this.state[hand] = GestureTracker.fresh();
    return events;
  }

  update(frame: HandFrame): GestureEvent[] {
    const s = this.state[frame.handedness];
    const raw: Partial<Record<GestureName, boolean>> = {
      pinch: detectPinch(frame, s.pinch.active)?.pinching,
      point: detectPoint(frame)?.pointing,
      palmUp: detectPalmUp(frame, s.palmUp.active)?.palmUp,
    };

    const events: GestureEvent[] = [];
    for (const gesture of Object.keys(raw) as GestureName[]) {
      const value = raw[gesture];
      if (value === undefined) continue; // joints missing this frame: keep the previous state
      const d = s[gesture];
      if (value === d.active) {
        d.changedAt = null;
        continue;
      }
      d.changedAt ??= frame.time;
      const hold = value ? holds[gesture].start : holds[gesture].end;
      if (frame.time - d.changedAt >= hold) {
        d.active = value;
        d.changedAt = null;
        events.push({ hand: frame.handedness, gesture, phase: value ? 'start' : 'end', time: frame.time });
      }
    }
    return events;
  }
}

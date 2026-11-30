/**
 * Teleport: point to aim → pinch to confirm.  (Figma: Tutorial - control, steps 11–13)
 *
 * Role:   Turn point / pinch gestures of one hand into "show aim", "hide aim" and "teleport here".
 * Input:  update() every XR frame with that hand's HandFrame (or null), the GestureTracker and this
 *         frame's events.
 * Output: Calls the host callbacks below. Does NOT move anything itself and does NOT draw anything.
 * Host provides:
 *   findTarget(ray)  → your raycast against walkable floor (null if invalid)
 *   teleportTo(pos)  → move the player (reference-space offset, rig, or IWSDK locomotor)
 *   onAim(state)     → draw/hide the aim line and landing marker, update the instruction chip
 * Rules:
 *   - Aim stays alive for config.teleport.aimGraceMs after pointing stops, because the index finger
 *     bends when the user pinches to confirm.
 *   - setEnabled(false) while the hand is grabbing something, so a grab-pinch never teleports.
 * Porting: ~80 lines of state; re-implement in your input system with the same three callbacks.
 */
import { config } from '../core/config';
import { detectPoint } from '../core/detect-point';
import type { GestureTracker } from '../core/gesture-events';
import type { GestureEvent, HandFrame, Handedness, Ray, Vec3 } from '../core/types';

export interface AimState {
  ray: Ray;
  /** null = pointing at something that is not walkable (show an "invalid" marker). */
  target: Vec3 | null;
}

export interface TeleportOptions {
  hand?: Handedness;
  findTarget(ray: Ray): Vec3 | null;
  teleportTo(target: Vec3): void;
  /** null = hide the aim visuals. */
  onAim?(state: AimState | null): void;
}

export class HandTeleport {
  private readonly hand: Handedness;
  private enabled = true;
  private aim: AimState | null = null;
  private lastPointAt = -Infinity;
  private lastTeleportAt = -Infinity;

  constructor(private readonly opts: TeleportOptions) {
    this.hand = opts.hand ?? 'right';
  }

  setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    if (!enabled) this.stopAim();
  }

  update(frame: HandFrame | null, tracker: GestureTracker, events: GestureEvent[]): void {
    if (!this.enabled || !frame || frame.handedness !== this.hand) {
      if (!frame) this.stopAim();
      return;
    }
    const now = frame.time;

    // 1. Confirm: a pinch that starts while aiming at a valid target.
    const pinched = events.some((e) => e.hand === this.hand && e.gesture === 'pinch' && e.phase === 'start');
    if (pinched && this.aim?.target) {
      const target = this.aim.target;
      this.stopAim();
      this.lastTeleportAt = now;
      this.opts.teleportTo(target);
      return;
    }

    // 2. Aim while pointing (after the cooldown).
    if (tracker.isActive(this.hand, 'point') && now - this.lastTeleportAt > config.teleport.cooldownMs) {
      const point = detectPoint(frame);
      if (point) {
        this.lastPointAt = now;
        this.aim = { ray: point.ray, target: this.opts.findTarget(point.ray) };
        this.opts.onAim?.(this.aim);
      }
      return;
    }

    // 3. Keep the last aim briefly so the confirming pinch can land, then drop it.
    if (this.aim && now - this.lastPointAt > config.teleport.aimGraceMs) this.stopAim();
  }

  private stopAim(): void {
    if (!this.aim) return;
    this.aim = null;
    this.opts.onAim?.(null);
  }
}

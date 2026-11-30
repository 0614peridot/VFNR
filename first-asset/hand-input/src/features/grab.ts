/**
 * Grab & Drop: pinch an object to pick it up, move/turn your hand to carry it, open the pinch to drop it.
 * (Figma: Tutorial - Grab & Drop)
 *
 * Role:   Hand frames → hover / grab / carry / drop callbacks. Either hand, one object per hand.
 * Input:  update() every XR frame with both hands, the GestureTracker, this frame's events and time.
 * Output: Calls the host callbacks below. Does NOT move or draw anything itself.
 * Host provides:
 *   findGrabbable(point, radius) → nearest grabbable object within `radius` of the pinch point, with its
 *                                  current pose (null if none). Your scene query.
 *   onHover(hand, id | null)      → highlight / un-highlight the object the hand is near ("Pinch to grab")
 *   onGrab(hand, id)              → e.g. disable physics, play a sound, advance the tutorial chip
 *   onMove(hand, id, pose)        → set the object's world position + rotation (every frame while held)
 *   findDropZone(id, position)    → optional: the zone the held object is over (null if none)
 *   onZoneHover(id, zoneId|null)  → optional: highlight the drop zone
 *   onDrop(hand, id, zoneId|null) → snap into the zone or let it fall; zoneId null = dropped elsewhere
 * Rules:
 *   - Grab only on a pinch that STARTS near an object (closing a pinch then sweeping through objects does nothing).
 *   - The object keeps its offset and rotation relative to the palm, so it does not jump into the fingers.
 *   - Losing tracking while holding = drop.
 *   - While a hand is engaged (hovering or holding) the host should disable teleport for that hand:
 *       teleport.setEnabled(!grab.isEngaged('right'))
 *   - setEnabled(hand, false) to give another feature (e.g. the joystick) priority for a pinch.
 * Porting: Pure TS (no three.js). Rotation math lives in grab-math.ts.
 */
import type { GestureTracker } from '../core/gesture-events';
import type { GestureEvent, HandFrame, Handedness, Vec3 } from '../core/types';
import { sub } from '../core/vec';
import { applyBasis, applyBasisT, deltaQuat, handBasis, IDENTITY_QUAT, quatMul, type Basis, type Quat } from './grab-math';

export const grabConfig = {
  /** Pinch must start within this distance of the object (its surface/centre, per your findGrabbable). */
  grabRadius: 0.06,
  /** Hand counts as hovering an object within this distance (UI hint "Pinch to grab"). */
  hoverRadius: 0.12,
} as const;

export interface ObjectPose {
  position: Vec3;
  rotation: Quat;
}

export interface Grabbable extends ObjectPose {
  id: string;
}

export interface GrabOptions {
  findGrabbable(point: Vec3, radius: number): Grabbable | null;
  onHover?(hand: Handedness, id: string | null): void;
  onGrab?(hand: Handedness, id: string): void;
  onMove(hand: Handedness, id: string, pose: ObjectPose): void;
  findDropZone?(id: string, position: Vec3): string | null;
  onZoneHover?(id: string, zoneId: string | null): void;
  onDrop?(hand: Handedness, id: string, zoneId: string | null): void;
}

interface Held {
  id: string;
  /** Object position relative to the pinch point, in palm coordinates. */
  localOffset: Vec3;
  basis0: Basis;
  rotation0: Quat;
  zone: string | null;
}

export const pinchPoint = (h: HandFrame): Vec3 | null => {
  const a = h.joints['thumb-tip'];
  const b = h.joints['index-finger-tip'];
  return a && b ? { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, z: (a.z + b.z) / 2 } : null;
};

export class HandGrab {
  private held: Partial<Record<Handedness, Held>> = {};
  private hover: Partial<Record<Handedness, string | null>> = {};
  private enabled: Record<Handedness, boolean> = { left: true, right: true };

  constructor(private readonly opts: GrabOptions) {}

  setEnabled(hand: Handedness, enabled: boolean): void {
    this.enabled[hand] = enabled;
    if (!enabled) this.setHover(hand, null);
  }

  isHolding(hand: Handedness): boolean {
    return !!this.held[hand];
  }

  heldId(hand: Handedness): string | null {
    return this.held[hand]?.id ?? null;
  }

  /** Hovering or holding — the hand's pinch belongs to grab, not to teleport. */
  isEngaged(hand: Handedness): boolean {
    return !!this.held[hand] || !!this.hover[hand];
  }

  update(hands: Partial<Record<Handedness, HandFrame>>, tracker: GestureTracker, events: GestureEvent[]): void {
    for (const hand of ['left', 'right'] as const) {
      const frame = hands[hand];
      const held = this.held[hand];

      // Drop: tracking lost or pinch ended.
      if (held && (!frame || !tracker.isActive(hand, 'pinch'))) {
        this.drop(hand, held);
        continue;
      }
      if (!frame) { this.setHover(hand, null); continue; }

      const p = pinchPoint(frame);
      const B = handBasis(frame);
      if (!p || !B) continue;

      // Carry.
      if (held) {
        const pose: ObjectPose = {
          position: add(p, applyBasis(B, held.localOffset)),
          rotation: quatMul(deltaQuat(held.basis0, B), held.rotation0),
        };
        this.opts.onMove(hand, held.id, pose);
        const zone = this.opts.findDropZone?.(held.id, pose.position) ?? null;
        if (zone !== held.zone) { held.zone = zone; this.opts.onZoneHover?.(held.id, zone); }
        continue;
      }
      if (!this.enabled[hand]) continue;

      // Grab: a pinch that starts near an object not already held by the other hand.
      const started = events.some((e) => e.hand === hand && e.gesture === 'pinch' && e.phase === 'start');
      if (started) {
        const obj = this.opts.findGrabbable(p, grabConfig.grabRadius);
        if (obj && !this.isHeldByAny(obj.id)) {
          this.setHover(hand, null);
          this.held[hand] = {
            id: obj.id,
            localOffset: applyBasisT(B, sub(obj.position, p)),
            basis0: B,
            rotation0: obj.rotation ?? IDENTITY_QUAT,
            zone: null,
          };
          this.opts.onGrab?.(hand, obj.id);
          continue;
        }
      }

      // Hover (only while not pinching, so a closed hand sweeping by doesn't light things up).
      const near = tracker.isActive(hand, 'pinch') ? null : this.opts.findGrabbable(p, grabConfig.hoverRadius);
      this.setHover(hand, near && !this.isHeldByAny(near.id) ? near.id : null);
    }
  }

  /** Force-drop (e.g. when a tutorial step ends or a popup opens). */
  releaseAll(): void {
    for (const hand of ['left', 'right'] as const) {
      const h = this.held[hand];
      if (h) this.drop(hand, h);
    }
  }

  private drop(hand: Handedness, held: Held): void {
    delete this.held[hand];
    if (held.zone) this.opts.onZoneHover?.(held.id, null);
    this.opts.onDrop?.(hand, held.id, held.zone);
  }

  private isHeldByAny(id: string): boolean {
    return this.held.left?.id === id || this.held.right?.id === id;
  }

  private setHover(hand: Handedness, id: string | null): void {
    if ((this.hover[hand] ?? null) === id) return;
    this.hover[hand] = id;
    this.opts.onHover?.(hand, id);
  }
}

const add = (a: Vec3, b: Vec3): Vec3 => ({ x: a.x + b.x, y: a.y + b.y, z: a.z + b.z });

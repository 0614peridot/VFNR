/**
 * Virtual joystick for hands: pinch the handle and drag to walk, touch the side arrows to turn.
 * (Figma: component `controller` — state default / hover / active / highlight × direction none / up / right / down / left;
 *  Tutorial - control: "Pinch to grab the button", "Move the button to navigate", "Point to rotate your view")
 *
 * Role:   Hand frames → move input (-1..1), turn requests, and a UI state that matches the Figma variants.
 * Input:  update() every XR frame with both hands, the GestureTracker and this frame's events.
 *         setAnchor() from joystick-anchor.ts (ignored while the handle is held).
 * Output: JoystickState from update(); onTurn('left' | 'right') when an arrow is touched.
 * Rules:  - Either hand can grab. The grabbing hand's pinch should not also teleport → isEngaged(hand).
 *         - An arrow fires once per touch (must leave the arrow to fire again) and respects a cooldown.
 * Porting: Pure (no Three.js). Draw the joystick from JoystickState in your UI layer.
 */
import type { GestureTracker } from '../core/gesture-events';
import type { GestureEvent, HandFrame, Handedness, Vec3 } from '../core/types';
import { distance, dot, sub } from '../core/vec';
import { joystickPanelRight, joystickPanelUp, type JoystickAnchor } from './joystick-anchor';
import { locomotionConfig } from './locomotion-config';

export type JoystickDirection = 'none' | 'up' | 'right' | 'down' | 'left';
export type JoystickPhase = 'default' | 'hover' | 'active' | 'highlight';

export interface JoystickState {
  phase: JoystickPhase;
  direction: JoystickDirection;
  /** Which hand is hovering / holding, if any. */
  hand: Handedness | null;
  /** x = right, y = forward, each -1..1 after the deadzone. Zero when not held. */
  move: { x: number; y: number };
  /** World position of the handle (follows the pinch while held). For drawing. */
  handle: Vec3 | null;
}

export interface VirtualJoystickOptions {
  onTurn?(direction: 'left' | 'right'): void;
}

const cfg = locomotionConfig.joystick;
const pinchPoint = (h: HandFrame): Vec3 | null => {
  const a = h.joints['thumb-tip'];
  const b = h.joints['index-finger-tip'];
  return a && b ? { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, z: (a.z + b.z) / 2 } : null;
};

export class VirtualJoystick {
  private anchor: JoystickAnchor | null = null;
  private holder: Handedness | null = null;
  private armed = { left: true, right: true };
  private lastTurnAt = -Infinity;
  private highlight: { dir: 'left' | 'right'; until: number } | null = null;
  private state: JoystickState = { phase: 'default', direction: 'none', hand: null, move: { x: 0, y: 0 }, handle: null };

  constructor(private readonly opts: VirtualJoystickOptions = {}) {}

  setAnchor(anchor: JoystickAnchor): void {
    if (!this.holder) this.anchor = anchor;
  }

  /**
   * Carry the joystick along when the player moves (call with the same world delta you moved the player by).
   * Without this, walking forward moves the hand away from a world-fixed handle and the input runs away.
   */
  translateAnchor(delta: Vec3): void {
    if (!this.anchor) return;
    const c = this.anchor.center;
    this.anchor = { ...this.anchor, center: { x: c.x + delta.x, y: c.y + delta.y, z: c.z + delta.z } };
  }

  getAnchor(): JoystickAnchor | null {
    return this.anchor;
  }

  isHeld(): boolean {
    return this.holder !== null;
  }

  /** True when this hand is hovering or holding — use it to keep that hand's pinch from teleporting. */
  isEngaged(hand: Handedness): boolean {
    return this.state.hand === hand && this.state.phase !== 'default';
  }

  update(hands: Partial<Record<Handedness, HandFrame>>, tracker: GestureTracker, events: GestureEvent[], time: number): JoystickState {
    const a = this.anchor;
    if (!a) return this.state;

    // 1. Release.
    if (this.holder && (!hands[this.holder] || !tracker.isActive(this.holder, 'pinch'))) this.holder = null;

    // 2. Grab: a pinch that starts near the handle.
    if (!this.holder) {
      for (const e of events) {
        if (e.gesture !== 'pinch' || e.phase !== 'start') continue;
        const p = hands[e.hand] && pinchPoint(hands[e.hand]!);
        if (p && distance(p, a.center) <= cfg.grabRadius) { this.holder = e.hand; break; }
      }
    }

    // 3. Held: displacement → move input.
    if (this.holder) {
      const p = pinchPoint(hands[this.holder]!) ?? a.center;
      const d = sub(p, a.center);
      // The Figma control is a user-facing vertical panel: horizontal drag strafes,
      // vertical drag drives forward/back in the world.
      const move = toMove(dot(d, joystickPanelRight(a)) / cfg.maxDisplacement, dot(d, joystickPanelUp(a)) / cfg.maxDisplacement);
      this.state = { phase: 'active', direction: directionOf(move), hand: this.holder, move, handle: p };
      return this.state;
    }

    // 4. Not held: arrows (turn) and hover.
    let hover: Handedness | null = null;
    for (const hand of ['right', 'left'] as const) {
      const h = hands[hand];
      if (!h) continue;
      const tip = h.joints['index-finger-tip'];
      if (tip) this.checkArrows(hand, tip, a, time);
      const near = pinchPoint(h) ?? tip;
      if (near && distance(near, a.center) <= cfg.hoverRadius) hover ??= hand;
    }

    const lit = this.highlight && time < this.highlight.until ? this.highlight : null;
    this.state = {
      phase: lit ? 'highlight' : hover ? 'hover' : 'default',
      direction: lit ? lit.dir : 'none',
      hand: hover,
      move: { x: 0, y: 0 },
      handle: a.center,
    };
    return this.state;
  }

  private checkArrows(hand: Handedness, tip: Vec3, a: JoystickAnchor, time: number): void {
    const panelRight = joystickPanelRight(a);
    for (const dir of ['left', 'right'] as const) {
      const sign = dir === 'right' ? 1 : -1;
      const arrow = {
        x: a.center.x + panelRight.x * cfg.arrowOffset * sign,
        y: a.center.y,
        z: a.center.z + panelRight.z * cfg.arrowOffset * sign,
      };
      const d = distance(tip, arrow);
      if (d > cfg.arrowRadius * 1.5) continue; // far from this arrow
      if (d <= cfg.arrowRadius && this.armed[hand] && time - this.lastTurnAt >= locomotionConfig.turn.cooldownMs) {
        this.armed[hand] = false;
        this.lastTurnAt = time;
        this.highlight = { dir, until: time + cfg.arrowHighlightMs };
        this.opts.onTurn?.(dir);
      }
      return; // still near an arrow: stay disarmed
    }
    this.armed[hand] = true; // left both arrows: can fire again
  }
}

function toMove(x: number, y: number): { x: number; y: number } {
  const mag = Math.hypot(x, y);
  if (mag < cfg.deadzone) return { x: 0, y: 0 };
  const clamped = Math.min(1, mag);
  const scaled = (clamped - cfg.deadzone) / (1 - cfg.deadzone);
  return { x: (x / mag) * scaled, y: (y / mag) * scaled };
}

function directionOf(m: { x: number; y: number }): JoystickDirection {
  if (m.x === 0 && m.y === 0) return 'none';
  return Math.abs(m.x) > Math.abs(m.y) ? (m.x > 0 ? 'right' : 'left') : m.y > 0 ? 'up' : 'down';
}

/**
 * Poke buttons: press flat world-space buttons with a fingertip. Generic — use it for the wrist menu,
 * popups, quiz options, any panel.
 *
 * Role:   Fingertip + panel pose + button rects → hover / press per button.
 * Input:  update(panel, fingertip | null, time) every frame. Buttons are rects in panel space (metres,
 *         origin = panel centre, +u right, +v up). The panel's `normal` points toward the user.
 * Output: PokeState { hovered, pressed } for drawing; options.onPress(id) once per press.
 * Rules:
 *   - A press only counts when the finger comes from the FRONT: it must hover the button first, then push
 *     through the surface. Reaching through from behind or sliding in sideways below the surface does nothing.
 *   - One press per touch: the finger must pull back (releaseDepth) or leave the button before it can fire again.
 *   - Small cooldown so a shaky finger doesn't double-press.
 * Porting: Pure TS. If you already have a poke/UI-ray system, keep only the rules above.
 */
import type { Vec3 } from '../core/types';
import { dot, sub } from '../core/vec';

export interface PanelPose {
  center: Vec3;
  /** Unit vectors. right × up = normal (normal points toward the user). */
  right: Vec3;
  up: Vec3;
  normal: Vec3;
}

export interface PokeButton {
  id: string;
  /** Centre in panel space (metres). */
  u: number;
  v: number;
  width: number;
  height: number;
  disabled?: boolean;
}

export interface PokeState {
  hovered: string | null;
  pressed: string | null;
}

export const pokeConfig = {
  /** Finger in front of the surface within this distance = hover. */
  hoverDepth: 0.04,
  /** Finger this close to (or past) the surface = press. */
  pressDepth: 0.006,
  /** Finger must come back this far out before the same button can fire again. */
  releaseDepth: 0.015,
  /** Ignore fingers this far behind the panel (reaching through it). */
  behindLimit: 0.03,
  /** Hit area grows by this margin around each button (fingers are imprecise). */
  margin: 0.004,
  cooldownMs: 250,
} as const;

export interface PokeOptions {
  onPress(id: string): void;
}

export function toPanelSpace(panel: PanelPose, p: Vec3): { u: number; v: number; d: number } {
  const r = sub(p, panel.center);
  return { u: dot(r, panel.right), v: dot(r, panel.up), d: dot(r, panel.normal) };
}

export class PokeButtons {
  private armedFor: string | null = null; // button that was hovered from the front
  private pressed: string | null = null;
  private lastPressAt = -Infinity;
  private state: PokeState = { hovered: null, pressed: null };

  constructor(private buttons: PokeButton[], private readonly opts: PokeOptions) {}

  setButtons(buttons: PokeButton[]): void {
    this.buttons = buttons;
  }

  /** True when the finger is near the panel — the host should pause features that use the same finger (e.g. teleport). */
  isEngaged(): boolean {
    return this.state.hovered !== null || this.state.pressed !== null;
  }

  reset(): void {
    this.armedFor = this.pressed = null;
    this.state = { hovered: null, pressed: null };
  }

  update(panel: PanelPose, fingertip: Vec3 | null, time: number): PokeState {
    if (!fingertip) { this.reset(); return this.state; }
    const { u, v, d } = toPanelSpace(panel, fingertip);
    const m = pokeConfig.margin;
    const hit = d > -pokeConfig.behindLimit
      ? this.buttons.find((b) => !b.disabled && Math.abs(u - b.u) <= b.width / 2 + m && Math.abs(v - b.v) <= b.height / 2 + m) ?? null
      : null;

    // Left the button or pulled back → re-arm.
    if (this.pressed && (hit?.id !== this.pressed || d > pokeConfig.releaseDepth)) this.pressed = null;

    if (!hit || d > pokeConfig.hoverDepth) {
      this.armedFor = null;
    } else if (d > pokeConfig.pressDepth) {
      // In front of the button: arm it (only if we're not still holding a press on it).
      if (!this.pressed) this.armedFor = hit.id;
    } else if (this.armedFor === hit.id && !this.pressed && time - this.lastPressAt >= pokeConfig.cooldownMs) {
      // Came from the front and reached the surface → press.
      this.pressed = hit.id;
      this.armedFor = null;
      this.lastPressAt = time;
      this.opts.onPress(hit.id);
    }

    const near = hit && d <= pokeConfig.hoverDepth ? hit.id : null;
    this.state = { hovered: near, pressed: this.pressed };
    return this.state;
  }
}

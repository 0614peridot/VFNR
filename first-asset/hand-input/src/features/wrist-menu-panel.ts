/**
 * Wrist menu panel: the buttons on the menu and what pressing them does.
 * (Figma: component `wristMenu` = taskPanel + quickTeleportPanel (spots 1–4) + actions (Settings, Exit lab))
 *
 * Role:   Place the panel above the left wrist facing the user, and turn right-index pokes into
 *         onTeleportSpot / onSettings / onExitLab.
 * Input:  update({ wrist, head, fingertip, time }) every frame while the menu is visible
 *         (visibility itself comes from wrist-menu.ts).
 * Output: WristMenuPanelState (pose + hovered/pressed/current spot) for drawing; callbacks on press.
 * Rules:
 *   - Layout comes straight from Figma pixels (WRIST_MENU_LAYOUT) × `metresPerPx`, so the 3D hit areas match
 *     the drawn design. If the Figma frame changes, update the numbers here.
 *   - Panel faces the head, but its orientation is frozen while the finger is near it, so it doesn't
 *     swing away under the finger when the user's head moves.
 *   - The current spot is shown as selected; pressing it again does nothing.
 * Porting: Pure TS. Your panel renderer draws from the state; your locomotion handles onTeleportSpot.
 */
import type { Vec3 } from '../core/types';
import { cross, normalize, sub, UP } from '../core/vec';
import { PokeButtons, type PanelPose, type PokeButton } from './poke-buttons';

/** Quick teleport spots, in the order of the Figma buttons 1–4 (keys 1–4 on desktop). */
export const QUICK_SPOTS = [
  { id: 'lobby', label: 'Lobby' },
  { id: 'bridge', label: 'Bridge' },
  { id: 'core', label: 'Core' },
  { id: 'cooling', label: 'Cooling' },
] as const;
export type QuickSpotId = (typeof QUICK_SPOTS)[number]['id'];

/** Figma `wristMenu` frame, in px (x, y = top-left inside the 264 × 435 frame). */
export const WRIST_MENU_LAYOUT = {
  width: 264,
  height: 435,
  taskPanel: { x: 0, y: 0, w: 264, h: 261 },
  quickTeleportPanel: { x: 0, y: 269, w: 264, h: 118 },
  buttons: [
    { id: 'spot:lobby', x: 16, y: 311, w: 52, h: 60 },
    { id: 'spot:bridge', x: 76, y: 311, w: 52, h: 60 },
    { id: 'spot:core', x: 136, y: 311, w: 52, h: 60 },
    { id: 'spot:cooling', x: 196, y: 311, w: 52, h: 60 },
    { id: 'settings', x: 0, y: 395, w: 128, h: 40 },
    { id: 'exit-lab', x: 136, y: 395, w: 128, h: 40 },
  ],
} as const;

export const wristPanelConfig = {
  /** 0.5 mm per Figma px → panel ≈ 13 × 22 cm, buttons ≈ 26 × 30 mm and 64 × 20 mm. */
  metresPerPx: 0.0005,
  /** Gap between the wrist and the bottom edge of the panel. */
  aboveWrist: 0.04,
  /** Pull the panel slightly toward the user so the hand doesn't cover the bottom row. */
  towardHead: 0.03,
} as const;

export interface WristMenuPanelOptions {
  onTeleportSpot(spot: QuickSpotId): void;
  onSettings?(): void;
  onExitLab?(): void;
  metresPerPx?: number;
}

export interface WristMenuPanelState {
  pose: PanelPose;
  /** Panel size in metres (for the renderer). */
  size: { width: number; height: number };
  hovered: string | null;
  pressed: string | null;
  currentSpot: QuickSpotId | null;
}

/** Convert the Figma layout to poke buttons in panel space (metres, centre origin, +v up). */
export function layoutButtons(metresPerPx: number): PokeButton[] {
  const L = WRIST_MENU_LAYOUT;
  return L.buttons.map((b) => ({
    id: b.id,
    u: (b.x + b.w / 2 - L.width / 2) * metresPerPx,
    v: (L.height / 2 - (b.y + b.h / 2)) * metresPerPx,
    width: b.w * metresPerPx,
    height: b.h * metresPerPx,
  }));
}

/** Panel above the wrist, upright, facing the head. */
export function wristPanelPose(wrist: Vec3, head: Vec3, height: number, faceFrom?: Pick<PanelPose, 'right' | 'up' | 'normal'>): PanelPose {
  const c = wristPanelConfig;
  const flat = normalize({ x: head.x - wrist.x, y: 0, z: head.z - wrist.z });
  const center = {
    x: wrist.x + flat.x * c.towardHead,
    y: wrist.y + c.aboveWrist + height / 2,
    z: wrist.z + flat.z * c.towardHead,
  };
  if (faceFrom) return { center, ...faceFrom };
  const normal = normalize(sub(head, center));
  const right = normalize(cross(UP, normal));
  const up = cross(normal, right);
  return { center, right, up, normal };
}

export class WristMenuPanel {
  private readonly poke: PokeButtons;
  private readonly scale: number;
  private currentSpot: QuickSpotId | null = 'lobby';
  private state: WristMenuPanelState | null = null;

  constructor(private readonly opts: WristMenuPanelOptions) {
    this.scale = opts.metresPerPx ?? wristPanelConfig.metresPerPx;
    this.poke = new PokeButtons(layoutButtons(this.scale), { onPress: (id) => this.press(id) });
    this.syncDisabled();
  }

  /** Call after any teleport (keys, teleport gesture) so the menu shows where the user is. null = none. */
  setCurrentSpot(spot: QuickSpotId | null): void {
    this.currentSpot = spot;
    this.syncDisabled();
  }

  /** Finger is near the panel → keep the menu open and pause teleport / grab for that hand. */
  isEngaged(): boolean {
    return this.poke.isEngaged();
  }

  /** Call when the menu hides. */
  reset(): void {
    this.poke.reset();
    this.state = null;
  }

  update(input: { wrist: Vec3; head: Vec3; fingertip: Vec3 | null; time: number }): WristMenuPanelState {
    const L = WRIST_MENU_LAYOUT;
    const size = { width: L.width * this.scale, height: L.height * this.scale };
    const freeze = this.state && this.poke.isEngaged() ? this.state.pose : undefined;
    const pose = wristPanelPose(input.wrist, input.head, size.height, freeze);
    const s = this.poke.update(pose, input.fingertip, input.time);
    this.state = { pose, size, hovered: s.hovered, pressed: s.pressed, currentSpot: this.currentSpot };
    return this.state;
  }

  private press(id: string): void {
    if (id.startsWith('spot:')) {
      const spot = id.slice(5) as QuickSpotId;
      if (spot === this.currentSpot) return;
      this.setCurrentSpot(spot);
      this.opts.onTeleportSpot(spot);
    } else if (id === 'settings') this.opts.onSettings?.();
    else if (id === 'exit-lab') this.opts.onExitLab?.();
  }

  private syncDisabled(): void {
    this.poke.setButtons(layoutButtons(this.scale).map((b) => ({ ...b, disabled: b.id === `spot:${this.currentSpot}` })));
  }
}

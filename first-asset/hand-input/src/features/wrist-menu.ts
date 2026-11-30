/**
 * Wrist menu: left palm up → show, palm down → hide.  (Figma: wristMenu, Tutorial - wrist menu)
 *
 * Role:   Decide when the wrist menu is visible and where to anchor it.
 * Input:  update() every XR frame with the left hand's HandFrame (or null) and the GestureTracker.
 * Output: onShow / onHide on visibility changes, onAnchor every visible frame.
 * Rule from the design: while a task popup is shown, the wrist menu stays hidden → setSuppressed(true).
 * Host provides: the menu itself (Three.js panel). Buttons + poke: wrist-menu-panel.ts.
 * Porting: ~50 lines. Keep the suppression rule.
 */
import { palmNormal } from '../core/detect-palm-up';
import type { GestureTracker } from '../core/gesture-events';
import type { HandFrame, Handedness, Vec3 } from '../core/types';

export interface WristMenuOptions {
  hand?: Handedness;
  onShow(): void;
  onHide(): void;
  /** Place the panel: e.g. wrist + palmNormal * 0.08 m, rotated to face the camera. */
  onAnchor?(wrist: Vec3, palmNormal: Vec3): void;
}

export class WristMenu {
  private readonly hand: Handedness;
  private visible = false;
  private suppressed = false;
  private held = false;

  constructor(private readonly opts: WristMenuOptions) {
    this.hand = opts.hand ?? 'left';
  }

  /** true while a task popup (or any blocking popup) is on screen. */
  setSuppressed(suppressed: boolean): void {
    this.suppressed = suppressed;
    if (suppressed) this.setVisible(false);
  }

  /**
   * true while the other hand's finger is on the menu (WristMenuPanel.isEngaged()). Keeps the menu open even if the
   * palm tilts a little during the poke — otherwise the menu would vanish under the finger.
   */
  setHeld(held: boolean): void {
    this.held = held;
  }

  isVisible(): boolean {
    return this.visible;
  }

  update(frame: HandFrame | null, tracker: GestureTracker): void {
    const wanted = !this.suppressed && !!frame && (tracker.isActive(this.hand, 'palmUp') || (this.visible && this.held));
    this.setVisible(wanted);
    if (!this.visible || !frame) return;

    const wrist = frame.joints['wrist'];
    const normal = palmNormal(frame);
    if (wrist && normal) this.opts.onAnchor?.(wrist, normal);
  }

  private setVisible(v: boolean): void {
    if (v === this.visible) return;
    this.visible = v;
    if (v) this.opts.onShow();
    else this.opts.onHide();
  }
}

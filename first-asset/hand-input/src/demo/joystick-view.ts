/**
 * DEMO ONLY — placeholder 3D drawing of the virtual joystick. Replace with the Figma `controller` component.
 * Maps JoystickState.phase / direction to colors the same way the Figma variants do
 * (default → hover → active → highlight).
 */
import * as THREE from 'three';
import type { JoystickAnchor } from '../locomotion/joystick-anchor';
import { locomotionConfig } from '../locomotion/locomotion-config';
import type { JoystickState } from '../locomotion/virtual-joystick';
import { color } from '../../../design-system/build/tokens';

const PANEL = color.bg.neutral.hex;
const PANEL_ALPHA = color.bg.neutral.alpha;
const ACCENT = color.bg.accent.hex;
const WHITE = color.icon.primary.hex;
const IDLE_ALPHA = color.icon.tertiary.alpha;

export class JoystickView {
  readonly object = new THREE.Group();
  private readonly frame = new THREE.Group(); // oriented like the anchor
  private readonly base: THREE.Mesh<THREE.CircleGeometry, THREE.MeshBasicMaterial>;
  private readonly ring: THREE.Mesh<THREE.RingGeometry, THREE.MeshBasicMaterial>;
  private readonly handle: THREE.Mesh<THREE.SphereGeometry, THREE.MeshBasicMaterial>;
  private readonly arrows: Record<'left' | 'right', THREE.Mesh<THREE.ConeGeometry, THREE.MeshBasicMaterial>>;

  constructor() {
    const j = locomotionConfig.joystick;
    const flat = (m: THREE.Object3D) => { m.rotation.x = -Math.PI / 2; return m; };
    this.base = new THREE.Mesh(new THREE.CircleGeometry(j.maxDisplacement + 0.01, 40), new THREE.MeshBasicMaterial({ color: PANEL, transparent: true, opacity: PANEL_ALPHA, side: THREE.DoubleSide }));
    this.ring = new THREE.Mesh(new THREE.RingGeometry(j.maxDisplacement + 0.006, j.maxDisplacement + 0.01, 48), new THREE.MeshBasicMaterial({ color: WHITE, transparent: true, opacity: IDLE_ALPHA, side: THREE.DoubleSide }));
    this.frame.add(flat(this.base), flat(this.ring));

    const arrow = (sign: number) => {
      const m = new THREE.Mesh(new THREE.ConeGeometry(j.arrowRadius * 0.6, j.arrowRadius * 1.2, 3), new THREE.MeshBasicMaterial({ color: WHITE, transparent: true, opacity: color.icon.secondary.alpha }));
      m.position.x = j.arrowOffset * sign;
      m.rotation.z = -sign * (Math.PI / 2); // tip points outward
      this.frame.add(m);
      return m;
    };
    this.arrows = { left: arrow(-1), right: arrow(1) };

    this.handle = new THREE.Mesh(new THREE.SphereGeometry(0.018, 20, 14), new THREE.MeshBasicMaterial({ color: WHITE }));
    this.object.add(this.frame, this.handle);
    this.object.visible = false;
  }

  update(anchor: JoystickAnchor | null, s: JoystickState): void {
    this.object.visible = !!anchor;
    if (!anchor) return;
    this.frame.position.set(anchor.center.x, anchor.center.y, anchor.center.z);
    this.frame.rotation.y = Math.atan2(-anchor.forward.x, -anchor.forward.z);

    const engaged = s.phase === 'hover' || s.phase === 'active';
    this.ring.material.opacity = engaged ? color.icon.secondary.alpha : IDLE_ALPHA;
    this.ring.material.color.set(s.phase === 'active' ? ACCENT : WHITE);
    this.handle.material.color.set(s.phase === 'active' ? ACCENT : WHITE);
    const h = s.handle ?? anchor.center;
    this.handle.position.set(h.x, s.phase === 'active' ? h.y : anchor.center.y + 0.012, h.z);

    for (const dir of ['left', 'right'] as const) {
      const lit = s.phase === 'highlight' && s.direction === dir;
      this.arrows[dir].material.color.set(lit ? ACCENT : WHITE);
      this.arrows[dir].material.opacity = lit ? color.icon.primary.alpha : s.phase === 'active' ? color.icon.disabled.alpha : color.icon.secondary.alpha;
    }
  }
}

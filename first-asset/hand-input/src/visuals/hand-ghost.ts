/**
 * Ghost hand: a translucent hand shape + crisp white bone lines, so users always see where their
 * tracked hand is (including through objects).
 *
 * Role:   Draw one HandFrame. Three.js only; no gesture logic.
 * Input:  update(frame | null, { pinching }) every XR frame. Joints must be in the same space as the
 *         object's parent (scene root when the reference space is offset, see webxr-reference-space.ts).
 * Output: `object` — add it to the scene once per hand.
 * Look:   ghost = white capsules + joints at low opacity (no depth write)
 *         lines = white, drawn on top (depthTest off) so the hand is visible even when occluded
 *         pinch = small white dot between thumb and index while pinching
 * Porting: Self-contained. Swap colors / opacity via options; or replace with your own hand renderer and
 *          keep only HAND_BONES.
 */
import * as THREE from 'three';
import { HAND_BONES } from '../core/hand-skeleton';
import { JOINT_NAMES, type HandFrame, type Vec3 } from '../core/types';

export interface HandGhostOptions {
  lineColor?: THREE.ColorRepresentation;
  lineOpacity?: number;
  ghostColor?: THREE.ColorRepresentation;
  ghostOpacity?: number;
  /** Capsule radius (m). Real fingers are ~0.008–0.01. */
  boneRadius?: number;
}

const Y_AXIS = new THREE.Vector3(0, 1, 0);

export class HandGhost {
  readonly object = new THREE.Group();
  private readonly lines: THREE.LineSegments;
  private readonly bones: THREE.InstancedMesh;
  private readonly joints: THREE.InstancedMesh;
  private readonly pinchDot: THREE.Mesh;
  private readonly radius: number;
  private readonly m = new THREE.Matrix4();
  private readonly a = new THREE.Vector3();
  private readonly b = new THREE.Vector3();
  private readonly q = new THREE.Quaternion();
  private readonly s = new THREE.Vector3();

  constructor(opts: HandGhostOptions = {}) {
    this.radius = opts.boneRadius ?? 0.009;
    const ghost = new THREE.MeshBasicMaterial({
      color: opts.ghostColor ?? 0xffffff,
      transparent: true,
      opacity: opts.ghostOpacity ?? 0.18,
      depthWrite: false,
    });

    this.bones = new THREE.InstancedMesh(new THREE.CylinderGeometry(1, 1, 1, 10, 1, true), ghost, HAND_BONES.length);
    this.joints = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 12, 8), ghost, JOINT_NAMES.length);

    const lineGeo = new THREE.BufferGeometry();
    lineGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(HAND_BONES.length * 6), 3));
    this.lines = new THREE.LineSegments(
      lineGeo,
      new THREE.LineBasicMaterial({ color: opts.lineColor ?? 0xffffff, transparent: true, opacity: opts.lineOpacity ?? 0.95, depthTest: false }),
    );
    this.lines.renderOrder = 10;

    this.pinchDot = new THREE.Mesh(
      new THREE.SphereGeometry(0.006, 12, 8),
      new THREE.MeshBasicMaterial({ color: opts.lineColor ?? 0xffffff, depthTest: false }),
    );
    this.pinchDot.renderOrder = 11;

    for (const o of [this.bones, this.joints, this.lines, this.pinchDot]) o.frustumCulled = false;
    this.object.add(this.bones, this.joints, this.lines, this.pinchDot);
    this.object.visible = false;
  }

  update(frame: HandFrame | null, state: { pinching?: boolean } = {}): void {
    this.object.visible = !!frame;
    if (!frame) return;
    const J = frame.joints;

    // Bones: capsules + line segments.
    const pos = this.lines.geometry.getAttribute('position') as THREE.BufferAttribute;
    let drawn = 0;
    HAND_BONES.forEach(([from, to], i) => {
      const p = J[from];
      const q = J[to];
      if (!p || !q) {
        pos.setXYZ(i * 2, 0, 0, 0);
        pos.setXYZ(i * 2 + 1, 0, 0, 0);
        this.bones.setMatrixAt(i, this.m.makeScale(0, 0, 0));
        return;
      }
      pos.setXYZ(i * 2, p.x, p.y, p.z);
      pos.setXYZ(i * 2 + 1, q.x, q.y, q.z);
      this.capsule(i, p, q);
      drawn++;
    });
    pos.needsUpdate = true;
    this.bones.instanceMatrix.needsUpdate = true;

    // Joints: small spheres, slightly larger at the tips.
    JOINT_NAMES.forEach((name, i) => {
      const p = J[name];
      const r = p ? this.radius * (name.endsWith('tip') ? 1.1 : 1) : 0;
      this.joints.setMatrixAt(i, this.m.compose(this.a.set(p?.x ?? 0, p?.y ?? 0, p?.z ?? 0), this.q.identity(), this.s.setScalar(r)));
    });
    this.joints.instanceMatrix.needsUpdate = true;

    // Pinch feedback.
    const t = J['thumb-tip'];
    const ix = J['index-finger-tip'];
    this.pinchDot.visible = !!(state.pinching && t && ix);
    if (this.pinchDot.visible) this.pinchDot.position.set((t!.x + ix!.x) / 2, (t!.y + ix!.y) / 2, (t!.z + ix!.z) / 2);

    this.object.visible = drawn > 0;
  }

  dispose(): void {
    this.object.traverse((o) => {
      if (o instanceof THREE.Mesh || o instanceof THREE.LineSegments) {
        o.geometry.dispose();
        (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => m.dispose());
      }
    });
  }

  private capsule(i: number, p: Vec3, q: Vec3): void {
    this.a.set(p.x, p.y, p.z);
    this.b.set(q.x, q.y, q.z);
    const len = this.a.distanceTo(this.b);
    const dir = this.b.clone().sub(this.a).normalize();
    this.q.setFromUnitVectors(Y_AXIS, dir);
    this.a.add(this.b).multiplyScalar(0.5);
    this.bones.setMatrixAt(i, this.m.compose(this.a, this.q, this.s.set(this.radius, len, this.radius)));
  }
}

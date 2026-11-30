/**
 * Figma `controller`, rendered as a head-relative world-space panel.
 * The panel lives in the vertical plane facing the viewer; joystick input uses the same axes.
 */
import * as THREE from 'three';
import { joystickPanelNormal, joystickPanelRight, joystickPanelUp, type JoystickAnchor } from '../locomotion/joystick-anchor';
import { locomotionConfig } from '../locomotion/locomotion-config';
import type { JoystickDirection, JoystickState } from '../locomotion/virtual-joystick';
import { color } from '../../../design-system/build/tokens';

const PX = 0.001;
const CONTROLLER_SIZE = 180 * PX;
const ARROW_WIDTH = 54.0157 * PX;
const ARROW_HEIGHT = 109.565 * PX;
const ARROW_OFFSET = 53 * PX;
const HANDLE_SIZE = 40 * PX;
const LAYER_Z = 0.0005;
const assetUrl = (name: string) => new URL(`ui/tutorial-control/${name}`, document.baseURI).href;

type ArrowDirection = Exclude<JoystickDirection, 'none'>;

function textureMaterial(name: string): THREE.MeshBasicMaterial {
  const texture = new THREE.TextureLoader().load(assetUrl(name));
  texture.colorSpace = THREE.SRGBColorSpace;
  return new THREE.MeshBasicMaterial({
    map: texture,
    transparent: true,
    depthTest: false,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
}

function texturePlane(name: string, width: number, height: number): THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial> {
  return new THREE.Mesh(new THREE.PlaneGeometry(width, height), textureMaterial(name));
}

export class JoystickView {
  readonly object = new THREE.Group();
  private readonly frame = new THREE.Group();
  private readonly handle = new THREE.Group();
  private readonly handleBody: THREE.Mesh<THREE.CylinderGeometry, THREE.MeshBasicMaterial>;
  private readonly handleCap: THREE.Mesh<THREE.CircleGeometry, THREE.MeshBasicMaterial>;
  private readonly arrows = {} as Record<ArrowDirection, THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>>;
  private readonly selectedArrows = {} as Record<ArrowDirection, THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>>;

  constructor() {
    const background = texturePlane('controller-bg.svg', CONTROLLER_SIZE, CONTROLLER_SIZE);
    background.renderOrder = 20;
    this.frame.add(background);

    this.addArrow('right', 0, ARROW_OFFSET, 0);
    this.addArrow('left', Math.PI, -ARROW_OFFSET, 0);
    this.addArrow('up', Math.PI / 2, 0, ARROW_OFFSET);
    this.addArrow('down', -Math.PI / 2, 0, -ARROW_OFFSET);

    const handleRim = new THREE.Mesh(
      new THREE.CylinderGeometry(HANDLE_SIZE * 0.58, HANDLE_SIZE * 0.58, 8 * PX, 48),
      new THREE.MeshBasicMaterial({
        color: color.bg.sunken.hex,
        transparent: true,
        opacity: color.bg.sunken.alpha,
        depthTest: false,
        depthWrite: false,
      }),
    );
    handleRim.rotation.x = Math.PI / 2;
    handleRim.position.z = 5 * PX;
    handleRim.renderOrder = 22;

    this.handleBody = new THREE.Mesh(
      new THREE.CylinderGeometry(HANDLE_SIZE / 2, HANDLE_SIZE / 2, 12 * PX, 48),
      new THREE.MeshBasicMaterial({
        color: color.bg.strong.hex,
        transparent: true,
        opacity: color.bg.strong.alpha,
        depthTest: false,
        depthWrite: false,
      }),
    );
    this.handleBody.rotation.x = Math.PI / 2;
    this.handleBody.position.z = 10 * PX;
    this.handleBody.renderOrder = 23;

    this.handleCap = new THREE.Mesh(
      new THREE.CircleGeometry(HANDLE_SIZE / 2, 48),
      new THREE.MeshBasicMaterial({
        color: color.bg.emphasis.hex,
        transparent: true,
        opacity: color.bg.emphasis.alpha,
        depthTest: false,
        depthWrite: false,
      }),
    );
    this.handleCap.position.z = 16.1 * PX;
    this.handleCap.renderOrder = 24;

    const moveIcon = texturePlane('gesture-move.svg', 24 * PX, 24 * PX);
    moveIcon.position.z = 17 * PX;
    moveIcon.renderOrder = 25;
    this.handle.add(handleRim, this.handleBody, this.handleCap, moveIcon);
    this.handle.position.z = LAYER_Z;
    this.frame.add(this.handle);

    this.object.add(this.frame);
    this.object.visible = false;
  }

  update(anchor: JoystickAnchor | null, state: JoystickState): void {
    this.object.visible = !!anchor;
    if (!anchor) return;

    this.frame.position.set(anchor.center.x, anchor.center.y, anchor.center.z);
    const panelRight = joystickPanelRight(anchor);
    const right = new THREE.Vector3(panelRight.x, panelRight.y, panelRight.z);
    const panelUp = joystickPanelUp(anchor);
    const up = new THREE.Vector3(panelUp.x, panelUp.y, panelUp.z);
    const panelNormal = joystickPanelNormal(anchor);
    const towardViewer = new THREE.Vector3(panelNormal.x, panelNormal.y, panelNormal.z);
    this.frame.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(right, up, towardViewer));

    const active = state.phase === 'active';
    this.handle.position.set(
      state.move.x * locomotionConfig.joystick.maxDisplacement,
      state.move.y * locomotionConfig.joystick.maxDisplacement,
      LAYER_Z,
    );
    const handleSelected = active || state.hand !== null;
    this.handleBody.material.color.set(handleSelected ? color.bg.highlight.hex : color.bg.strong.hex);
    this.handleCap.material.color.set(handleSelected ? color.bg.highlight.hex : color.bg.emphasis.hex);
    this.handle.scale.setScalar(handleSelected ? 1.25 : 1);

    for (const direction of ['up', 'right', 'down', 'left'] as const) {
      const highlighted = state.phase === 'highlight' && state.direction === direction;
      const selected = state.direction === direction && (active || highlighted);
      this.arrows[direction].material.opacity = highlighted ? 1 : active ? 0.55 : 1;
      this.arrows[direction].scale.setScalar(highlighted ? 1.035 : 1);
      this.selectedArrows[direction].visible = selected;
      this.selectedArrows[direction].scale.setScalar(highlighted ? 1.035 : 1);
    }
  }

  private addArrow(direction: ArrowDirection, rotation: number, x: number, y: number): void {
    const filename = direction === 'up' ? 'top' : direction === 'down' ? 'bottom' : direction;
    const arrow = texturePlane(`arrow-${filename}.svg`, ARROW_WIDTH, ARROW_HEIGHT);
    arrow.position.set(x, y, LAYER_Z);
    arrow.rotation.z = rotation;
    arrow.renderOrder = 21;
    this.arrows[direction] = arrow;
    const selectedArrow = texturePlane('arrow-highlight.svg', ARROW_WIDTH, ARROW_HEIGHT);
    selectedArrow.position.set(x, y, LAYER_Z * 2);
    selectedArrow.rotation.z = rotation;
    selectedArrow.renderOrder = 22;
    selectedArrow.visible = false;
    this.selectedArrows[direction] = selectedArrow;
    this.frame.add(arrow, selectedArrow);
  }
}

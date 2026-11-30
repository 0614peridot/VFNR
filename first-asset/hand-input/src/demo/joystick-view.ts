/**
 * Figma `controller` + `instructionChip`, rendered as a head-relative world-space panel.
 * The panel lives in the vertical plane facing the viewer; joystick input uses the same axes.
 */
import * as THREE from 'three';
import type { JoystickAnchor } from '../locomotion/joystick-anchor';
import { locomotionConfig } from '../locomotion/locomotion-config';
import type { JoystickDirection, JoystickState } from '../locomotion/virtual-joystick';
import { color, radius, space, typography } from '../../../design-system/build/tokens';

const PX = 0.001;
const CONTROLLER_SIZE = 180 * PX;
const ARROW_WIDTH = 54.0157 * PX;
const ARROW_HEIGHT = 109.565 * PX;
const ARROW_OFFSET = 53 * PX;
const HANDLE_SIZE = 40 * PX;
const CHIP_WIDTH = 255 * PX;
const CHIP_HEIGHT = 49 * PX;
const CHIP_Y = 124 * PX;
const LAYER_Z = 0.0005;
const assetUrl = (name: string) => new URL(`ui/tutorial-control/${name}`, document.baseURI).href;

type ArrowDirection = Exclude<JoystickDirection, 'none'>;

function textureMaterial(name: string, opacity = 1): THREE.MeshBasicMaterial {
  const texture = new THREE.TextureLoader().load(assetUrl(name));
  texture.colorSpace = THREE.SRGBColorSpace;
  return new THREE.MeshBasicMaterial({
    map: texture,
    transparent: true,
    opacity,
    depthTest: false,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
}

function texturePlane(name: string, width: number, height: number): THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial> {
  return new THREE.Mesh(new THREE.PlaneGeometry(width, height), textureMaterial(name));
}

function roundedRect(width: number, height: number, cornerRadius: number): THREE.ShapeGeometry {
  const x = -width / 2;
  const y = -height / 2;
  const r = Math.min(cornerRadius, width / 2, height / 2);
  const shape = new THREE.Shape();
  shape.moveTo(x + r, y);
  shape.lineTo(x + width - r, y);
  shape.quadraticCurveTo(x + width, y, x + width, y + r);
  shape.lineTo(x + width, y + height - r);
  shape.quadraticCurveTo(x + width, y + height, x + width - r, y + height);
  shape.lineTo(x + r, y + height);
  shape.quadraticCurveTo(x, y + height, x, y + height - r);
  shape.lineTo(x, y + r);
  shape.quadraticCurveTo(x, y, x + r, y);
  return new THREE.ShapeGeometry(shape);
}

function labelTexture(text: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 430;
  canvas.height = 64;
  const context = canvas.getContext('2d');
  if (context) {
    context.clearRect(0, 0, canvas.width, canvas.height);
    context.fillStyle = color.text.primary.hex;
    context.font = `${typography.label.md.fontWeight} ${typography.label.md.fontSize * 2}px "${typography.label.md.fontFamily}", system-ui, sans-serif`;
    context.textBaseline = 'middle';
    context.fillText(text, 2, canvas.height / 2);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

export class JoystickView {
  readonly object = new THREE.Group();
  private readonly frame = new THREE.Group();
  private readonly handle = new THREE.Group();
  private readonly handleDisc: THREE.Mesh<THREE.CircleGeometry, THREE.MeshBasicMaterial>;
  private readonly arrows = {} as Record<ArrowDirection, THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>>;
  private readonly label: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  private labelText = '';

  constructor() {
    const background = texturePlane('controller-bg.svg', CONTROLLER_SIZE, CONTROLLER_SIZE);
    background.renderOrder = 20;
    this.frame.add(background);

    this.addArrow('right', 0, ARROW_OFFSET, 0);
    this.addArrow('left', Math.PI, -ARROW_OFFSET, 0);
    this.addArrow('up', Math.PI / 2, 0, ARROW_OFFSET);
    this.addArrow('down', -Math.PI / 2, 0, -ARROW_OFFSET);

    this.handleDisc = new THREE.Mesh(
      new THREE.CircleGeometry(HANDLE_SIZE / 2, 48),
      new THREE.MeshBasicMaterial({ color: color.bg.emphasis.hex, transparent: true, opacity: color.bg.emphasis.alpha, depthTest: false, depthWrite: false }),
    );
    const moveIcon = texturePlane('gesture-move.svg', 24 * PX, 24 * PX);
    moveIcon.position.z = LAYER_Z;
    this.handle.add(this.handleDisc, moveIcon);
    this.handle.position.z = LAYER_Z * 3;
    this.handleDisc.renderOrder = 23;
    moveIcon.renderOrder = 24;
    this.frame.add(this.handle);

    const chip = new THREE.Group();
    const chipBackground = new THREE.Mesh(
      roundedRect(CHIP_WIDTH, CHIP_HEIGHT, radius.lg * PX),
      new THREE.MeshBasicMaterial({ color: color.bg.accentTranslucent.hex, transparent: true, opacity: color.bg.accentTranslucent.alpha, depthTest: false, depthWrite: false }),
    );
    chipBackground.renderOrder = 20;

    const iconBackground = new THREE.Mesh(
      new THREE.CircleGeometry(14.5 * PX, 32),
      new THREE.MeshBasicMaterial({ color: color.bg.subtleHover.hex, transparent: true, opacity: color.bg.subtleHover.alpha, depthTest: false, depthWrite: false }),
    );
    iconBackground.position.set(-CHIP_WIDTH / 2 + space['20'] * PX + 14.5 * PX, 0, LAYER_Z);
    iconBackground.renderOrder = 21;
    const pinchIcon = texturePlane('gesture-pinch.svg', 24 * PX, 24 * PX);
    pinchIcon.position.copy(iconBackground.position);
    pinchIcon.position.z = LAYER_Z * 2;
    pinchIcon.renderOrder = 22;

    this.label = new THREE.Mesh(
      new THREE.PlaneGeometry(178 * PX, 32 * PX),
      new THREE.MeshBasicMaterial({ transparent: true, depthTest: false, depthWrite: false }),
    );
    this.label.position.set(30 * PX, 0, LAYER_Z * 2);
    this.label.renderOrder = 22;
    chip.add(chipBackground, iconBackground, pinchIcon, this.label);
    chip.position.set(0, CHIP_Y, LAYER_Z);
    this.frame.add(chip);

    this.setLabel('Pinch to grab the button');
    void document.fonts?.load(`500 ${typography.label.md.fontSize}px "${typography.label.md.fontFamily}"`).then(() => {
      const text = this.labelText;
      this.labelText = '';
      this.setLabel(text);
    });
    this.object.add(this.frame);
    this.object.visible = false;
  }

  update(anchor: JoystickAnchor | null, state: JoystickState): void {
    this.object.visible = !!anchor;
    if (!anchor) return;

    this.frame.position.set(anchor.center.x, anchor.center.y, anchor.center.z);
    const right = new THREE.Vector3(anchor.right.x, anchor.right.y, anchor.right.z);
    const up = new THREE.Vector3(0, 1, 0);
    const towardViewer = new THREE.Vector3(-anchor.forward.x, 0, -anchor.forward.z);
    this.frame.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(right, up, towardViewer));

    const active = state.phase === 'active';
    this.handle.position.set(
      state.move.x * locomotionConfig.joystick.maxDisplacement,
      state.move.y * locomotionConfig.joystick.maxDisplacement,
      LAYER_Z * 3,
    );
    this.handleDisc.material.color.set(active ? color.bg.accentHover.hex : color.bg.emphasis.hex);
    this.setLabel(active ? 'Move the button to navigate' : 'Pinch to grab the button');

    for (const direction of ['up', 'right', 'down', 'left'] as const) {
      const highlighted = state.phase === 'highlight' && state.direction === direction;
      this.arrows[direction].material.opacity = highlighted ? 1 : active ? 0.55 : 1;
      this.arrows[direction].scale.setScalar(highlighted ? 1.035 : 1);
    }
  }

  private addArrow(direction: ArrowDirection, rotation: number, x: number, y: number): void {
    const filename = direction === 'up' ? 'top' : direction === 'down' ? 'bottom' : direction;
    const arrow = texturePlane(`arrow-${filename}.svg`, ARROW_WIDTH, ARROW_HEIGHT);
    arrow.position.set(x, y, LAYER_Z);
    arrow.rotation.z = rotation;
    arrow.renderOrder = 21;
    this.arrows[direction] = arrow;
    this.frame.add(arrow);
  }

  private setLabel(text: string): void {
    if (this.labelText === text) return;
    this.labelText = text;
    this.label.material.map?.dispose();
    this.label.material.map = labelTexture(text);
    this.label.material.needsUpdate = true;
  }
}

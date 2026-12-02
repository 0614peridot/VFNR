import * as THREE from 'three';
import { color, radius, size, space, typography } from '../../design-system/build/tokens';
import { PokeButtons, type PanelPose, type PokeButton } from '../../hand-input/src/features/poke-buttons';
import type { Vec3 } from '../../hand-input/src/core/types';
import { cross, normalize, scale } from '../../hand-input/src/core/vec';
import type { TutorialController, TutorialSnapshot } from './tutorial-controller';
import { tutorialAssets, type TutorialAction, type TutorialStepKind } from './tutorial-data';

const METRES_PER_PX = 0.001;
const RENDER_SCALE = 2;
const PANEL_DISTANCE = 0.55;
const UP: Vec3 = { x: 0, y: 1, z: 0 };

const rgba = (token: { hex: string; alpha: number }) => {
  const n = Number.parseInt(token.hex.slice(1), 16);
  return `rgba(${n >> 16}, ${(n >> 8) & 255}, ${n & 255}, ${token.alpha})`;
};

const palette = {
  panel: rgba(color.bg.panel),
  primary: color.text.primary.hex,
  secondary: rgba(color.text.secondary),
  tertiary: rgba(color.text.tertiary),
  inverse: color.text.inverse.hex,
  accent: color.bg.accent.hex,
  accentHover: color.bg.accentHover.hex,
  overlay: rgba(color.bg.overlay),
  subtle: rgba(color.bg.subtle),
  subtleHover: rgba(color.bg.subtleHover),
  inverseBg: color.bg.inverse.hex,
  accentSubtle: color.bg.accentSubtle.hex,
  border: rgba(color.border.default),
  borderHover: rgba(color.border.hover),
  borderAccent: color.border.accentSubtle.hex,
  sunken: rgba(color.bg.sunken),
  danger: color.bg.danger.hex,
  dangerSubtle: color.bg.dangerSubtle.hex,
  borderDanger: color.border.dangerSubtle.hex,
};

const panelSize = (snapshot: TutorialSnapshot) => {
  const kind = snapshot.step.kind;
  if (kind === 'about') return { width: 720, height: 330 };
  if (kind === 'video') return { width: 720, height: 458 };
  if (kind === 'intro') return { width: 543, height: 215 };
  if (kind === 'welcome') return { width: 543, height: 253 };
  if (kind === 'quiz' && snapshot.showHint) return { width: 543, height: 565 };
  return { width: 543, height: 497 };
};

type LoadedImages = Record<keyof typeof tutorialAssets, HTMLImageElement>;

export class TutorialWorldPanel {
  readonly object: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  private readonly canvas = document.createElement('canvas');
  private readonly context = this.canvas.getContext('2d')!;
  private readonly texture = new THREE.CanvasTexture(this.canvas);
  private readonly images = {} as LoadedImages;
  private readonly poke: PokeButtons;
  private snapshot: TutorialSnapshot;
  private pose: PanelPose | null = null;
  private hovered: string | null = null;
  private pressed: string | null = null;
  private enabled = false;
  private buttons: PokeButton[] = [];
  private width = 543;
  private height = 253;

  constructor(private readonly controller: TutorialController) {
    this.snapshot = controller.snapshot();
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.object = new THREE.Mesh(
      new THREE.PlaneGeometry(1, 1),
      new THREE.MeshBasicMaterial({ map: this.texture, transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide }),
    );
    this.object.renderOrder = 9;
    this.object.visible = false;
    this.poke = new PokeButtons([], { onPress: (id) => this.press(id) });
    for (const [name, src] of Object.entries(tutorialAssets) as [keyof typeof tutorialAssets, string][]) {
      const image = new Image();
      image.onload = () => this.draw();
      image.src = src;
      this.images[name] = image;
    }
    void document.fonts?.ready.then(() => this.draw());
    controller.subscribe((snapshot) => {
      this.snapshot = snapshot;
      this.pose = null;
      this.poke.reset();
      this.draw();
      this.syncVisibility();
    });
  }

  setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    if (!enabled) {
      this.pose = null;
      this.poke.reset();
    }
    this.syncVisibility();
  }

  isEngaged(): boolean {
    return this.poke.isEngaged();
  }

  update(input: { head: { position: Vec3; forward: Vec3 }; fingertip: Vec3 | null; time: number }): void {
    if (!this.enabled || !this.snapshot.active) return;
    if (!this.pose) this.place(input.head.position, input.head.forward);
    const state = this.poke.update(this.pose!, input.fingertip, input.time);
    if (state.hovered !== this.hovered || state.pressed !== this.pressed) {
      this.hovered = state.hovered;
      this.pressed = state.pressed;
      this.draw();
    }
  }

  private place(head: Vec3, forward: Vec3): void {
    const horizontalLength = Math.hypot(forward.x, forward.z);
    const flatForward = horizontalLength > 0.01
      ? normalize({ x: forward.x, y: 0, z: forward.z })
      : { x: 0, y: 0, z: -1 };
    const normal = scale(flatForward, -1);
    const right = normalize(cross(UP, normal));
    const up = cross(normal, right);
    const center = {
      x: head.x + flatForward.x * PANEL_DISTANCE,
      y: head.y,
      z: head.z + flatForward.z * PANEL_DISTANCE,
    };
    this.pose = { center, right, up, normal };
    const matrix = new THREE.Matrix4().makeBasis(
      new THREE.Vector3(right.x, right.y, right.z),
      new THREE.Vector3(up.x, up.y, up.z),
      new THREE.Vector3(normal.x, normal.y, normal.z),
    );
    this.object.position.set(center.x, center.y, center.z);
    this.object.quaternion.setFromRotationMatrix(matrix);
  }

  private syncVisibility(): void {
    this.object.visible = this.enabled && this.snapshot.active;
  }

  private press(id: string): void {
    if (id.startsWith('option:')) this.controller.toggleOption(id.slice(7));
    else this.controller.activate(id);
  }

  private draw(): void {
    const size = panelSize(this.snapshot);
    this.width = size.width;
    this.height = size.height;
    this.canvas.width = this.width * RENDER_SCALE;
    this.canvas.height = this.height * RENDER_SCALE;
    this.context.setTransform(RENDER_SCALE, 0, 0, RENDER_SCALE, 0, 0);
    this.context.clearRect(0, 0, this.width, this.height);
    this.buttons = [];
    this.box(0, 0, this.width, this.height, radius.xl, palette.panel);

    const kind = this.snapshot.step.kind;
    if (kind === 'welcome') this.drawWelcome();
    else if (kind === 'about') this.drawAbout();
    else if (kind === 'video') this.drawVideo();
    else if (kind === 'intro') this.drawIntro();
    else this.drawQuiz(kind);

    this.poke.setButtons(this.buttons);
    this.object.scale.set(this.width * METRES_PER_PX, this.height * METRES_PER_PX, 1);
    this.texture.needsUpdate = true;
  }

  private drawWelcome(): void {
    this.text(this.snapshot.step.title!, this.width / 2, 45, typography.heading.xl, palette.primary, 'center');
    this.text(this.snapshot.step.description!, this.width / 2, 78, typography.body.lg, palette.secondary, 'center');
    this.drawActions(this.snapshot.step.actions, 16, 117, this.width - 32, true);
  }

  private drawAbout(): void {
    this.text(this.snapshot.step.title!, 16, 39, typography.heading.lg, palette.primary);
    this.wrap(this.snapshot.step.description!, 16, 62, 277, typography.body.md, palette.secondary);
    this.drawActions(this.snapshot.step.actions, 16, 258, 277);
    this.drawImage(this.imageFor(this.snapshot.step.asset), 317, 16, 387, 298, radius.lg);
  }

  private drawVideo(): void {
    this.drawImage(this.imageFor(this.snapshot.step.asset), 0, 0, this.width, this.height, radius.xl, true);
    this.box(286, 180, 153, 78, 0, palette.overlay);
    this.text(this.snapshot.step.mediaLabel ?? '', this.width / 2, 226, typography.heading.xl, palette.primary, 'center');
    this.drawActions(this.snapshot.step.actions, 240, 386, 240);
  }

  private drawIntro(): void {
    this.text(this.snapshot.step.title!, 16, 53, typography.heading.xl, palette.primary);
    this.wrap(this.snapshot.step.description!, 16, 76, 511, typography.body.lg, palette.secondary);
    this.drawActions(this.snapshot.step.actions, 16, 143, 511);
  }

  private drawQuiz(kind: TutorialStepKind): void {
    const error = kind === 'quiz' && this.snapshot.showHint;
    const success = kind === 'success';
    this.text(this.snapshot.step.title!, 16, 53, typography.heading.xl, palette.primary);
    this.wrap(this.snapshot.step.description!, 16, 76, 511, typography.body.lg, palette.secondary);
    let optionsY = 143;
    let actionsY = 425;
    if (error && this.snapshot.step.hint) {
      this.box(16, 127, 511, 60, radius.md, palette.sunken);
      this.box(24, 135, 75, 22, 11, palette.danger);
      this.text(this.snapshot.step.hint.tag, 61.5, 151, typography.caption, palette.primary, 'center');
      this.text(this.snapshot.step.hint.message, 28, 178, typography.body.sm, palette.primary);
      optionsY = 211;
      actionsY = 493;
    }
    for (const [index, option] of (this.snapshot.step.options ?? []).entries()) {
      const y = optionsY + index * 60;
      const selected = this.snapshot.selected.has(option.id);
      const correct = (success && option.correct) || (error && selected && option.correct);
      const wrong = error && selected && !option.correct;
      const id = `option:${option.id}`;
      const hover = this.hovered === id;
      this.box(16, y, 511, 52, radius.md, correct ? palette.accentSubtle : wrong ? palette.dangerSubtle : selected ? palette.inverseBg : palette.subtle);
      if (correct) this.stroke(16, y, 511, 52, radius.md, palette.borderAccent, 2);
      else if (wrong) this.stroke(16, y, 511, 52, radius.md, palette.borderDanger, 2);
      else if (hover) this.stroke(16, y, 511, 52, radius.md, palette.borderHover, 1);
      if (selected) this.drawImage(correct ? this.images.correct : this.images.selected, 30, y + 16, size.icon.md, size.icon.md, 0);
      else this.stroke(30, y + 16, size.icon.md, size.icon.md, radius.sm, palette.border, 2);
      this.text(option.label, 62, y + 34, typography.body.md, selected ? palette.inverse : palette.primary);
      if (!success) this.hit(id, 16, y, 511, 52);
    }
    this.text(this.snapshot.step.instruction ?? '', 16, optionsY + 258, typography.body.sm, palette.tertiary);
    this.drawActions(this.snapshot.step.actions, 16, actionsY, 511);
  }

  private drawActions(actions: TutorialAction[], x: number, y: number, width: number, vertical = false): void {
    const gap = space['8'];
    const buttonHeight = size.button.height;
    const buttonWidth = vertical ? width : (width - gap * (actions.length - 1)) / actions.length;
    actions.forEach((action, index) => {
      const bx = vertical ? x : x + index * (buttonWidth + gap);
      const by = vertical ? y + index * (buttonHeight + gap) : y;
      const hovered = this.hovered === action.id;
      const fill = action.variant === 'primary' ? hovered ? palette.accentHover : palette.accent : palette.overlay;
      this.box(bx, by, buttonWidth, buttonHeight, radius.md, fill);
      if (hovered && action.variant === 'secondary') this.stroke(bx, by, buttonWidth, buttonHeight, radius.md, palette.borderHover, 1);
      const labelWidth = this.measure(action.label, typography.label.md);
      const groupWidth = size.icon.lg + space['10'] + labelWidth;
      const iconX = bx + (buttonWidth - groupWidth) / 2;
      this.box(iconX, by + 16, size.icon.lg, size.icon.lg, radius.full, palette.subtleHover);
      const icon = action.icon === 'point' ? this.images.point : action.icon === 'check' ? this.images.check : this.images.arrowForward;
      this.drawImage(icon, iconX + 2.4, by + 18.4, 19.2, 19.2, 0);
      this.text(action.label, iconX + size.icon.lg + space['10'], by + 35, typography.label.md, palette.primary);
      this.hit(action.id, bx, by, buttonWidth, buttonHeight);
    });
  }

  private hit(id: string, x: number, y: number, width: number, height: number): void {
    this.buttons.push({
      id,
      u: (x + width / 2 - this.width / 2) * METRES_PER_PX,
      v: (this.height / 2 - (y + height / 2)) * METRES_PER_PX,
      width: width * METRES_PER_PX,
      height: height * METRES_PER_PX,
    });
  }

  private box(x: number, y: number, width: number, height: number, cornerRadius: number, fill: string): void {
    const g = this.context;
    g.fillStyle = fill;
    g.beginPath();
    g.roundRect(x, y, width, height, cornerRadius);
    g.fill();
  }

  private stroke(x: number, y: number, width: number, height: number, cornerRadius: number, stroke: string, lineWidth: number): void {
    const g = this.context;
    g.strokeStyle = stroke;
    g.lineWidth = lineWidth;
    g.beginPath();
    g.roundRect(x + lineWidth / 2, y + lineWidth / 2, width - lineWidth, height - lineWidth, cornerRadius);
    g.stroke();
  }

  private text(text: string, x: number, baseline: number, style: { fontFamily: string; fontWeight: number; fontSize: number; lineHeight: number }, fill: string, align: CanvasTextAlign = 'left'): void {
    const g = this.context;
    g.fillStyle = fill;
    g.font = `${style.fontWeight} ${style.fontSize}px "${style.fontFamily}", system-ui, sans-serif`;
    g.textAlign = align;
    g.textBaseline = 'alphabetic';
    g.fillText(text, x, baseline);
    g.textAlign = 'left';
  }

  private wrap(text: string, x: number, y: number, maxWidth: number, style: { fontFamily: string; fontWeight: number; fontSize: number; lineHeight: number }, fill: string): number {
    const g = this.context;
    g.font = `${style.fontWeight} ${style.fontSize}px "${style.fontFamily}", system-ui, sans-serif`;
    g.fillStyle = fill;
    g.textBaseline = 'top';
    const lineHeight = style.fontSize * style.lineHeight;
    const words = text.split(' ');
    let line = '';
    let row = 0;
    for (const word of words) {
      const candidate = line ? `${line} ${word}` : word;
      if (line && g.measureText(candidate).width > maxWidth) {
        g.fillText(line, x, y + row * lineHeight);
        line = word;
        row += 1;
      } else line = candidate;
    }
    if (line) g.fillText(line, x, y + row * lineHeight);
    return (row + 1) * lineHeight;
  }

  private measure(text: string, style: { fontFamily: string; fontWeight: number; fontSize: number }): number {
    this.context.font = `${style.fontWeight} ${style.fontSize}px "${style.fontFamily}", system-ui, sans-serif`;
    return this.context.measureText(text).width;
  }

  private imageFor(source?: string): HTMLImageElement {
    const entry = (Object.entries(tutorialAssets) as [keyof typeof tutorialAssets, string][]).find(([, url]) => url === source);
    return entry ? this.images[entry[0]] : new Image();
  }

  private drawImage(image: HTMLImageElement, x: number, y: number, width: number, height: number, cornerRadius: number, grayscale = false): void {
    if (!image?.complete || !image.naturalWidth) return;
    const g = this.context;
    g.save();
    if (cornerRadius) {
      g.beginPath();
      g.roundRect(x, y, width, height, cornerRadius);
      g.clip();
    }
    if (grayscale) g.filter = 'grayscale(1)';
    g.drawImage(image, x, y, width, height);
    g.restore();
  }
}

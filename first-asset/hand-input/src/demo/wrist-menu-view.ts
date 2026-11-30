/**
 * DEMO ONLY — draws the Figma `wristMenu` on a canvas texture so the poke hit areas can be tried on device.
 * Replace with your real world-space UI. Colours approximate design-system tokens (dark grey theme).
 * Layout numbers come from WRIST_MENU_LAYOUT, so what you see is exactly where the buttons are.
 */
import * as THREE from 'three';
import { QUICK_SPOTS, WRIST_MENU_LAYOUT as L, type WristMenuPanelState } from '../features/wrist-menu-panel';
import { color } from '../../../design-system/build/tokens';

const rgba = (value: { hex: string; alpha: number }) => {
  const hex = value.hex.replace('#', '');
  const number = Number.parseInt(hex, 16);
  return `rgba(${number >> 16}, ${(number >> 8) & 255}, ${number & 255}, ${value.alpha})`;
};

const C = {
  panel: rgba(color.bg.panel),
  row: rgba(color.bg.emphasis),
  text: color.text.primary.hex,
  textDark: color.text.inverse.hex,
  muted: rgba(color.text.secondary),
  accent: color.bg.accent.hex,
  hover: rgba(color.bg.subtleHover),
  idle: rgba(color.bg.subtle),
};
const PX = 2; // canvas pixels per Figma px

export interface MenuTask {
  label: string;
  done: boolean;
}

export class WristMenuView {
  readonly object: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  private readonly canvas = document.createElement('canvas');
  private readonly ctx: CanvasRenderingContext2D;
  private readonly texture: THREE.CanvasTexture;
  private lastKey = '';
  private readonly m = new THREE.Matrix4();

  constructor(private tasks: MenuTask[]) {
    this.canvas.width = L.width * PX;
    this.canvas.height = L.height * PX;
    this.ctx = this.canvas.getContext('2d')!;
    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.object = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: this.texture, transparent: true }));
    this.object.visible = false;
  }

  setTasks(tasks: MenuTask[]): void {
    this.tasks = tasks;
    this.lastKey = '';
  }

  update(s: WristMenuPanelState | null): void {
    this.object.visible = !!s;
    if (!s) return;
    const { center: c, right: r, up: u, normal: n } = s.pose;
    this.m.makeBasis(new THREE.Vector3(r.x, r.y, r.z), new THREE.Vector3(u.x, u.y, u.z), new THREE.Vector3(n.x, n.y, n.z));
    this.object.quaternion.setFromRotationMatrix(this.m);
    this.object.position.set(c.x, c.y, c.z);
    this.object.scale.set(s.size.width, s.size.height, 1);

    const key = `${s.hovered}|${s.pressed}|${s.currentSpot}`;
    if (key !== this.lastKey) { this.lastKey = key; this.draw(s); }
  }

  private draw(s: WristMenuPanelState): void {
    const g = this.ctx;
    g.setTransform(PX, 0, 0, PX, 0, 0);
    g.clearRect(0, 0, L.width, L.height);
    const font = (size: number, weight = 500) => `${weight} ${size}px Inter, system-ui, sans-serif`;
    const box = (x: number, y: number, w: number, h: number, r: number, fill: string) => {
      g.fillStyle = fill;
      g.beginPath();
      g.roundRect(x, y, w, h, r);
      g.fill();
    };
    const state = (id: string, selected = false) =>
      s.pressed === id || selected ? C.accent : s.hovered === id ? C.hover : C.idle;

    // Task panel
    const t = L.taskPanel;
    box(t.x, t.y, t.w, t.h, 12, C.panel);
    g.fillStyle = C.text;
    g.font = font(14, 600);
    g.fillText('Tutorial Task', 16, 30);
    this.tasks.slice(0, 5).forEach((task, i) => {
      const y = 46 + i * 40;
      box(16, y, 232, 32, 8, C.row);
      g.fillStyle = task.done ? C.accent : 'rgba(31,35,48,0.25)';
      g.beginPath();
      g.arc(32, y + 16, 7, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = C.textDark;
      g.font = font(12, task.done ? 500 : 600);
      g.fillText(task.label, 48, y + 20);
    });

    // Quick teleport
    const q = L.quickTeleportPanel;
    box(q.x, q.y, q.w, q.h, 12, C.panel);
    g.fillStyle = C.muted;
    g.font = font(11, 500);
    g.fillText('Quick teleport', 16, q.y + 27);
    QUICK_SPOTS.forEach((spot, i) => {
      const b = L.buttons[i];
      const id = `spot:${spot.id}`;
      box(b.x, b.y, b.w, b.h, 8, state(id, s.currentSpot === spot.id));
      g.fillStyle = C.text;
      g.textAlign = 'center';
      g.font = font(18, 600);
      g.fillText(String(i + 1), b.x + b.w / 2, b.y + 28);
      g.font = font(10, 500);
      g.fillText(spot.label, b.x + b.w / 2, b.y + 47);
      g.textAlign = 'left';
    });

    // Actions
    for (const [i, label] of ['Settings', 'Exit lab'].entries()) {
      const b = L.buttons[4 + i];
      box(b.x, b.y, b.w, b.h, 10, C.panel);
      box(b.x, b.y, b.w, b.h, 10, state(b.id));
      g.fillStyle = C.text;
      g.textAlign = 'center';
      g.font = font(13, 600);
      g.fillText(label, b.x + b.w / 2, b.y + 25);
      g.textAlign = 'left';
    }
    this.texture.needsUpdate = true;
  }
}

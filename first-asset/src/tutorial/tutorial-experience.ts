import type * as THREE from 'three';
import type { Vec3 } from '../../hand-input/src/core/types';
import { TutorialController } from './tutorial-controller';
import { TutorialDesktopView } from './tutorial-desktop';
import { TutorialWorldPanel } from './tutorial-world-panel';

export interface TutorialExperienceOptions {
  scene: THREE.Scene;
  desktopParent: HTMLElement;
  onFinish?(): void;
}

export class TutorialExperience {
  private readonly controller = new TutorialController();
  private readonly desktop: TutorialDesktopView;
  private readonly world: TutorialWorldPanel;
  private xrMode = false;

  constructor(options: TutorialExperienceOptions) {
    this.desktop = new TutorialDesktopView(this.controller, options.desktopParent);
    this.world = new TutorialWorldPanel(this.controller);
    options.scene.add(this.world.object);
    this.controller.subscribe((snapshot) => {
      if (!snapshot.active) {
        this.desktop.setEnabled(false);
        this.world.setEnabled(false);
        options.onFinish?.();
      }
    });
  }

  isActive(): boolean {
    return this.controller.snapshot().active;
  }

  setXRMode(enabled: boolean): void {
    this.xrMode = enabled;
    this.desktop.setEnabled(!enabled);
    this.world.setEnabled(enabled);
  }

  updateXR(input: { head: { position: Vec3; forward: Vec3 }; fingertip: Vec3 | null; time: number }): void {
    if (this.xrMode) this.world.update(input);
  }

  isEngaged(): boolean {
    return this.xrMode && this.world.isEngaged();
  }
}

import type { ArcRotateCamera } from '@babylonjs/core';

export class KeyboardControls {
  private motion: 'left' | 'right' | 'up' | 'none' = 'none';

  constructor(onExport: () => void) {
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('blur', this.handleBlur);
    this.onExport = onExport;
  }

  private onExport: () => void;

  update(camera: ArcRotateCamera) {
    if (this.motion === 'left') camera.alpha -= 0.0018;
    if (this.motion === 'right') camera.alpha += 0.0018;
    if (this.motion === 'up') camera.beta = Math.max(0.05, camera.beta - 0.0012);
  }

  dispose() {
    this.motion = 'none';
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('blur', this.handleBlur);
  }

  private handleKeyDown = (event: KeyboardEvent) => {
    if (event.type !== 'keydown') return;

    if (event.code === 'KeyP' && !event.repeat) {
      event.preventDefault();
      this.onExport();
    } else if (event.code === 'KeyA' && !event.repeat) {
      event.preventDefault();
      this.motion = 'left';
    } else if (event.code === 'KeyD' && !event.repeat) {
      event.preventDefault();
      this.motion = 'right';
    } else if (event.code === 'KeyW' && !event.repeat) {
      event.preventDefault();
      this.motion = 'up';
    } else if (event.code === 'KeyS' && !event.repeat) {
      event.preventDefault();
      this.motion = 'none';
    }
  };

  private handleBlur = () => {
    this.motion = 'none';
  };
}

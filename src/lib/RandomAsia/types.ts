export interface RandomAsiaOptions {
  images?: string[];
  glbs?: string[];
  cellSize?: number;
  columns?: number;
  maxSprites?: number;
  maxGlbs?: number;
  lifetime?: number;
  glbMinSize?: number;
  glbMaxSize?: number;
  minSize?: number;
  maxSize?: number;
  spawnInterval?: number;
  rotateScene?: boolean;
  rotateSprites?: boolean;
  driftSprites?: boolean;
  clearColor?: [number, number, number, number];
  exportWidth?: number;
  exportHeight?: number;
  exportDpi?: number;
  exportFilename?: string;
}

export interface RandomAsiaHandle {
  exportPng(): Promise<void>;
  setPortraitMode(enabled: boolean): void;
  togglePortraitMode(): void;
  refresh(): Promise<void>;
  pause(): void;
  resume(): void;
  removeGlbs(): void;
  remove2dSprites(): void;
  addImage(url: string, position?: { x?: number; y?: number; z?: number; size?: number }): Promise<void>;
  addGlb(url: string, position?: { x?: number; y?: number; z?: number; size?: number }): Promise<void>;
  dispose(): void;
}

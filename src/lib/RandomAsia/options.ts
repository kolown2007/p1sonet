import type { RandomAsiaOptions } from './types';

export interface ResolvedOptions {
  images?: string[];
  glbs?: string[];
  cellSize: number;
  columns: number;
  maxSprites: number;
  maxGlbs: number;
  lifetime: number;
  glbMinSize: number;
  glbMaxSize: number;
  minSize: number;
  maxSize: number;
  spawnInterval: number;
  rotateScene: boolean;
  rotateSprites: boolean;
  driftSprites: boolean;
  clearColor: [number, number, number, number];
  exportWidth: number;
  exportHeight: number;
  exportDpi: number;
  exportFilename: string;
}

export const DEFAULT_OPTIONS: ResolvedOptions = {
  glbs: undefined,
  cellSize: 512,
  columns: 8,
  maxSprites: 500,
  maxGlbs: 50,
  lifetime: 70000,
  glbMinSize: 0.8,
  glbMaxSize: 2.5,
  minSize: 2,
  maxSize: 8,
  spawnInterval: 900,
  rotateScene: false,
  rotateSprites: false,
  driftSprites: false,
  clearColor: [0, 0, 0, 0],
  exportWidth: 7200,
  exportHeight: 5400,
  exportDpi: 300,
  exportFilename: 'random-asia-24x18-300dpi.png'
};

export function resolveOptions(options: RandomAsiaOptions): ResolvedOptions {
  return {
    ...DEFAULT_OPTIONS,
    ...options,
    clearColor: options.clearColor ?? DEFAULT_OPTIONS.clearColor
  };
}

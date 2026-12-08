<script lang="ts">
  import { onMount } from 'svelte';
  import { RandomAsiaEngine } from './engine';
  import type { RandomAsiaOptions } from './types';

  interface Props extends RandomAsiaOptions {
    class?: string;
    ariaLabel?: string;
    onready?: () => void;
    onerror?: (error: Error) => void;
  }

  let {
    class: className = '',
    ariaLabel = '3D Random Asia collage',
    onready,
    onerror,
    ...options
  }: Props = $props();

  let canvas: HTMLCanvasElement;
  let engine: RandomAsiaEngine | undefined;

  export async function exportPng() {
    await engine?.exportPng();
  }

  export async function refresh() {
    await engine?.refresh();
  }

  export async function addImage(url: string, position?: { x?: number; y?: number; z?: number; size?: number }) {
    await engine?.addImage(url, position);
  }

  export async function addGlb(url: string, position?: { x?: number; y?: number; z?: number; size?: number }) {
    await engine?.addGlb(url, position);
  }

  export function pause() {
    engine?.pause();
  }

  export function resume() {
    engine?.resume();
  }

  async function handleDrop(event: DragEvent) {
    event.preventDefault();
    const files = Array.from(event.dataTransfer?.files ?? []);

    if (files.length) {
      for (const file of files) {
        const url = URL.createObjectURL(file);
        if (file.type.startsWith('image/')) {
          await addImage(url);
        } else if (file.name.toLowerCase().endsWith('.glb')) {
          await addGlb(url);
        }
      }
      return;
    }

    const url = event.dataTransfer?.getData('text/uri-list') || event.dataTransfer?.getData('text/plain');
    if (!url) return;

    if (/\.(png|jpe?g|gif|webp|svg)(\?.*)?$/i.test(url)) {
      await addImage(url);
    } else if (/\.glb(\?.*)?$/i.test(url)) {
      await addGlb(url);
    }
  }

  onMount(() => {
    engine = new RandomAsiaEngine(canvas, options);
    (window as any).ra = {
      addImage,
      addGlb,
      pause,
      resume,
      refresh,
      exportPng
    };

    const handleDragOver = (event: DragEvent) => {
      event.preventDefault();
      if (event.dataTransfer) event.dataTransfer.dropEffect = 'copy';
    };

    canvas.addEventListener('dragover', handleDragOver);
    canvas.addEventListener('drop', handleDrop);

    void engine.start().then(() => onready?.()).catch((error) => {
      const normalized = error instanceof Error ? error : new Error(String(error));
      console.error(normalized);
      onerror?.(normalized);
    });

    return () => {
      canvas.removeEventListener('dragover', handleDragOver);
      canvas.removeEventListener('drop', handleDrop);
      delete (window as any).ra;
      engine?.dispose();
    };
  });
</script>

<canvas
  bind:this={canvas}
  class={className}
  aria-label={ariaLabel}
></canvas>

<style>
  canvas {
    width: 100%;
    height: 100%;
    display: block;
    background: black;
    touch-action: none;
  }
</style>
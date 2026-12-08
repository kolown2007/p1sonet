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

  export function pause() {
    engine?.pause();
  }

  export function resume() {
    engine?.resume();
  }

  onMount(() => {
    engine = new RandomAsiaEngine(canvas, options);
    void engine.start().then(() => onready?.()).catch((error) => {
      const normalized = error instanceof Error ? error : new Error(String(error));
      console.error(normalized);
      onerror?.(normalized);
    });

    return () => engine?.dispose();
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
# p1sonet project

Svelte 5 + Phaser + Babylon.js

## Random Asia controls

The Random Asia canvas exposes browser console commands through `ra`.

### Keyboard shortcuts

- `1`: toggle the desktop 3:4 portrait canvas.
- `P`: export the current canvas as a PNG. Portrait mode exports at 5400 x 7200 pixels with 300 DPI.

### Browser console commands

```js
ra.exportPng()
ra.setPortraitMode(true)
ra.togglePortraitMode()

ra.removeGlbs()
ra.remove2d()
ra.remove2dSprites()

ra.refresh()
ra.pause()
ra.resume()
```

`ra.removeGlbs()` removes existing GLB models and stops future random GLB spawning.

`ra.remove2d()` and `ra.remove2dSprites()` remove existing 2D sprites and stop future random 2D sprite spawning.

Calling `ra.refresh()` reloads the configured assets and resumes both 2D and GLB spawning.

## Random Asia module structure

- `src/lib/RandomAsia/engine.ts`: Babylon scene lifecycle and public engine operations.
- `src/lib/RandomAsia/options.ts`: default settings and option resolution.
- `src/lib/RandomAsia/dropped-sprite.ts`: dropped 2D image mesh creation and cleanup.
- `src/lib/RandomAsia/keyboard-controls.ts`: keyboard camera movement and P-key PNG export trigger.
- `src/lib/RandomAsia/atlas.ts`: 2D sprite atlas creation.
- `src/lib/RandomAsia/png-export.ts`: PNG resolution metadata and download handling.

## Random Asia usage

### Svelte usage

```svelte
<script lang="ts">
  import RandomAsia from '$lib/RandomAsia/random_asia.svelte';

  let collage;
</script>

<RandomAsia
  bind:this={collage}
  maxSprites={500}
/>

<button onclick={() => collage.exportPng()}>
  Export PNG
</button>
```

Provide direct image URLs or GLB model URLs through the component props:

```svelte
<RandomAsia
  images={[
    '/images/one.png',
    '/images/two.png'
  ]}
  glbs={[
    '/models/one.glb',
    '/models/two.glb'
  ]}
  maxGlbs={50}
/>
```

### Live asset usage

Once the canvas mounts, assets can be changed through `window.ra`:

```js
ra.addImage('https://example.com/one.png')
ra.addGlb('https://example.com/model.glb')
```

Image and GLB files can also be dragged directly onto the canvas. Local files are added as live assets without rebuilding the sprite atlas.

### TypeScript usage

```ts
import { RandomAsiaEngine } from '$lib/RandomAsia';

const collage = new RandomAsiaEngine(canvas, {
  images: ['/images/one.png', '/images/two.png'],
  maxSprites: 300
});

await collage.start();
await collage.addImage('https://example.com/one.png');
await collage.exportPng();
collage.dispose();
```
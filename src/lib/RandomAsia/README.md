# Random Asia

An optional Svelte 5 wrapper and a framework-agnostic BabylonJS engine for creating a 3D random-image collage.

## Svelte usage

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

You can instead provide direct image URLs:

```svelte
<RandomAsia
  images={[
    '/images/one.png',
    '/images/two.png'
  ]}
/>
```

The same component can load GLB models from direct URLs:

```svelte
<RandomAsia
  glbs={[
    '/models/one.glb',
    '/models/two.glb'
  ]}
  maxGlbs={50}
/>
```

API responses use `images` and `glbs`:

```json
{
  "images": ["/images/one.png"],
  "glbs": ["/models/one.glb"]
}
```

## Console and live asset usage

The component exposes a `window.ra` API once the canvas mounts:

```js
ra.addImage('https://example.com/one.png')
ra.addGlb('https://example.com/model.glb')
ra.pause()
ra.resume()
ra.refresh()
```

You can also drag files directly onto the canvas. Local image or GLB files are accepted and added as separate live assets without rebuilding the atlas.

## TypeScript usage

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

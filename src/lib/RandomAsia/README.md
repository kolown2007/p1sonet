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

## TypeScript usage

```ts
import { RandomAsiaEngine } from '$lib/RandomAsia';

const collage = new RandomAsiaEngine(canvas, {
  images: ['/images/one.png', '/images/two.png'],
  maxSprites: 300
});

await collage.start();
await collage.exportPng();
collage.dispose();
```

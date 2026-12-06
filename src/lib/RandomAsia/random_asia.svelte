<script lang="ts">
  import { onMount } from 'svelte';
  import {
    ArcRotateCamera,
    Color4,
    Engine,
    Scene,
    Sprite,
    SpriteManager,
    Vector3
  } from '@babylonjs/core';
  import { Tools } from '@babylonjs/core/Misc/tools';

  let canvas: HTMLCanvasElement;

  const API_URL = 'https://kolown.net/api/brunswick';
  const CELL_SIZE = 256;
  const COLUMNS = 8;
  const MAX_SPRITES = 500;
  const SPRITE_LIFETIME_MS = 70000;
  const SPRITE_MIN_SIZE = 2;
  const SPRITE_MAX_SIZE = 8;
  const ROTATE_SCENE = false;
  const ROTATE_SPRITES = false;
  const DRIFT_SPRITES = false;
  const EXPORT_WIDTH = 2400;
  const EXPORT_HEIGHT = 1800;

  async function createAtlas(urls: string[]) {
    const columns = COLUMNS;
    const rows = Math.ceil(urls.length / columns);
    const atlas = document.createElement('canvas');
    atlas.width = columns * CELL_SIZE;
    atlas.height = rows * CELL_SIZE;

    const context = atlas.getContext('2d');
    if (!context) throw new Error('Could not create the sprite atlas.');

    await Promise.all(urls.map(async (url, index) => {
      const response = await fetch(url);
      if (!response.ok) throw new Error(`Could not load sprite: ${url}`);

      const blob = await response.blob();
      const objectUrl = URL.createObjectURL(blob);

      try {
        const image = await new Promise<HTMLImageElement>((resolve, reject) => {
          const loadedImage = new Image();
          loadedImage.onload = () => resolve(loadedImage);
          loadedImage.onerror = reject;
          loadedImage.src = objectUrl;
        });

        const column = index % columns;
        const row = Math.floor(index / columns);
        const scale = Math.min(
          (CELL_SIZE - 16) / image.naturalWidth,
          (CELL_SIZE - 16) / image.naturalHeight
        );
        const width = image.naturalWidth * scale;
        const height = image.naturalHeight * scale;
        const x = column * CELL_SIZE + (CELL_SIZE - width) / 2;
        const y = row * CELL_SIZE + (CELL_SIZE - height) / 2;

        context.drawImage(image, x, y, width, height);
      } finally {
        URL.revokeObjectURL(objectUrl);
      }
    }));

    const blob = await new Promise<Blob>((resolve, reject) => {
      atlas.toBlob((result) => {
        if (result) resolve(result);
        else reject(new Error('Could not encode the sprite atlas.'));
      }, 'image/png');
    });

    return URL.createObjectURL(blob);
  }

  onMount(() => {
    let engine: Engine | undefined;
    let scene: Scene | undefined;
    let spriteManager: SpriteManager | undefined;
    let interval: ReturnType<typeof setInterval> | undefined;
    const disposeTimers = new Set<ReturnType<typeof setTimeout>>();
    let atlasUrl: string | undefined;
    let disposed = false;
    let screenshotHandler: ((event: KeyboardEvent) => void) | undefined;

    const sprites: Sprite[] = [];

    const setup = async () => {
      const response = await fetch(API_URL);
      if (!response.ok) throw new Error('Could not load the collage API.');

      const data = await response.json();
      const urls = data.images as string[];
      if (!Array.isArray(urls) || urls.length === 0) {
        throw new Error('The collage API returned no images.');
      }

      if (disposed) return;

      atlasUrl = await createAtlas(urls);
      if (disposed) {
        URL.revokeObjectURL(atlasUrl);
        return;
      }

      engine = new Engine(canvas, true, { preserveDrawingBuffer: true });
      scene = new Scene(engine);
      scene.clearColor = new Color4(0, 0, 0, 0);

      const camera = new ArcRotateCamera(
        'camera',
        0,
        Math.PI / 2,
        18,
        Vector3.Zero(),
        scene
      );
      camera.attachControl(canvas, true);
      camera.lowerRadiusLimit = 8;
      camera.upperRadiusLimit = 30;
      screenshotHandler = (event: KeyboardEvent) => {
        if (event.code !== 'KeyW' || event.repeat) return;
        event.preventDefault();

        Tools.CreateScreenshot(
          engine!,
          camera,
          {
            width: EXPORT_WIDTH,
            height: EXPORT_HEIGHT
          },
          undefined,
          'image/png',
          true,
          1
        );
      };
      scene.onReadyObservable.addOnce(() => {
        if (screenshotHandler) {
          window.addEventListener('keydown', screenshotHandler);
        }
      });

      spriteManager = new SpriteManager(
        'randomAsiaSprites',
        atlasUrl,
        MAX_SPRITES,
        { width: CELL_SIZE, height: CELL_SIZE },
        scene
      );

      const addRandomSprite = () => {
        if (!spriteManager) return;

        const sprite = new Sprite(`random-asia-${sprites.length}`, spriteManager);
        sprite.cellIndex = Math.floor(Math.random() * urls.length);
        sprite.position = new Vector3(
          (Math.random() - 0.5) * 18,
          (Math.random() - 0.5) * 10,
          (Math.random() - 0.5) * 14
        );
        sprite.size =
          SPRITE_MIN_SIZE +
          Math.random() * (SPRITE_MAX_SIZE - SPRITE_MIN_SIZE);
        sprite.angle = Math.random() * Math.PI * 2;
        sprites.push(sprite);

        const timer = setTimeout(() => {
          disposeTimers.delete(timer);
          const index = sprites.indexOf(sprite);
          if (index !== -1) sprites.splice(index, 1);
          sprite.dispose();
        }, SPRITE_LIFETIME_MS);
        disposeTimers.add(timer);
      };

      addRandomSprite();
      interval = setInterval(addRandomSprite, 900);

      engine.runRenderLoop(() => {
        if (ROTATE_SCENE) camera.alpha += 0.0015;

        for (const sprite of sprites) {
          if (ROTATE_SPRITES) sprite.angle += 0.003;
          if (DRIFT_SPRITES) {
            sprite.position.y += 0.002;
            if (sprite.position.y > 6) sprite.position.y = -6;
          }
        }
        scene?.render();
      });

      window.addEventListener('resize', resize);
    };

    const resize = () => engine?.resize();

    void setup().catch((error) => {
      console.error(error);
    });

    return () => {
      disposed = true;
      if (interval) clearInterval(interval);
      for (const timer of disposeTimers) clearTimeout(timer);
      disposeTimers.clear();
      window.removeEventListener('resize', resize);
      if (screenshotHandler) {
        window.removeEventListener('keydown', screenshotHandler);
      }
      scene?.dispose();
      engine?.dispose();
      if (atlasUrl) URL.revokeObjectURL(atlasUrl);
    };
  });
</script>

<svelte:head>
  <title>Random Asia</title>
</svelte:head>

<canvas bind:this={canvas} aria-label="3D Random Asia collage"></canvas>

<style>
  canvas {
    width: 100%;
    height: 100%;
    display: block;
    background: black;
    touch-action: none;
  }
</style>
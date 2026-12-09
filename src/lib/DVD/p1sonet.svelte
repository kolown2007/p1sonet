<script lang="ts">
  import { onMount } from 'svelte';
  import { Application, Assets, Sprite } from 'pixi.js';

  let container: HTMLDivElement;

  onMount(() => {
    let app: Application | undefined;
    let sprite: Sprite | undefined;
    let cancelled = false;

    void (async () => {
      app = new Application();
      await app.init({
        resizeTo: container,
        background: '#000000',
        antialias: true
      });

      if (cancelled) {
        app.destroy(true, { children: true });
        return;
      }

      container.appendChild(app.canvas);

      const texture = await Assets.load('/dvd.png');
      if (cancelled || !app) {
        return;
      }

      sprite = new Sprite(texture);
      sprite.anchor.set(0.5);
      sprite.scale.set(0.4);
      sprite.position.set(app.screen.width / 2, app.screen.height / 3);
      app.stage.addChild(sprite);

      let velocityX = 3;
      let velocityY = 2;

      app.ticker.add(() => {
        if (!sprite || !app) return;

        sprite.x += velocityX * app.ticker.deltaTime;
        sprite.y += velocityY * app.ticker.deltaTime;

        const halfWidth = sprite.width / 2;
        const halfHeight = sprite.height / 2;

        if (sprite.x - halfWidth <= 0 || sprite.x + halfWidth >= app.screen.width) {
          velocityX *= -1;
          sprite.x = Math.max(halfWidth, Math.min(app.screen.width - halfWidth, sprite.x));
        }

        if (sprite.y - halfHeight <= 0 || sprite.y + halfHeight >= app.screen.height) {
          velocityY *= -1;
          sprite.y = Math.max(halfHeight, Math.min(app.screen.height - halfHeight, sprite.y));
        }
      });
    })();

    return () => {
      cancelled = true;
      sprite?.destroy();
      app?.destroy(true, { children: true });
    };
  });
</script>

<div bind:this={container} class="dvd-container"></div>

<style>
  :global(html, body) {
    margin: 0;
    padding: 0;
    overflow: hidden;
  }

  .dvd-container {
    position: fixed;
    inset: 0;
  }

  .dvd-container :global(canvas) {
    display: block;
  }
</style>
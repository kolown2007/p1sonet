import {
  ArcRotateCamera,
  Color4,
  Engine,
  HemisphericLight,
  Scene,
  SceneLoader,
  Sprite,
  SpriteManager,
  TransformNode,
  Vector3,
  type AssetContainer,
  type Node
} from '@babylonjs/core';
import '@babylonjs/loaders/glTF';
import { Tools } from '@babylonjs/core/Misc/tools';
import { createSpriteAtlas } from './atlas';
import { addPngResolution } from './png-export';
import type { RandomAsiaOptions } from './types';
import { DroppedSpriteAsset } from './dropped-sprite';
import { KeyboardControls } from './keyboard-controls';
import { resolveOptions, type ResolvedOptions } from './options';

export class RandomAsiaEngine {
  private readonly canvas: HTMLCanvasElement;
  private readonly options: ResolvedOptions;
  private engine: Engine | undefined;
  private scene: Scene | undefined;
  private camera: ArcRotateCamera | undefined;
  private spriteManager: SpriteManager | undefined;
  private interval: ReturnType<typeof setInterval> | undefined;
  private readonly sprites: Sprite[] = [];
  private readonly extraSprites: DroppedSpriteAsset[] = [];
  private readonly glbNodes: Node[] = [];
  private glbContainers: AssetContainer[] = [];
  private readonly disposeTimers = new Set<ReturnType<typeof setTimeout>>();
  private atlasUrl: string | undefined;
  private urls: string[] = [];
  private glbUrls: string[] = [];
  private readonly perAssetGlbSourceNodes = new Map<string, Node[]>();
  private disposed = false;
  private paused = false;
  private portraitMode = false;
  private resizeHandler = () => this.engine?.resize();
  private keyboardControls: KeyboardControls | undefined;

  constructor(canvas: HTMLCanvasElement, options: RandomAsiaOptions = {}) {
    this.canvas = canvas;
    this.options = resolveOptions(options);
  }

  async start() {
    if (this.disposed) return;
    await this.refresh();
  }

  async refresh() {
    if (this.disposed) throw new Error('Random Asia has been disposed.');
    this.stopSpawning();
    this.disposeSprites();
    this.disposeGlbs();
    this.spriteManager?.dispose();
    this.spriteManager = undefined;
    this.perAssetGlbSourceNodes.clear();
    if (this.atlasUrl) URL.revokeObjectURL(this.atlasUrl);

    this.urls = [...(this.options.images ?? [])];
    this.glbUrls = [...(this.options.glbs ?? [])];

    if (!this.urls.length && !this.glbUrls.length) {
      throw new Error('The collage returned no images or GLB models.');
    }

    if (!this.engine) this.createRenderer();

    if (this.urls.length) {
      this.atlasUrl = await createSpriteAtlas(
        this.urls,
        this.options.cellSize,
        this.options.columns
      );
      if (this.disposed) {
        URL.revokeObjectURL(this.atlasUrl);
        this.atlasUrl = undefined;
        return;
      }
      this.createSprites();
    }

    await this.loadGlbs();

    if (!this.paused) this.startSpawning();
  }

  pause() {
    this.paused = true;
    this.stopSpawning();
  }

  resume() {
    if (!this.disposed) {
      this.paused = false;
      this.startSpawning();
    }
  }

  setPortraitMode(enabled: boolean) {
    if (this.portraitMode === enabled) return;
    this.portraitMode = enabled;
    if (enabled) this.fitAssetsToPortrait();
    requestAnimationFrame(() => this.engine?.resize());
  }

  togglePortraitMode() {
    this.setPortraitMode(!this.portraitMode);
  }

  isPortraitMode() {
    return this.portraitMode;
  }

  private getRandomSpawnPosition(): Vector3 {
    if (this.portraitMode) {
      return new Vector3(
        (Math.random() - 0.5) * 15,
        (Math.random() - 0.5) * 10,
        (Math.random() - 0.5) * 14
      );
    }

    return new Vector3(
      (Math.random() - 0.5) * 18,
      (Math.random() - 0.5) * 10,
      (Math.random() - 0.5) * 14
    );
  }

  private fitPositionToPortrait(position: Vector3): Vector3 {
    if (!this.portraitMode) return position;
    position.x = Math.max(-7.5, Math.min(7.5, position.x));
    position.y = Math.max(-5, Math.min(5, position.y));
    return position;
  }

  private getPositionForAsset(position: { x?: number; y?: number; z?: number }): Vector3 {
    const randomPosition = this.getRandomSpawnPosition();
    return new Vector3(
      position.x ?? randomPosition.x,
      position.y ?? randomPosition.y,
      position.z ?? randomPosition.z
    );
  }

  private fitAssetsToPortrait() {
    for (const sprite of this.sprites) {
      this.fitPositionToPortrait(sprite.position);
    }
    for (const asset of this.extraSprites) {
      this.fitPositionToPortrait(asset.mesh.position);
    }
    for (const node of this.glbNodes) {
      if (node instanceof TransformNode) {
        this.fitPositionToPortrait(node.position);
      }
    }
  }

  removeGlbs() {
    this.glbUrls = [];
    this.disposeGlbNodes();
    for (const container of this.glbContainers) container.dispose();
    this.glbContainers = [];
    this.perAssetGlbSourceNodes.clear();
  }

  remove2dSprites() {
    this.urls = [];
    for (const sprite of this.sprites) sprite.dispose();
    this.sprites.length = 0;
    for (const asset of this.extraSprites) asset.dispose();
    this.extraSprites.length = 0;
    this.spriteManager?.dispose();
    this.spriteManager = undefined;
  }

  async addImage(
    url: string,
    position: { x?: number; y?: number; z?: number; size?: number } = {}
  ) {
    if (!this.scene) throw new Error('Random Asia is not ready.');

    const asset = new DroppedSpriteAsset(
      this.scene,
      url,
      this.fitPositionToPortrait(this.getPositionForAsset(position)),
      position.size ?? (this.options.minSize + Math.random() * (this.options.maxSize - this.options.minSize))
    );

    this.extraSprites.push(asset);
  }

  async addGlb(
    url: string,
    position: { x?: number; y?: number; z?: number; size?: number } = {}
  ) {
    if (!this.scene) throw new Error('Random Asia is not ready.');

    const separator = url.lastIndexOf('/');
    const rootUrl = separator >= 0 ? url.slice(0, separator + 1) : '';
    const sceneFilename = separator >= 0 ? url.slice(separator + 1) : url;
    const container = await SceneLoader.LoadAssetContainerAsync(rootUrl, sceneFilename, this.scene);

    const sourceNodes: Node[] = [];
    for (const rootNode of container.rootNodes) {
      sourceNodes.push(rootNode);
    }
    container.removeAllFromScene();

    const target = new TransformNode('extra-glb-root', this.scene);
    const entries = container.instantiateModelsToScene(
      (name) => `random-asia-live-${name}-${Math.random().toString(36).slice(2, 8)}`
    );

    for (const instance of entries.rootNodes) {
      if (!(instance instanceof TransformNode)) continue;
      instance.parent = target;
      instance.position = Vector3.Zero();
      instance.scaling = Vector3.One();
      instance.rotation = Vector3.Zero();

      const bounds = instance.getHierarchyBoundingVectors(true);
      const dimensions = bounds.max.subtract(bounds.min);
      const largestDimension = Math.max(dimensions.x, dimensions.y, dimensions.z);
      const size = position.size ?? (this.options.glbMinSize + Math.random() * (this.options.glbMaxSize - this.options.glbMinSize));

      if (largestDimension > 0) {
        instance.scaling = Vector3.One().scaleInPlace(size / largestDimension);
      } else {
        instance.scaling = new Vector3(size, size, size);
      }

      const scaledBounds = instance.getHierarchyBoundingVectors(true);
      const scaledCenter = scaledBounds.min.add(scaledBounds.max).scaleInPlace(0.5);
      instance.position = this.fitPositionToPortrait(
        this.getPositionForAsset(position)
      ).subtractInPlace(scaledCenter);
    }
    target.position = this.fitPositionToPortrait(this.getPositionForAsset(position));

    this.glbNodes.push(target);
    this.glbContainers.push(container);
    this.perAssetGlbSourceNodes.set(url, sourceNodes);

    const timer = setTimeout(() => {
      this.disposeTimers.delete(timer);
      const index = this.glbNodes.indexOf(target);
      if (index !== -1) this.glbNodes.splice(index, 1);
      target.dispose();
      container.dispose();
    }, this.options.lifetime);
    this.disposeTimers.add(timer);
  }

  async exportPng() {
    if (!this.engine || !this.camera) throw new Error('Random Asia is not ready.');

    const width = this.portraitMode ? 5400 : this.options.exportWidth;
    const height = this.portraitMode ? 7200 : this.options.exportHeight;
    const filename = this.portraitMode
      ? 'random-asia-18x24-300dpi.png'
      : this.options.exportFilename;

    await new Promise<void>((resolve, reject) => {
      Tools.CreateScreenshot(
        this.engine!,
        this.camera!,
        { width, height },
        (dataUrl: string) => {
          try {
            addPngResolution(dataUrl, this.options.exportDpi, filename);
            resolve();
          } catch (error) {
            reject(error);
          }
        },
        'image/png',
        false,
        1
      );
    });
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    this.stopSpawning();
    this.disposeSprites();
    this.disposeGlbs();
    window.removeEventListener('resize', this.resizeHandler);
    this.keyboardControls?.dispose();
    this.scene?.dispose();
    this.engine?.dispose();
    if (this.atlasUrl) URL.revokeObjectURL(this.atlasUrl);
  }

  private createRenderer() {
    this.engine = new Engine(this.canvas, true, { preserveDrawingBuffer: true });
    this.scene = new Scene(this.engine);
    this.scene.clearColor = new Color4(...this.options.clearColor);

    const light = new HemisphericLight(
      'randomAsiaLight',
      new Vector3(0, 1, 0),
      this.scene
    );
    light.intensity = 2;

    this.camera = new ArcRotateCamera(
      'camera',
      0,
      Math.PI / 2,
      18,
      Vector3.Zero(),
      this.scene
    );
    this.camera.attachControl(this.canvas, true);
    this.camera.lowerRadiusLimit = 8;
    this.camera.upperRadiusLimit = 30;
    this.keyboardControls = new KeyboardControls(() => {
      void this.exportPng().catch((error) => console.error(error));
    });

    this.engine.runRenderLoop(() => {
      this.keyboardControls?.update(this.camera!);
      if (this.options.rotateScene) this.camera!.alpha += 0.0015;

      for (const sprite of this.sprites) {
        if (this.options.rotateSprites) sprite.angle += 0.003;
        if (this.options.driftSprites) {
          sprite.position.y += 0.002;
          const driftLimit = this.portraitMode ? 5 : 6;
          if (sprite.position.y > driftLimit) sprite.position.y = -driftLimit;
        }
      }
      this.scene?.render();
    });

    window.addEventListener('resize', this.resizeHandler);
  }

  private createSprites() {
    this.spriteManager = new SpriteManager(
      'randomAsiaSprites',
      this.atlasUrl!,
      this.options.maxSprites,
      { width: this.options.cellSize, height: this.options.cellSize },
      this.scene!
    );
  }

  private async loadGlbs() {
    if (!this.scene || !this.glbUrls.length) return;

    this.glbContainers = await Promise.all(
      this.glbUrls.map(async (url) => {
        const separator = url.lastIndexOf('/');
        const rootUrl = separator >= 0 ? url.slice(0, separator + 1) : '';
        const sceneFilename = separator >= 0 ? url.slice(separator + 1) : url;
        const container = await SceneLoader.LoadAssetContainerAsync(rootUrl, sceneFilename, this.scene!);
        const sourceNodes: Node[] = [];
        for (const rootNode of container.rootNodes) {
          sourceNodes.push(rootNode);
        }
        container.removeAllFromScene();
        this.perAssetGlbSourceNodes.set(url, sourceNodes);
        return container;
      })
    );
  }

  private addRandomGlb = () => {
    if (!this.glbContainers.length || this.glbNodes.length >= this.options.maxGlbs) return;

    const sourceUrl = this.glbUrls[Math.floor(Math.random() * this.glbUrls.length)];
    const sourceIndex = this.glbUrls.indexOf(sourceUrl);
    const container = this.glbContainers[sourceIndex];
    if (!container) return;

    const size =
      this.options.glbMinSize +
      Math.random() * (this.options.glbMaxSize - this.options.glbMinSize);

    const entries = container.instantiateModelsToScene(
      (name) => `random-asia-${name}-${this.glbNodes.length}-${Math.random().toString(36).slice(2, 8)}`
    );

    for (const instance of entries.rootNodes) {
      if (!(instance instanceof TransformNode)) continue;

      instance.position = Vector3.Zero();
      instance.scaling = Vector3.One();
      instance.rotation = Vector3.Zero();

      const bounds = instance.getHierarchyBoundingVectors(true);
      const dimensions = bounds.max.subtract(bounds.min);
      const largestDimension = Math.max(dimensions.x, dimensions.y, dimensions.z);

      if (largestDimension > 0) {
        instance.scaling = Vector3.One().scaleInPlace(size / largestDimension);
      } else {
        instance.scaling = new Vector3(size, size, size);
      }

      const scaledBounds = instance.getHierarchyBoundingVectors(true);
      const scaledCenter = scaledBounds.min
        .add(scaledBounds.max)
        .scaleInPlace(0.5);

      instance.position = this.fitPositionToPortrait(
        this.getRandomSpawnPosition()
      ).subtractInPlace(scaledCenter);
      instance.rotation = new Vector3(
        (Math.random() - 0.5) * Math.PI * 0.35,
        Math.random() * Math.PI * 2,
        (Math.random() - 0.5) * Math.PI * 0.35
      );
      this.glbNodes.push(instance);

      const timer = setTimeout(() => {
        this.disposeTimers.delete(timer);
        const index = this.glbNodes.indexOf(instance);
        if (index !== -1) this.glbNodes.splice(index, 1);
        instance.dispose();
      }, this.options.lifetime);
      this.disposeTimers.add(timer);
    }
  };

  private addRandomSprite = () => {
    if (!this.spriteManager) return;

    const sprite = new Sprite(`random-asia-${this.sprites.length}`, this.spriteManager);
    sprite.cellIndex = Math.floor(Math.random() * this.urls.length);
    sprite.position = this.fitPositionToPortrait(this.getRandomSpawnPosition());
    sprite.size =
      this.options.minSize +
      Math.random() * (this.options.maxSize - this.options.minSize);
    sprite.angle = Math.random() * Math.PI * 2;
    this.sprites.push(sprite);

    const timer = setTimeout(() => {
      this.disposeTimers.delete(timer);
      const index = this.sprites.indexOf(sprite);
      if (index !== -1) this.sprites.splice(index, 1);
      sprite.dispose();
    }, this.options.lifetime);
    this.disposeTimers.add(timer);
  };

  private startSpawning() {
    if (this.interval) return;
    this.addRandomAsset();
    this.interval = setInterval(() => this.addRandomAsset(), this.options.spawnInterval);
  }

  private addRandomAsset = () => {
    const hasSprites = this.urls.length > 0;
    const hasGlbs = this.glbContainers.length > 0;

    if (hasSprites && (!hasGlbs || Math.random() < 0.7)) {
      this.addRandomSprite();
    } else if (hasGlbs) {
      this.addRandomGlb();
    }
  };

  private stopSpawning() {
    if (this.interval) clearInterval(this.interval);
    this.interval = undefined;
  }

  private disposeSprites() {
    for (const timer of this.disposeTimers) clearTimeout(timer);
    this.disposeTimers.clear();
    for (const sprite of this.sprites) sprite.dispose();
    this.sprites.length = 0;
    for (const asset of this.extraSprites) asset.dispose();
    this.extraSprites.length = 0;
    this.disposeGlbNodes();
  }

  private disposeGlbNodes() {
    for (const node of this.glbNodes) node.dispose();
    this.glbNodes.length = 0;
  }

  private disposeGlbs() {
    this.disposeGlbNodes();
    for (const container of this.glbContainers) container.dispose();
    this.glbContainers = [];
  }
}

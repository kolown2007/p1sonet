import {
  ArcRotateCamera,
  Color4,
  Engine,
  HemisphericLight,
  Mesh,
  MeshBuilder,
  Scene,
  SceneLoader,
  Sprite,
  SpriteManager,
  StandardMaterial,
  Texture,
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

interface ResolvedOptions {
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

const DEFAULTS: ResolvedOptions = {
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


class DroppedSpriteAsset {
  public readonly mesh: Mesh;

  constructor(scene: Scene, url: string, position: Vector3, size: number) {
    const texture = new Texture(url, scene, false, false, Texture.NEAREST_NEAREST);
    texture.vScale = -1;
    const material = new StandardMaterial('dropped-image-material', scene);
    material.diffuseTexture = texture;
    material.backFaceCulling = false;

    this.mesh = MeshBuilder.CreatePlane('dropped-image-plane', {
      width: 1,
      height: 1,
      sideOrientation: 2
    }, scene);
    this.mesh.material = material;
    this.mesh.position = position;
    this.mesh.scaling = new Vector3(size, size, size);
    this.mesh.billboardMode = Mesh.BILLBOARDMODE_ALL;
    this.mesh.rotation = Vector3.Zero();
  }

  dispose() {
    this.mesh.dispose();
    const material = this.mesh.material as StandardMaterial | undefined;
    material?.diffuseTexture?.dispose();
    material?.dispose();
  }
}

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
  private resizeHandler = () => this.engine?.resize();
  private cameraMotion: 'left' | 'right' | 'up' | 'none' = 'none';
  private keyboardHandler = (event: KeyboardEvent) => {
    if (event.type === 'keydown') {
      if (event.code === 'KeyP' && !event.repeat) {
        event.preventDefault();
        void this.exportPng().catch((error) => console.error(error));
      } else if (event.code === 'KeyA') {
        event.preventDefault();
        this.cameraMotion = 'left';
      } else if (event.code === 'KeyD') {
        event.preventDefault();
        this.cameraMotion = 'right';
      } else if (event.code === 'KeyW') {
        event.preventDefault();
        this.cameraMotion = 'up';
      } else if (event.code === 'KeyS') {
        event.preventDefault();
        this.cameraMotion = 'none';
      }
    }
  };
  private blurHandler = () => {
    this.cameraMotion = 'none';
  };

  constructor(canvas: HTMLCanvasElement, options: RandomAsiaOptions = {}) {
    this.canvas = canvas;
    this.options = {
      ...DEFAULTS,
      ...options,
      clearColor: options.clearColor ?? DEFAULTS.clearColor
    };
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

  async addImage(
    url: string,
    position: { x?: number; y?: number; z?: number; size?: number } = {}
  ) {
    if (!this.scene) throw new Error('Random Asia is not ready.');

    const asset = new DroppedSpriteAsset(
      this.scene,
      url,
      new Vector3(
        position.x ?? (Math.random() - 0.5) * 18,
        position.y ?? (Math.random() - 0.5) * 10,
        position.z ?? (Math.random() - 0.5) * 14
      ),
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
      instance.position = new Vector3(
        position.x ?? (Math.random() - 0.5) * 18,
        position.y ?? (Math.random() - 0.5) * 10,
        position.z ?? (Math.random() - 0.5) * 14
      ).subtractInPlace(scaledCenter);
    }

    target.position = new Vector3(
      position.x ?? 0,
      position.y ?? 0,
      position.z ?? 0
    );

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

    await new Promise<void>((resolve, reject) => {
      Tools.CreateScreenshot(
        this.engine!,
        this.camera!,
        { width: this.options.exportWidth, height: this.options.exportHeight },
        (dataUrl: string) => {
          try {
            addPngResolution(dataUrl, this.options.exportDpi, this.options.exportFilename);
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
    window.removeEventListener('keydown', this.keyboardHandler);
    window.removeEventListener('keyup', this.keyboardHandler);
    window.removeEventListener('blur', this.blurHandler);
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

    this.engine.runRenderLoop(() => {
      if (this.cameraMotion === 'left') this.camera!.alpha -= 0.0018;
      if (this.cameraMotion === 'right') this.camera!.alpha += 0.0018;
      if (this.cameraMotion === 'up') {
        this.camera!.beta = Math.max(0.05, this.camera!.beta - 0.0012);
      }
      if (this.options.rotateScene) this.camera!.alpha += 0.0015;

      for (const sprite of this.sprites) {
        if (this.options.rotateSprites) sprite.angle += 0.003;
        if (this.options.driftSprites) {
          sprite.position.y += 0.002;
          if (sprite.position.y > 6) sprite.position.y = -6;
        }
      }
      this.scene?.render();
    });

    window.addEventListener('resize', this.resizeHandler);
    window.addEventListener('keydown', this.keyboardHandler);
    window.addEventListener('keyup', this.keyboardHandler);
    window.addEventListener('blur', this.blurHandler);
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

      instance.position = new Vector3(
        (Math.random() - 0.5) * 18,
        (Math.random() - 0.5) * 10,
        (Math.random() - 0.5) * 14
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
    sprite.position = new Vector3(
      (Math.random() - 0.5) * 18,
      (Math.random() - 0.5) * 10,
      (Math.random() - 0.5) * 14
    );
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

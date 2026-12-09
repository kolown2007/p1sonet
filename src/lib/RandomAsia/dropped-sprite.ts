import {
  Mesh,
  MeshBuilder,
  Scene,
  StandardMaterial,
  Texture,
  Vector3
} from '@babylonjs/core';

export class DroppedSpriteAsset {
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

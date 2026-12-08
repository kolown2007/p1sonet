export async function createSpriteAtlas(
  urls: string[],
  cellSize: number,
  columns: number
) {
  const rows = Math.ceil(urls.length / columns);
  const atlas = document.createElement('canvas');
  atlas.width = columns * cellSize;
  atlas.height = rows * cellSize;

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
        (cellSize - 32) / image.naturalWidth,
        (cellSize - 32) / image.naturalHeight
      );
      const width = image.naturalWidth * scale;
      const height = image.naturalHeight * scale;
      const x = column * cellSize + (cellSize - width) / 2;
      const y = row * cellSize + (cellSize - height) / 2;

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

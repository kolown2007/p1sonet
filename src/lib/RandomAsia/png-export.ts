function crc32(bytes: Uint8Array) {
  let crc = 0xffffffff;
  for (const byte of bytes) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit++) {
      crc = (crc >>> 1) ^ ((crc & 1) ? 0xedb88320 : 0);
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function writeUint32(bytes: Uint8Array, offset: number, value: number) {
  bytes[offset] = (value >>> 24) & 0xff;
  bytes[offset + 1] = (value >>> 16) & 0xff;
  bytes[offset + 2] = (value >>> 8) & 0xff;
  bytes[offset + 3] = value & 0xff;
}

export function addPngResolution(dataUrl: string, dpi: number, filename: string) {
  const binary = atob(dataUrl.split(',')[1]);
  const png = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index++) {
    png[index] = binary.charCodeAt(index);
  }

  const ihdrLength = (png[8] << 24) | (png[9] << 16) | (png[10] << 8) | png[11];
  const ihdrEnd = 8 + 12 + ihdrLength;
  const pixelsPerMeter = Math.round(dpi / 0.0254);
  const data = new Uint8Array(9);
  const chunk = new Uint8Array(21);

  writeUint32(data, 0, pixelsPerMeter);
  writeUint32(data, 4, pixelsPerMeter);
  data[8] = 1;
  writeUint32(chunk, 0, data.length);
  chunk.set([0x70, 0x48, 0x59, 0x73], 4);
  chunk.set(data, 8);
  writeUint32(chunk, 17, crc32(chunk.slice(4, 17)));

  const result = new Uint8Array(png.length + chunk.length);
  result.set(png.slice(0, ihdrEnd), 0);
  result.set(chunk, ihdrEnd);
  result.set(png.slice(ihdrEnd), ihdrEnd + chunk.length);

  const blob = new Blob([result], { type: 'image/png' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

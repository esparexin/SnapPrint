export function createDocumentRaster(
  width: number,
  height: number,
  rectangles: ReadonlyArray<{ x: number; y: number; width: number; height: number }>,
  background = 38,
  paper = 225
) {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const onPaper = rectangles.some(
        (r) => x >= r.x && x < r.x + r.width && y >= r.y && y < r.y + r.height
      );
      const offset = (y * width + x) * 4;
      data.fill(onPaper ? paper : background, offset, offset + 3);
      data[offset + 3] = 255;
    }
  }
  return { width, height, data };
}

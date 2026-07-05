export function rgbToHsv(r: number, g: number, b: number): [number, number, number] {
  const rNorm = r / 255;
  const gNorm = g / 255;
  const bNorm = b / 255;

  const max = Math.max(rNorm, gNorm, bNorm);
  const min = Math.min(rNorm, gNorm, bNorm);
  const delta = max - min;

  let h = 0;
  const s = max === 0 ? 0 : (delta / max) * 100;
  const v = max * 100;

  if (delta > 0.0001) {
    if (max === rNorm) {
      h = 60 * (((gNorm - bNorm) / delta) % 6);
    } else if (max === gNorm) {
      h = 60 * ((bNorm - rNorm) / delta + 2);
    } else {
      h = 60 * ((rNorm - gNorm) / delta + 4);
    }
  }

  if (h < 0) h += 360;
  return [h, Math.round(s), Math.round(v)];
}

export function grayscale(imageData: ImageData): ImageData {
  const { width, height, data } = imageData;
  const out = new Uint8ClampedArray(data.length);
  const len = width * height;

  for (let i = 0; i < len; i++) {
    const offset = i * 4;
    const r = data[offset];
    const g = data[offset + 1];
    const b = data[offset + 2];
    const gray = Math.round(0.299 * r + 0.587 * g + 0.114 * b);
    out[offset] = gray;
    out[offset + 1] = gray;
    out[offset + 2] = gray;
    out[offset + 3] = 255;
  }

  return new ImageData(out, width, height);
}

export function createBinaryImage(grayData: ImageData, threshold: number): ImageData {
  const { width, height, data } = grayData;
  const out = new Uint8ClampedArray(data.length);
  const len = width * height;

  for (let i = 0; i < len; i++) {
    const val = data[i * 4]; // grayscale R channel
    const bin = val >= threshold ? 255 : 0;
    out[i * 4] = bin;
    out[i * 4 + 1] = bin;
    out[i * 4 + 2] = bin;
    out[i * 4 + 3] = 255;
  }

  return new ImageData(out, width, height);
}

export function downscaleImageData(imageData: ImageData, targetWidth: number): ImageData {
  if (imageData.width <= targetWidth) return imageData;

  const scale = targetWidth / imageData.width;
  const newW = targetWidth;
  const newH = Math.floor(imageData.height * scale);

  const offscreen = new OffscreenCanvas(newW, newH);
  const offCtx = offscreen.getContext('2d')!;

  const canvas = new OffscreenCanvas(imageData.width, imageData.height);
  const ctx = canvas.getContext('2d')!;
  ctx.putImageData(imageData, 0, 0);

  offCtx.drawImage(canvas, 0, 0, newW, newH);
  return offCtx.getImageData(0, 0, newW, newH);
}

export function sampleRegion(imageData: ImageData, cx: number, cy: number, radius: number): { avgH: number; avgS: number; avgV: number } {
  const { width, height, data } = imageData;
  let hSum = 0, sSum = 0, vSum = 0, count = 0;

  const xStart = Math.max(0, cx - radius);
  const xEnd = Math.min(width - 1, cx + radius);
  const yStart = Math.max(0, cy - radius);
  const yEnd = Math.min(height - 1, cy + radius);

  for (let y = yStart; y <= yEnd; y++) {
    for (let x = xStart; x <= xEnd; x++) {
      const dx = x - cx;
      const dy = y - cy;
      if (dx * dx + dy * dy > radius * radius) continue;

      const i = (y * width + x) * 4;
      const [h, s, v] = rgbToHsv(data[i], data[i + 1], data[i + 2]);
      hSum += h;
      sSum += s;
      vSum += v;
      count++;
    }
  }

  if (count === 0) return { avgH: 0, avgS: 0, avgV: 0 };
  return {
    avgH: hSum / count,
    avgS: sSum / count,
    avgV: vSum / count,
  };
}

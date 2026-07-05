import '@testing-library/jest-dom/vitest';

// Polyfill browser APIs not available in jsdom
if (typeof globalThis.ImageData === 'undefined') {
  // @ts-expect-error - minimal polyfill
  globalThis.ImageData = class ImageData {
    data: Uint8ClampedArray;
    width: number;
    height: number;
    colorSpace?: PredefinedColorSpace;
    constructor(data: Uint8ClampedArray | number, widthOrSw?: number, height?: number) {
      if (typeof data === 'number') {
        const sw = data;
        const sh = widthOrSw!;
        this.data = new Uint8ClampedArray(sw * sh * 4);
        this.width = sw;
        this.height = sh;
      } else {
        this.data = data;
        this.width = widthOrSw!;
        this.height = height!;
      }
    }
  };
}

if (typeof globalThis.OffscreenCanvas === 'undefined') {
  // @ts-expect-error - minimal polyfill
  globalThis.OffscreenCanvas = class OffscreenCanvas {
    width: number;
    height: number;

    constructor(w: number, h: number) {
      this.width = w;
      this.height = h;
    }

    getContext(_type: string) {
      return {
        putImageData(_id: ImageData, _x: number, _y: number) { /* noop */ },
        getImageData(_x: number, _y: number, w: number, h: number) {
          const data = new Uint8ClampedArray(w * h * 4);
          return new ImageData(data, w, h);
        },
        drawImage(_img: unknown, _sx: number, _sy: number, _sw: number, _sh: number, _dx: number, _dy: number, _dw: number, _dh: number) { /* noop */ },
      };
    }
  };
}

// Mock performance.now if not available
if (typeof globalThis.performance === 'undefined') {
  // @ts-expect-error
  globalThis.performance = { now: () => Date.now() };
}

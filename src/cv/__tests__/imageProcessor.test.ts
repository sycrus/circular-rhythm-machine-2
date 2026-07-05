import { describe, it, expect } from 'vitest';
import { rgbToHsv, grayscale, createBinaryImage, downscaleImageData } from '../imageProcessor';

describe('rgbToHsv', () => {
  it('converts pure red (255,0,0) to HSV (0, 100, 100)', () => {
    const [h, s, v] = rgbToHsv(255, 0, 0);
    expect(h).toBeCloseTo(0, 0);
    expect(s).toBe(100);
    expect(v).toBe(100);
  });

  it('converts pure green (0,255,0) to HSV (120, 100, 100)', () => {
    const [h, s, v] = rgbToHsv(0, 255, 0);
    expect(h).toBeCloseTo(120, 0);
    expect(s).toBe(100);
    expect(v).toBe(100);
  });

  it('converts pure blue (0,0,255) to HSV (240, 100, 100)', () => {
    const [h] = rgbToHsv(0, 0, 255);
    expect(h).toBeCloseTo(240, 0);
  });

  it('converts black (0,0,0) to HSV (0, 0, 0)', () => {
    const [, s, v] = rgbToHsv(0, 0, 0);
    expect(s).toBe(0);
    expect(v).toBe(0);
  });

  it('converts white (255,255,255) to HSV (0, 0, 100)', () => {
    const [, s, v] = rgbToHsv(255, 255, 255);
    expect(s).toBe(0);
    expect(v).toBe(100);
  });

  it('converts gray (128,128,128) to HSV with 0 saturation', () => {
    const [, s, v] = rgbToHsv(128, 128, 128);
    expect(s).toBe(0);
    expect(v).toBeCloseTo(50, 0);
  });
});

describe('grayscale', () => {
  it('converts ImageData to grayscale', () => {
    const data = new Uint8ClampedArray([
      255, 0, 0, 255,    // red pixel
      0, 255, 0, 255,    // green pixel
      0, 0, 255, 255,    // blue pixel
      255, 255, 255, 255, // white pixel
    ]);
    const id = new ImageData(data, 2, 2);

    const result = grayscale(id);

    // Red is ~76, green ~150, blue ~29 in grayscale (luminance formula)
    expect(result.data[0]).toBeGreaterThan(50);  // red
    expect(result.data[4]).toBeGreaterThan(100); // green
    expect(result.data[8]).toBeLessThan(50);     // blue
    expect(result.data[12]).toBe(255);           // white
    expect(result.width).toBe(2);
    expect(result.height).toBe(2);
  });
});

describe('createBinaryImage', () => {
  it('creates binary image from grayscale with threshold', () => {
    const data = new Uint8ClampedArray([
      200, 0, 0, 255,  // bright
      50, 0, 0, 255,   // dark
      100, 0, 0, 255,  // borderline
      10, 0, 0, 255,   // very dark
    ]);
    const gray = new ImageData(data, 2, 2);

    const binary = createBinaryImage(gray, 100);

    expect(binary.data[0]).toBe(255); // above threshold
    expect(binary.data[4]).toBe(0);   // below threshold
    expect(binary.data[8]).toBe(255); // >= threshold
    expect(binary.data[12]).toBe(0);  // below threshold
  });
});

describe('downscaleImageData', () => {
  it('downscales to target width while maintaining aspect ratio', () => {
    const data = new Uint8ClampedArray(400 * 300 * 4);
    // Fill with known data
    for (let y = 0; y < 300; y++) {
      for (let x = 0; x < 400; x++) {
        const i = (y * 400 + x) * 4;
        data[i] = (x / 400) * 255;
        data[i + 1] = (y / 300) * 255;
        data[i + 2] = 128;
        data[i + 3] = 255;
      }
    }
    const id = new ImageData(data, 400, 300);

    const result = downscaleImageData(id, 200);

    expect(result.width).toBe(200);
    expect(result.height).toBe(150);
  });

  it('returns same image if already smaller than target', () => {
    const data = new Uint8ClampedArray(100 * 80 * 4);
    const id = new ImageData(data, 100, 80);

    const result = downscaleImageData(id, 320);

    expect(result.width).toBe(100);
    expect(result.height).toBe(80);
  });
});

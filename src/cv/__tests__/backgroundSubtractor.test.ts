import { describe, it, expect, beforeEach } from 'vitest';
import { BackgroundSubtractor } from '../backgroundSubtractor';

function makeGrayFrame(width: number, height: number, fillValue: number): ImageData {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < width * height; i++) {
    data[i * 4] = fillValue;
    data[i * 4 + 1] = fillValue;
    data[i * 4 + 2] = fillValue;
    data[i * 4 + 3] = 255;
  }
  return new ImageData(data, width, height);
}

function makeFrameWithRect(
  width: number,
  height: number,
  bgValue: number,
  rectX: number,
  rectY: number,
  rectW: number,
  rectH: number,
  rectValue: number,
): ImageData {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4;
      const inRect =
        x >= rectX && x < rectX + rectW &&
        y >= rectY && y < rectY + rectH;
      const val = inRect ? rectValue : bgValue;
      data[i] = val;
      data[i + 1] = val;
      data[i + 2] = val;
      data[i + 3] = 255;
    }
  }
  return new ImageData(data, width, height);
}

describe('BackgroundSubtractor', () => {
  let sub: BackgroundSubtractor;

  beforeEach(() => {
    sub = new BackgroundSubtractor({
      threshold: 30,
      learningRate: 0.01,
      warmupFrames: 5,
    });
  });

  it('returns null during warmup', () => {
    const frame = makeGrayFrame(10, 10, 128);
    for (let i = 0; i < 5; i++) {
      const result = sub.process(frame);
      expect(result).toBeNull();
    }
  });

  it('returns foreground after warmup when object appears', () => {
    // Warmup with empty background
    const bgFrame = makeGrayFrame(10, 10, 128);
    for (let i = 0; i < 5; i++) {
      sub.process(bgFrame);
    }

    // Frame with a dark object (value 40 vs bg 128)
    const objFrame = makeFrameWithRect(10, 10, 128, 3, 3, 4, 4, 40);
    const result = sub.process(objFrame);

    expect(result).not.toBeNull();
    // The object pixels should be marked as foreground (255)
    // Center of object at (5, 5)
    const centerIdx = (5 * 10 + 5) * 4;
    expect(result!.data[centerIdx]).toBe(255);
  });

  it('adapts slowly to background changes', () => {
    // Warmup
    const bgFrame = makeGrayFrame(10, 10, 128);
    for (let i = 0; i < 5; i++) sub.process(bgFrame);

    // Gradual lighting change
    for (let i = 0; i < 50; i++) {
      const brighter = makeGrayFrame(10, 10, 140);
      sub.process(brighter);
    }

    // After adaptation, the brighter frame should produce very few foreground pixels
    const adapted = makeGrayFrame(10, 10, 140);
    const result = sub.process(adapted);
    expect(result).not.toBeNull();
    // Most pixels should be background (0) since adaptation caught up
    let fgCount = 0;
    if (result) {
      for (let i = 0; i < 100; i++) {
        if (result.data[i * 4] === 255) fgCount++;
      }
    }
    expect(fgCount).toBeLessThan(10);
  });
});

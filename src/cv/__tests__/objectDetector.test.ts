import { describe, it, expect, beforeEach } from 'vitest';
import { ObjectDetector, type DetectorConfig } from '../objectDetector';
import { DEFAULT_COLOR_BUCKETS } from '../colorClassifier';
import { DEFAULT_SHAPE_BUCKETS } from '../shapeClassifier';

function makeBinaryImage(width: number, height: number): ImageData {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < width * height; i++) {
    data[i * 4 + 3] = 255;
  }
  return new ImageData(data, width, height);
}

function drawRect(
  img: ImageData,
  x: number, y: number,
  w: number, h: number,
  value: number = 255,
): void {
  for (let dy = 0; dy < h; dy++) {
    for (let dx = 0; dx < w; dx++) {
      const i = ((y + dy) * img.width + (x + dx)) * 4;
      img.data[i] = value;
      img.data[i + 1] = value;
      img.data[i + 2] = value;
    }
  }
}

describe('ObjectDetector', () => {
  let detector: ObjectDetector;
  const config: DetectorConfig = {
    minArea: 30,
    maxArea: 10000,
    detectionConfidence: 1, // 1 for tests (no temporal delay)
    absenceThreshold: 3,
  };

  beforeEach(() => {
    detector = new ObjectDetector(config);
  });

  it('detects a single white blob on black background', () => {
    const img = makeBinaryImage(100, 100);
    drawRect(img, 40, 40, 10, 10, 255); // white rect

    const colorImg = makeBinaryImage(100, 100);
    drawRect(colorImg, 40, 40, 10, 10, 128); // gray rect for color

    const objects = detector.process(img, colorImg, DEFAULT_COLOR_BUCKETS, DEFAULT_SHAPE_BUCKETS);

    expect(objects.length).toBe(1);
    expect(objects[0].area).toBe(100);
    expect(objects[0].centroidX).toBeGreaterThan(0.4);
    expect(objects[0].centroidX).toBeLessThan(0.5);
  });

  it('detects two separated blobs', () => {
    const img = makeBinaryImage(100, 100);
    drawRect(img, 10, 10, 8, 8, 255);
    drawRect(img, 80, 80, 8, 8, 255);

    const colorImg = makeBinaryImage(100, 100);

    const objects = detector.process(img, colorImg, DEFAULT_COLOR_BUCKETS, DEFAULT_SHAPE_BUCKETS);

    expect(objects.length).toBe(2);
  });

  it('filters blobs smaller than minArea', () => {
    const img = makeBinaryImage(100, 100);
    drawRect(img, 40, 40, 3, 3, 255); // 9 px² < minArea 30

    const colorImg = makeBinaryImage(100, 100);

    const objects = detector.process(img, colorImg, DEFAULT_COLOR_BUCKETS, DEFAULT_SHAPE_BUCKETS);
    expect(objects.length).toBe(0);
  });

  it('assigns sequential IDs', () => {
    const img = makeBinaryImage(100, 100);
    drawRect(img, 20, 20, 10, 10, 255);
    drawRect(img, 70, 70, 10, 10, 255);

    const colorImg = makeBinaryImage(100, 100);

    const objects = detector.process(img, colorImg, DEFAULT_COLOR_BUCKETS, DEFAULT_SHAPE_BUCKETS);
    expect(objects[0].id).not.toBe(objects[1].id);
  });

  it('returns empty array for empty frame', () => {
    const img = makeBinaryImage(100, 100);
    const colorImg = makeBinaryImage(100, 100);
    const objects = detector.process(img, colorImg, DEFAULT_COLOR_BUCKETS, DEFAULT_SHAPE_BUCKETS);
    expect(objects.length).toBe(0);
  });

  it('tracks objects across frames with stable IDs', () => {
    const img1 = makeBinaryImage(100, 100);
    drawRect(img1, 40, 40, 10, 10, 255);
    const colorImg = makeBinaryImage(100, 100);

    const first = detector.process(img1, colorImg, DEFAULT_COLOR_BUCKETS, DEFAULT_SHAPE_BUCKETS);
    const id1 = first[0].id;

    // Same blob at slightly different position
    const img2 = makeBinaryImage(100, 100);
    drawRect(img2, 42, 41, 10, 10, 255);
    const second = detector.process(img2, colorImg, DEFAULT_COLOR_BUCKETS, DEFAULT_SHAPE_BUCKETS);

    expect(second.length).toBe(1);
    expect(second[0].id).toBe(id1);
  });

  it('removes objects after absence threshold', () => {
    const img = makeBinaryImage(100, 100);
    drawRect(img, 40, 40, 10, 10, 255);
    const colorImg = makeBinaryImage(100, 100);

    // First detection
    detector.process(img, colorImg, DEFAULT_COLOR_BUCKETS, DEFAULT_SHAPE_BUCKETS);

    // Send empty frames (object removed)
    for (let i = 0; i < 4; i++) {
      const empty = makeBinaryImage(100, 100);
      detector.process(empty, colorImg, DEFAULT_COLOR_BUCKETS, DEFAULT_SHAPE_BUCKETS);
    }

    const result = detector.process(
      makeBinaryImage(100, 100),
      colorImg,
      DEFAULT_COLOR_BUCKETS,
      DEFAULT_SHAPE_BUCKETS,
    );
    expect(result.length).toBe(0);
  });

  it('computes shape metrics', () => {
    // A large rectangle has known shape properties
    const img = makeBinaryImage(100, 100);
    drawRect(img, 30, 30, 20, 20, 255); // 20x20 square, area=400

    const colorImg = makeBinaryImage(100, 100);
    drawRect(colorImg, 30, 30, 20, 20, 128);

    const objects = detector.process(img, colorImg, DEFAULT_COLOR_BUCKETS, DEFAULT_SHAPE_BUCKETS);

    expect(objects.length).toBe(1);
    expect(objects[0].shapeLabel).toBe('rectangle');
    expect(objects[0].rectangularity).toBeGreaterThan(0.8);
    expect(objects[0].area).toBe(400);
  });
});

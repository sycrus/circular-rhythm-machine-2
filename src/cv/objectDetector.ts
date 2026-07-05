import type { DetectedObject, BoundingBox } from '../types';
import { sampleRegion } from './imageProcessor';
import { classifyColor, type ColorBucket } from './colorClassifier';
import { classifyShape, type ShapeBucket } from './shapeClassifier';

export interface DetectorConfig {
  minArea: number;
  maxArea: number;
  detectionConfidence: number;
  absenceThreshold: number;
}

interface TrackedBlob {
  id: number;
  centroidX: number;
  centroidY: number;
  area: number;
  perimeter: number;
  boundingBox: BoundingBox;
  circularity: number;
  rectangularity: number;
  aspectRatio: number;
  vertexCount: number;
  consecutiveDetections: number;
  firstSeenAt: number;
  lastSeenAt: number;
  absent: number;
}

interface Label {
  root: number;
  size: number;
  sumX: number;
  sumY: number;
  minX: number; maxX: number;
  minY: number; maxY: number;
  // Perimeter tracking for circularity
  perimeterPixels: number;
}

export class ObjectDetector {
  private config: DetectorConfig;
  private nextId = 1;
  private tracked: TrackedBlob[] = [];

  constructor(config: DetectorConfig) {
    this.config = config;
  }

  process(
    binaryImage: ImageData,
    colorImage: ImageData,
    colorBuckets: ColorBucket[],
    shapeBuckets: ShapeBucket[],
  ): DetectedObject[] {
    const blobs = this.extractBlobs(binaryImage);
    const filtered = blobs.filter(
      b => b.size >= this.config.minArea && b.size <= this.config.maxArea,
    );

    const now = performance.now();

    // Convert to tracked blobs with shape metrics
    const currentBlobs: TrackedBlob[] = filtered.map((blob, idx) => {
      const cx = blob.sumX / blob.size;
      const cy = blob.sumY / blob.size;
      const bbox: BoundingBox = {
        x: blob.minX,
        y: blob.minY,
        width: blob.maxX - blob.minX + 1,
        height: blob.maxY - blob.minY + 1,
      };
      const perimeter = blob.perimeterPixels;
      const circularity = perimeter > 0
        ? (4 * Math.PI * blob.size) / (perimeter * perimeter)
        : 0;
      const rectArea = bbox.width * bbox.height;
      const rectangularity = rectArea > 0 ? blob.size / rectArea : 0;
      const aspectRatio = bbox.height > 0 ? bbox.width / bbox.height : 0;
      const vertexCount = this.estimateVertices(blob, binaryImage.width);

      return {
        id: idx, // temporary, matched later
        centroidX: cx / binaryImage.width,
        centroidY: cy / binaryImage.height,
        area: blob.size,
        perimeter,
        boundingBox: bbox,
        circularity,
        rectangularity,
        aspectRatio,
        vertexCount,
        consecutiveDetections: 1,
        firstSeenAt: now,
        lastSeenAt: now,
        absent: 0,
      };
    });

    // Temporal matching
    this.matchAndTrack(currentBlobs);

    // Remove absent objects
    this.tracked = this.tracked.filter(t => t.absent < this.config.absenceThreshold);

    // Build detected objects with color + shape
    const results: DetectedObject[] = [];
    for (const t of this.tracked) {
      if (t.consecutiveDetections < this.config.detectionConfidence) continue;

      const cxPx = Math.round(t.centroidX * binaryImage.width);
      const cyPx = Math.round(t.centroidY * binaryImage.height);

      // Color classification
      const colorSample = sampleRegion(colorImage, cxPx, cyPx, 5);
      const colorResult = classifyColor(
        colorSample.avgH, colorSample.avgS, colorSample.avgV,
        colorBuckets,
      );

      // Shape classification
      const shapeResult = classifyShape(
        t.circularity, t.rectangularity, t.vertexCount,
        shapeBuckets,
      );

      // Combined label
      let classifierLabel: string;
      if (colorResult.label !== 'unclassified' && shapeResult.label !== 'irregular') {
        classifierLabel = `${colorResult.label}-${shapeResult.label}`;
      } else if (colorResult.label !== 'unclassified') {
        classifierLabel = colorResult.label;
      } else if (shapeResult.label !== 'irregular') {
        classifierLabel = shapeResult.label;
      } else {
        classifierLabel = 'unclassified';
      }

      results.push({
        id: t.id,
        centroidX: t.centroidX,
        centroidY: t.centroidY,
        area: t.area,
        perimeter: t.perimeter,
        boundingBox: t.boundingBox,
        confidence: t.consecutiveDetections / this.config.detectionConfidence,
        trackIndex: null, // filled in by coordinate mapper
        polarAngle: null,
        xPosition: null,
        yPosition: null,
        classifierLabel,
        colorLabel: colorResult.label,
        colorConfidence: colorResult.confidence,
        avgHue: colorSample.avgH,
        avgSaturation: colorSample.avgS,
        avgValue: colorSample.avgV,
        shapeLabel: shapeResult.label,
        shapeConfidence: shapeResult.confidence,
        circularity: t.circularity,
        rectangularity: t.rectangularity,
        aspectRatio: t.aspectRatio,
        vertexCount: t.vertexCount,
        firstSeenAt: t.firstSeenAt,
        lastSeenAt: t.lastSeenAt,
        consecutiveDetections: t.consecutiveDetections,
      });
    }

    return results;
  }

  private matchAndTrack(current: TrackedBlob[]): void {
    const MAX_DIST = 0.05; // normalized coordinate distance

    const used = new Set<number>();

    for (const blob of current) {
      let bestMatch: TrackedBlob | null = null;
      let bestDist = Infinity;

      for (const t of this.tracked) {
        if (used.has(t.id)) continue;
        const dx = blob.centroidX - t.centroidX;
        const dy = blob.centroidY - t.centroidY;
        const dist = Math.sqrt(dx * dx + dy * dy);

        if (dist < MAX_DIST && dist < bestDist) {
          bestDist = dist;
          bestMatch = t;
        }
      }

      if (bestMatch) {
        used.add(bestMatch.id);
        blob.id = bestMatch.id;
        blob.consecutiveDetections = bestMatch.consecutiveDetections + 1;
        blob.firstSeenAt = bestMatch.firstSeenAt;
      } else {
        blob.id = this.nextId++;
      }
    }

    // Mark unmatched tracked objects as absent
    for (const t of this.tracked) {
      if (!used.has(t.id)) {
        t.absent++;
      }
    }

    // Replace tracked list with current (keeping matched state)
    this.tracked = current;
  }

  // ─── Connected-component labeling (two-pass, 4-connectivity) ───

  private extractBlobs(binary: ImageData): Label[] {
    const { width, height, data } = binary;
    const labels = new Int32Array(width * height).fill(-1);
    const parents: number[] = [];

    let nextLabel = 0;

    // Pass 1: assign provisional labels
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const idx = y * width + x;
        if (data[idx * 4] < 128) continue;

        const top = y > 0 ? labels[(y - 1) * width + x] : -1;
        const left = x > 0 ? labels[y * width + (x - 1)] : -1;

        if (top < 0 && left < 0) {
          labels[idx] = nextLabel;
          parents[nextLabel] = nextLabel;
          nextLabel++;
        } else if (top >= 0 && left < 0) {
          labels[idx] = top;
        } else if (left >= 0 && top < 0) {
          labels[idx] = left;
        } else if (top === left) {
          labels[idx] = top;
        } else {
          labels[idx] = top;
          // Union
          const rootTop = this.findRoot(parents, top);
          const rootLeft = this.findRoot(parents, left);
          if (rootTop !== rootLeft) {
            parents[Math.max(rootTop, rootLeft)] = Math.min(rootTop, rootLeft);
          }
        }
      }
    }

    // Pass 2: collapse equivalences and accumulate stats
    const blobs = new Map<number, Label>();

    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const idx = y * width + x;
        if (data[idx * 4] < 128) continue;

        let label = labels[idx];
        label = this.findRoot(parents, label);
        labels[idx] = label;

        if (!blobs.has(label)) {
          blobs.set(label, {
            root: label,
            size: 0,
            sumX: 0,
            sumY: 0,
            minX: x,
            maxX: x,
            minY: y,
            maxY: y,
            perimeterPixels: 0,
          });
        }

        const blob = blobs.get(label)!;
        blob.size++;
        blob.sumX += x;
        blob.sumY += y;
        blob.minX = Math.min(blob.minX, x);
        blob.maxX = Math.max(blob.maxX, x);
        blob.minY = Math.min(blob.minY, y);
        blob.maxY = Math.max(blob.maxY, y);

        // Check 4-neighbors: if any neighbor is background, this is a perimeter pixel
        if (
          x === 0 || x === width - 1 || y === 0 || y === height - 1 ||
          data[(y * width + x - 1) * 4] < 128 ||
          data[(y * width + x + 1) * 4] < 128 ||
          data[((y - 1) * width + x) * 4] < 128 ||
          data[((y + 1) * width + x) * 4] < 128
        ) {
          blob.perimeterPixels++;
        }
      }
    }

    return Array.from(blobs.values());
  }

  private findRoot(parents: number[], label: number): number {
    while (parents[label] !== label) {
      parents[label] = parents[parents[label]]; // path compression
      label = parents[label];
    }
    return label;
  }

  private estimateVertices(blob: Label, _width: number): number {
    // Use perimeter-to-area ratio to distinguish shapes
    // For a given area: circles have the smallest perimeter, then squares, then irregular shapes
    const idealCircularPerimeter = 2 * Math.sqrt(Math.PI * blob.size);
    const ratio = blob.perimeterPixels / (idealCircularPerimeter || 1);

    // High rectangularity + moderate ratio = rectangle
    const bboxArea = (blob.maxX - blob.minX + 1) * (blob.maxY - blob.minY + 1);
    const rectangularity = bboxArea > 0 ? blob.size / bboxArea : 0;

    if (rectangularity > 0.8 && ratio < 1.25 && ratio > 1.05) return 4;   // square/rectangle
    if (ratio < 1.1) return 8;                                               // circle-like
    if (ratio < 1.3) return 3;                                               // triangle-like
    if (ratio > 1.8) return 12;                                              // very irregular
    return 6;
  }
}

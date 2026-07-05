export interface ShapeBucket {
  label: string;
  circularityMin: number; circularityMax: number;
  rectangularityMin: number; rectangularityMax: number;
  minVertices: number; maxVertices: number;
  enabled: boolean;
}

export interface ShapeResult {
  label: string;
  confidence: number;
}

export function classifyShape(
  circularity: number,
  rectangularity: number,
  vertexCount: number,
  buckets: ShapeBucket[],
): ShapeResult {
  for (const bucket of buckets) {
    if (!bucket.enabled) continue;

    const circOk =
      bucket.circularityMin <= circularity &&
      circularity <= bucket.circularityMax;
    const rectOk =
      bucket.rectangularityMin <= rectangularity &&
      rectangularity <= bucket.rectangularityMax;
    const verticesOk =
      bucket.minVertices <= vertexCount &&
      vertexCount <= bucket.maxVertices;

    if (circOk && rectOk && verticesOk) {
      return {
        label: bucket.label,
        confidence: computeShapeConfidence(circularity, rectangularity, vertexCount, bucket),
      };
    }
  }

  return { label: 'irregular', confidence: 0 };
}

function computeShapeConfidence(
  circularity: number,
  rectangularity: number,
  vertexCount: number,
  bucket: ShapeBucket,
): number {
  const circCenter = (bucket.circularityMin + bucket.circularityMax) / 2;
  const circRange = Math.max((bucket.circularityMax - bucket.circularityMin) / 2, 0.1);
  const circFit = 1 - Math.min(Math.abs(circularity - circCenter) / circRange, 1);

  const rectCenter = (bucket.rectangularityMin + bucket.rectangularityMax) / 2;
  const rectRange = Math.max((bucket.rectangularityMax - bucket.rectangularityMin) / 2, 0.1);
  const rectFit = 1 - Math.min(Math.abs(rectangularity - rectCenter) / rectRange, 1);

  const vertCenter = (bucket.minVertices + bucket.maxVertices) / 2;
  const vertRange = Math.max((bucket.maxVertices - bucket.minVertices) / 2, 1);
  const vertFit = 1 - Math.min(Math.abs(vertexCount - vertCenter) / vertRange, 1);

  // Being in the range at all guarantees at least 0.3 confidence
  return Math.max((circFit + rectFit + vertFit) / 3, 0.3);
}

export const DEFAULT_SHAPE_BUCKETS: ShapeBucket[] = [
  {
    label: 'circle',
    circularityMin: 0.80, circularityMax: 1.0,
    rectangularityMin: 0, rectangularityMax: 1.0,
    minVertices: 6, maxVertices: 100,
    enabled: true,
  },
  {
    label: 'rectangle',
    circularityMin: 0, circularityMax: 1.0,
    rectangularityMin: 0.75, rectangularityMax: 1.0,
    minVertices: 4, maxVertices: 5,
    enabled: true,
  },
  {
    label: 'triangle',
    circularityMin: 0, circularityMax: 1.0,
    rectangularityMin: 0, rectangularityMax: 1.0,
    minVertices: 3, maxVertices: 4,
    enabled: true,
  },
  {
    label: 'irregular',
    circularityMin: 0, circularityMax: 1.0,
    rectangularityMin: 0, rectangularityMax: 1.0,
    minVertices: 0, maxVertices: 100,
    enabled: true,
  },
];

# Computer Vision Pipeline

## Overview

Processes camera frames to detect physical objects placed on the track surface. Classifies each object by color, shape, or both — so that different kinds of objects on the same track can trigger different notes. Uses background subtraction, connected-component labeling, HSV color thresholding, and contour shape analysis.

## Pipeline Stages

```
Camera Frame (VideoFrame or ImageData)
  │
  ▼
[1. Downscale] ─── Scale to 320px wide
  │
  ├──────────────────────────────────┐
  ▼                                  ▼
[2a. Grayscale]                 [2b. RGB → HSV]
  │                                  │
  ▼                                  │
[3. Background Subtract]             │
  │                                  │
  ▼                                  │
[4. Morphological Open]              │
  │                                  │
  ▼                                  │
[5. Threshold → Binary]              │
  │                                  │
  ▼                                  │
[6. Connected Components]            │
  │                                  │
  ▼                                  │
[7. Filter by Area]                  │
  │                                  │
  ▼                                  │
[8. Extract Contours]                │
  │                                  │
  ├────────────────────┐             │
  ▼                    ▼             ▼
[9a. Color Sample]  [9b. Shape Analysis]
  │                    │
  ▼                    ▼
[10a. Color Classify] [10b. Shape Classify]
  │                    │
  └────────┬───────────┘
           ▼
[11. Combine Labels] ─── Produce final classifier label per mode
  │
  ▼
[12. Coordinate Mapping]
  │
  ▼
[13. Temporal Tracking]
  │
  ▼
Output: DetectedObject[] (with classifierLabel)
```

## Types

```ts
type ClassifierMode = 'color' | 'shape' | 'color+shape';

interface CVConfig {
  minArea: number;
  maxArea: number;
  bgThreshold: number;
  learningRate: number;
  warmupFrames: number;
  detectionConfidence: number;
  absenceThreshold: number;
  colorSampleRadius: number;     // default 5
  classifierMode: ClassifierMode; // default 'color'
}

interface ColorBucket {
  label: string;
  hMin: number; hMax: number;
  sMin: number; sMax: number;
  vMin: number; vMax: number;
  enabled: boolean;
}

interface ShapeBucket {
  label: string;                 // 'circle', 'rectangle', 'triangle', 'irregular'
  circularityMin: number;        // 4π × area / perimeter²
  circularityMax: number;
  rectangularityMin: number;     // area / boundingBoxArea
  rectangularityMax: number;
  minVertices: number;           // contour approximation vertex count range
  maxVertices: number;
  enabled: boolean;
}

interface DetectedObject {
  id: number;
  centroidX: number;
  centroidY: number;
  area: number;
  perimeter: number;
  boundingBox: { x: number; y: number; width: number; height: number };
  confidence: number;
  trackIndex: number | null;
  // Position:
  polarAngle: number | null;
  xPosition: number | null;
  yPosition: number | null;
  // Combined classifier label:
  classifierLabel: string;       // e.g., 'red', 'circle', 'red-circle'
  // Color (always computed, used if mode includes color):
  colorLabel: string;
  colorConfidence: number;
  avgHue: number;
  avgSaturation: number;
  avgValue: number;
  // Shape (always computed, used if mode includes shape):
  shapeLabel: string;
  shapeConfidence: number;
  circularity: number;
  rectangularity: number;
  aspectRatio: number;
  vertexCount: number;
  // Tracking:
  firstSeenAt: number;
  lastSeenAt: number;
  consecutiveDetections: number;
}
```

## Shape Classification

### Shape Metrics

Computed from the contour (array of boundary pixels) and its convex hull:

**Circularity** (0–1):
```
circularity = (4 * PI * area) / (perimeter * perimeter)
```
Perfect circle = 1.0. A square = ~0.785. A thin line → 0.

**Rectangularity** (0–1):
```
rectangularity = area / (boundingBox.width * boundingBox.height)
```
Perfect rectangle = 1.0. A circle inside its bounding box = ~0.785.

**Aspect Ratio**:
```
aspectRatio = boundingBox.width / boundingBox.height
```
Square = 1.0. Wide rectangle > 1. Tall rectangle < 1.

**Vertex Count**: Approximate the contour with the Douglas-Peucker algorithm (epsilon = 0.02 × perimeter). Count the vertices of the simplified polygon.

### Default Shape Buckets

| Shape | Circularity | Rectangularity | Vertices | Aspect Ratio |
|-------|------------|----------------|----------|-------------|
| Circle | 0.80 – 1.0 | — | 6+ | 0.7 – 1.4 |
| Rectangle | — | 0.75 – 1.0 | 4–5 | any |
| Triangle | — | — | 3–4 | any |
| Irregular | doesn't match any | | | |

A shape matches if it passes ALL non-empty criteria for that bucket. Order: Circle first (most specific), then Rectangle, then Triangle, then Irregular (catch-all).

### Shape Confidence

```
shapeConfidence = average of applicable metric fits
  circularityFit = 1 - min(|circularity - idealCircularity| / tolerance, 1)
  rectangularityFit = 1 - min(|rectangularity - idealRectangularity| / tolerance, 1)
  vertexFit = vertices in range ? 1 : 0
```

## Label Combination (Stage 11)

The final `classifierLabel` depends on mode:

```
switch classifierMode:
  'color':
    classifierLabel = colorLabel          // 'red', 'blue', etc.
  'shape':
    classifierLabel = shapeLabel          // 'circle', 'square', etc.
  'color+shape':
    if colorLabel !== 'unclassified' AND shapeLabel !== 'irregular':
      classifierLabel = `${colorLabel}-${shapeLabel}`  // 'red-circle'
    else if colorLabel !== 'unclassified':
      classifierLabel = colorLabel
    else if shapeLabel !== 'irregular':
      classifierLabel = shapeLabel
    else:
      classifierLabel = 'unclassified'
```

## Performance Budget (Updated)

| Stage | Target | Notes |
|-------|--------|-------|
| Full pipeline @ 320px wide | <80ms | Shape analysis adds minimal cost |
| Contour extraction | <5ms | Only for detected blobs, not full frame |
| Shape metrics (per object) | <1ms | Simple formulas from area, perimeter, bbox |
| Color sampling (per object) | <2ms | Unchanged |
| Classification (both axes) | <2ms | At most 7 color + 4 shape checks |

## Edge Cases

- **Non-compact objects** (keys, crumpled things): Low circularity, low rectangularity → Irregular. Still detected, still trigger their track.
- **Touching objects**: Connected components merges them. Contour shape is the combined blob → likely Irregular. Users should space objects apart.
- **Partial occlusion**: If one object partially hides another, the merged blob has an irregular shape. Both are treated as one object.
- **Rotated squares**: A square rotated 45° has rectangularity ~0.5 (diamond in its bounding box). The shape classifier uses rectangularity of the convex hull, which handles rotation better.
- **Very small objects**: Shape metrics become unreliable below ~100px². The minArea filter (80px²) is the lower bound; shape confidence will be lower for small objects.

## Test Scenarios

1. Synthetic red circle blob → colorLabel='red', shapeLabel='circle', classifierLabel='red' (or 'red-circle' in combined mode)
2. Synthetic green rectangle → colorLabel='green', shapeLabel='rectangle'
3. Dark irregular blob → colorLabel='dark', shapeLabel='irregular'
4. White circle in shape-only mode → classifierLabel='circle'
5. Red triangle in color+shape mode → classifierLabel='red-triangle'
6. Perfect circle (circularity 0.95) → shapeConfidence high
7. Blurry circle (circularity 0.78) → closer to irregular, lower confidence
8. Square (rectangularity 0.95) → shapeLabel='rectangle'
9. Touching circles → merged blob → shapeLabel='irregular'
10. Contour with 3 vertices after approximation → shapeLabel='triangle'

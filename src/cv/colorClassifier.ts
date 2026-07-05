export interface ColorBucket {
  label: string;
  hMin: number; hMax: number;
  sMin: number; sMax: number;
  vMin: number; vMax: number;
  enabled: boolean;
}

export interface ColorResult {
  label: string;
  confidence: number;
}

export function classifyColor(
  h: number,
  s: number,
  v: number,
  buckets: ColorBucket[],
): ColorResult {
  for (const bucket of buckets) {
    if (!bucket.enabled) continue;

    const hMatch = bucket.hMin <= h && h <= bucket.hMax;
    const sMatch = bucket.sMin <= s && s <= bucket.sMax;
    const vMatch = bucket.vMin <= v && v <= bucket.vMax;

    if (hMatch && sMatch && vMatch) {
      return {
        label: bucket.label,
        confidence: computeFit(h, s, v, bucket),
      };
    }
  }

  return { label: 'unclassified', confidence: 0 };
}

function computeFit(
  h: number,
  s: number,
  v: number,
  bucket: ColorBucket,
): number {
  const hCenter = (bucket.hMin + bucket.hMax) / 2;
  const hRange = Math.max((bucket.hMax - bucket.hMin) / 2, 1);
  const hFit = 1 - Math.min(Math.abs(h - hCenter) / hRange, 1);

  const sCenter = (bucket.sMin + bucket.sMax) / 2;
  const sRange = Math.max((bucket.sMax - bucket.sMin) / 2, 1);
  const sFit = 1 - Math.min(Math.abs(s - sCenter) / sRange, 1);

  const vCenter = (bucket.vMin + bucket.vMax) / 2;
  const vRange = Math.max((bucket.vMax - bucket.vMin) / 2, 1);
  const vFit = 1 - Math.min(Math.abs(v - vCenter) / vRange, 1);

  // Cap at 0.3 minimum for any match — being in bucket means you matched
  return Math.max((hFit + sFit + vFit) / 3, 0.3);
}

export const DEFAULT_COLOR_BUCKETS: ColorBucket[] = [
  { label: 'white', hMin: 0, hMax: 360, sMin: 0, sMax: 20, vMin: 70, vMax: 100, enabled: true },
  { label: 'red', hMin: 0, hMax: 15, sMin: 30, sMax: 100, vMin: 30, vMax: 100, enabled: true },
  { label: 'red', hMin: 345, hMax: 360, sMin: 30, sMax: 100, vMin: 30, vMax: 100, enabled: true },
  { label: 'green', hMin: 80, hMax: 160, sMin: 30, sMax: 100, vMin: 30, vMax: 100, enabled: true },
  { label: 'blue', hMin: 180, hMax: 260, sMin: 30, sMax: 100, vMin: 30, vMax: 100, enabled: true },
  { label: 'yellow', hMin: 40, hMax: 70, sMin: 30, sMax: 100, vMin: 50, vMax: 100, enabled: true },
  { label: 'dark', hMin: 0, hMax: 360, sMin: 0, sMax: 100, vMin: 0, vMax: 35, enabled: true },
];

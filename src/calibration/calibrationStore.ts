import type { CalibrationData } from '../types';

export class CalibrationStore {
  private key: string;

  constructor(key = 'crm2_calibration_v2') {
    this.key = key;
  }

  get(): CalibrationData | null {
    try {
      const raw = localStorage.getItem(this.key);
      if (!raw) return null;

      const data = JSON.parse(raw);
      if (!this.validate(data)) return null;

      return data as CalibrationData;
    } catch {
      return null;
    }
  }

  save(data: CalibrationData): void {
    if (!this.validate(data)) return;
    localStorage.setItem(this.key, JSON.stringify(data));
  }

  clear(): void {
    localStorage.removeItem(this.key);
  }

  hasCalibration(): boolean {
    return this.get() !== null;
  }

  private validate(data: unknown): data is CalibrationData {
    if (!data || typeof data !== 'object') return false;
    const d = data as Record<string, unknown>;

    if (d.version !== 2) return false;
    if (typeof d.centerX !== 'number' || d.centerX < 0 || d.centerX > 1) return false;
    if (typeof d.centerY !== 'number' || d.centerY < 0 || d.centerY > 1) return false;
    if (!Array.isArray(d.trackBoundaries) || d.trackBoundaries.length !== 8) return false;

    for (let i = 0; i < 8; i++) {
      const b = d.trackBoundaries[i];
      if (typeof b !== 'number' || b < 0 || b > 1) return false;
      if (i > 0 && b <= d.trackBoundaries[i - 1] + 0.01) return false;
    }

    return true;
  }
}

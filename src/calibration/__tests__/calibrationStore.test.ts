import { describe, it, expect, beforeEach } from 'vitest';
import { CalibrationStore } from '../calibrationStore';
import type { CalibrationData } from '../../types';

const STORAGE_KEY = 'crm2_calibration_v2';

const validCalibration: CalibrationData = {
  version: 2,
  sweepMode: 'circular',
  centerX: 0.5,
  centerY: 0.5,
  trackBoundaries: [0.15, 0.24, 0.33, 0.42, 0.51, 0.60, 0.69, 0.78],
  timestamp: 1234567890,
};

describe('CalibrationStore', () => {
  let store: CalibrationStore;

  beforeEach(() => {
    localStorage.clear();
    store = new CalibrationStore(STORAGE_KEY);
  });

  it('returns null when no calibration is stored', () => {
    expect(store.get()).toBeNull();
  });

  it('saves and retrieves calibration', () => {
    store.save(validCalibration);
    const retrieved = store.get();
    expect(retrieved).not.toBeNull();
    expect(retrieved!.centerX).toBe(0.5);
    expect(retrieved!.trackBoundaries.length).toBe(8);
  });

  it('hasCalibration returns true after save', () => {
    expect(store.hasCalibration()).toBe(false);
    store.save(validCalibration);
    expect(store.hasCalibration()).toBe(true);
  });

  it('clear removes calibration', () => {
    store.save(validCalibration);
    store.clear();
    expect(store.get()).toBeNull();
    expect(store.hasCalibration()).toBe(false);
  });

  it('returns null for corrupted JSON', () => {
    localStorage.setItem(STORAGE_KEY, 'not json{');
    expect(store.get()).toBeNull();
  });

  it('returns null for valid JSON with wrong shape', () => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ wrong: 'data' }));
    expect(store.get()).toBeNull();
  });

  it('returns null for non-monotonic track boundaries', () => {
    const invalid = { ...validCalibration, trackBoundaries: [0.5, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8] };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(invalid));
    expect(store.get()).toBeNull();
  });

  it('returns null for wrong number of boundaries', () => {
    const invalid = { ...validCalibration, trackBoundaries: [0.1, 0.2] };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(invalid));
    expect(store.get()).toBeNull();
  });

  it('returns null for values outside [0,1]', () => {
    const invalid = { ...validCalibration, centerX: 1.5 };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(invalid));
    expect(store.get()).toBeNull();
  });
});

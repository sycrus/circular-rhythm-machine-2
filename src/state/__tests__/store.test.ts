import { describe, it, expect, beforeEach } from 'vitest';
import { useAppStore } from '../store';
import type { CalibrationData, DetectedObject } from '../../types';

function createMockObject(overrides: Partial<DetectedObject> = {}): DetectedObject {
  return {
    id: 1,
    centroidX: 0.5,
    centroidY: 0.4,
    area: 200,
    perimeter: 60,
    boundingBox: { x: 0.48, y: 0.38, width: 0.04, height: 0.04 },
    confidence: 0.8,
    trackIndex: 2,
    polarAngle: 1.5,
    xPosition: null,
    yPosition: null,
    classifierLabel: 'red-circle',
    colorLabel: 'red',
    colorConfidence: 0.7,
    avgHue: 5,
    avgSaturation: 80,
    avgValue: 80,
    shapeLabel: 'circle',
    shapeConfidence: 0.6,
    circularity: 0.9,
    rectangularity: 0.75,
    aspectRatio: 1.0,
    vertexCount: 8,
    firstSeenAt: 0,
    lastSeenAt: 0,
    consecutiveDetections: 3,
    ...overrides,
  };
}

describe('AppStore', () => {
  beforeEach(() => {
    useAppStore.setState(useAppStore.getInitialState());
  });

  describe('timing actions', () => {
    it('setBpm updates bpm', () => {
      useAppStore.getState().setBpm(140);
      expect(useAppStore.getState().bpm).toBe(140);
    });

    it('togglePlay toggles isPlaying', () => {
      expect(useAppStore.getState().isPlaying).toBe(true);
      useAppStore.getState().togglePlay();
      expect(useAppStore.getState().isPlaying).toBe(false);
      useAppStore.getState().togglePlay();
      expect(useAppStore.getState().isPlaying).toBe(true);
    });

    it('setSweepMode updates mode and resets playhead', () => {
      useAppStore.getState().setPlayheadPosition(0.7);
      useAppStore.getState().setSweepMode('horizontal-lr');
      expect(useAppStore.getState().sweepMode).toBe('horizontal-lr');
      expect(useAppStore.getState().playheadPosition).toBe(0);
    });
  });

  describe('CV actions', () => {
    it('setDetectedObjects replaces array', () => {
      const obj = createMockObject();
      useAppStore.getState().setDetectedObjects([obj]);
      expect(useAppStore.getState().detectedObjects.length).toBe(1);
    });
  });

  describe('calibration actions', () => {
    it('setCalibration and clearCalibration work', () => {
      const cal: CalibrationData = {
        version: 2,
        sweepMode: 'circular',
        centerX: 0.5,
        centerY: 0.5,
        trackBoundaries: [0.15, 0.24, 0.33, 0.42, 0.51, 0.60, 0.69, 0.78],
        timestamp: Date.now(),
      };
      useAppStore.getState().setCalibration(cal);
      expect(useAppStore.getState().calibration).not.toBeNull();

      useAppStore.getState().clearCalibration();
      expect(useAppStore.getState().calibration).toBeNull();
    });
  });

  describe('track actions', () => {
    it('toggleTrackMuted toggles mute state', () => {
      useAppStore.getState().toggleTrackMuted(3);
      expect(useAppStore.getState().trackMuted[3]).toBe(true);
      useAppStore.getState().toggleTrackMuted(3);
      expect(useAppStore.getState().trackMuted[3]).toBe(false);
    });
  });

  describe('mapping actions', () => {
    it('setMapping creates mapping', () => {
      useAppStore.getState().setMapping(2, 'red-circle', { midiNote: 50, midiChannel: 0, velocity: 100, oscAddress: '/test' });
      const mappings = useAppStore.getState().midiMappings;
      const found = mappings.find(m => m.trackIndex === 2 && m.classifierLabel === 'red-circle');
      expect(found).toBeDefined();
      expect(found!.midiNote).toBe(50);
    });

    it('setMapping updates existing mapping', () => {
      useAppStore.getState().setMapping(2, 'red-circle', { midiNote: 50, midiChannel: 0, velocity: 100, oscAddress: '/test' });
      useAppStore.getState().setMapping(2, 'red-circle', { midiNote: 52 });
      const found = useAppStore.getState().midiMappings.find(
        m => m.trackIndex === 2 && m.classifierLabel === 'red-circle',
      );
      expect(found!.midiNote).toBe(52);
      expect(found!.midiChannel).toBe(0); // preserved
    });

    it('clearMapping removes mapping', () => {
      useAppStore.getState().setMapping(2, 'red-circle', { midiNote: 50, midiChannel: 0, velocity: 100, oscAddress: '/test' });
      useAppStore.getState().clearMapping(2, 'red-circle');
      const found = useAppStore.getState().midiMappings.find(
        m => m.trackIndex === 2 && m.classifierLabel === 'red-circle',
      );
      expect(found).toBeUndefined();
    });
  });

  describe('selectors', () => {
    it('objectsByTrack groups correctly', () => {
      const obj1 = createMockObject({ id: 1, trackIndex: 0 });
      const obj2 = createMockObject({ id: 2, trackIndex: 0 });
      const obj3 = createMockObject({ id: 3, trackIndex: 3 });
      useAppStore.getState().setDetectedObjects([obj1, obj2, obj3]);

      const grouped = useAppStore.getState().objectsByTrack();
      expect(grouped.get(0)?.length).toBe(2);
      expect(grouped.get(3)?.length).toBe(1);
      expect(grouped.get(7)?.length).toBeFalsy();
    });

    it('canPlay is false without calibration', () => {
      expect(useAppStore.getState().canPlay()).toBe(false);
    });

    it('canPlay is true with calibration and camera', () => {
      const cal: CalibrationData = {
        version: 2,
        sweepMode: 'circular',
        centerX: 0.5, centerY: 0.5,
        trackBoundaries: [0.15, 0.24, 0.33, 0.42, 0.51, 0.60, 0.69, 0.78],
        timestamp: 0,
      };
      useAppStore.getState().setCalibration(cal);
      useAppStore.getState().setCameraReady(true);
      expect(useAppStore.getState().canPlay()).toBe(true);
    });
  });
});

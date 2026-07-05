import { describe, it, expect } from 'vitest';
import { Scheduler } from '../scheduler';
import { WEDGE_WIDTH, LINEAR_TOLERANCE } from '../../coordinates/polar';
import type { DetectedObject } from '../../types';

function makeObj(
  id: number,
  overrides: Partial<DetectedObject> = {},
): DetectedObject {
  return {
    id,
    centroidX: 0.5,
    centroidY: 0.5,
    area: 100,
    perimeter: 40,
    boundingBox: { x: 0.48, y: 0.48, width: 0.04, height: 0.04 },
    confidence: 1,
    trackIndex: 2,
    polarAngle: 0.5,
    xPosition: 0.5,
    yPosition: null,
    classifierLabel: 'red',
    colorLabel: 'red',
    colorConfidence: 0.9,
    avgHue: 0,
    avgSaturation: 80,
    avgValue: 80,
    shapeLabel: 'circle',
    shapeConfidence: 0.85,
    circularity: 0.9,
    rectangularity: 0.7,
    aspectRatio: 1.0,
    vertexCount: 8,
    firstSeenAt: 0,
    lastSeenAt: 0,
    consecutiveDetections: 5,
    ...overrides,
  };
}

describe('Scheduler', () => {
  describe('evaluateTriggers', () => {
    it('emits trigger on rising edge (hand enters wedge)', () => {
      const scheduler = new Scheduler();
      const obj = makeObj(1, { polarAngle: 1.0 });

      // Set state so hand is NOT in wedge
      scheduler.triggerStates.set(1, {
        objectId: 1,
        wasInZone: false,
        lastTriggerBeat: -1,
      });

      const triggers = scheduler.evaluateTriggers(
        [obj],
        0.16, // position ~ 1.0 rad (0.16 * 2π ≈ 1.0)
        'circular',
        0,     // elapsed seconds
        120,   // bpm
        WEDGE_WIDTH,
      );

      expect(triggers.length).toBe(1);
      expect(triggers[0].objectId).toBe(1);
      expect(triggers[0].trackIndex).toBe(2);
      expect(triggers[0].classifierLabel).toBe('red');
    });

    it('does not emit on sustained overlap', () => {
      const scheduler = new Scheduler();
      const obj = makeObj(1, { polarAngle: 1.0 });

      scheduler.triggerStates.set(1, {
        objectId: 1,
        wasInZone: true,
        lastTriggerBeat: 0,
      });

      const triggers = scheduler.evaluateTriggers(
        [obj],
        0.16,
        'circular',
        0.25,
        120,
        WEDGE_WIDTH,
      );

      expect(triggers.length).toBe(0);
    });

    it('emits on re-entry after leaving wedge', () => {
      const scheduler = new Scheduler();
      const obj = makeObj(1, { polarAngle: 1.0 });

      // Mark as previously in zone (last triggered on beat -1 = never)
      scheduler.triggerStates.set(1, {
        objectId: 1,
        wasInZone: true,
        lastTriggerBeat: -1,
      });

      // First evaluation: hand outside zone (wasInZone becomes false)
      scheduler.evaluateTriggers(
        [obj],
        0.3, // far away from the object
        'circular',
        0,
        120,
        WEDGE_WIDTH,
      );

      // Now evaluate with hand back in zone
      const triggers = scheduler.evaluateTriggers(
        [obj],
        0.16,
        'circular',
        0.25,
        120,
        WEDGE_WIDTH,
      );

      expect(triggers.length).toBe(1);
    });

    it('does not double-trigger within same beat', () => {
      const scheduler = new Scheduler();
      const obj = makeObj(1, { polarAngle: 1.0 });

      scheduler.triggerStates.set(1, {
        objectId: 1,
        wasInZone: false,
        lastTriggerBeat: 0,
      });

      // Same beat (elapsed < secondsPerBeat)
      const triggers = scheduler.evaluateTriggers(
        [obj],
        0.16,
        'circular',
        0.1, // within first beat
        120,
        WEDGE_WIDTH,
      );

      expect(triggers.length).toBe(0); // already fired this beat
    });

    it('handles multiple objects independently', () => {
      const scheduler = new Scheduler();
      const obj1 = makeObj(1, { polarAngle: 1.0, trackIndex: 0 });
      const obj2 = makeObj(2, { polarAngle: 2.0, trackIndex: 3 });

      const triggers = scheduler.evaluateTriggers(
        [obj1, obj2],
        0.16, // near obj1, not obj2
        'circular',
        0.5,  // new beat
        120,
        WEDGE_WIDTH,
      );

      // Only obj1 should trigger
      expect(triggers.length).toBe(1);
      expect(triggers[0].objectId).toBe(1);
    });

    it('linear mode: triggers on playhead within tolerance', () => {
      const scheduler = new Scheduler();
      const obj = makeObj(1, { polarAngle: null, xPosition: 0.5 });

      const triggers = scheduler.evaluateTriggers(
        [obj],
        0.51, // playhead at 0.51, object at 0.5
        'horizontal-lr',
        0,
        120,
        LINEAR_TOLERANCE,
      );

      expect(triggers.length).toBe(1);
    });

    it('skips muted tracks', () => {
      const scheduler = new Scheduler();
      const mutedTracks = new Set([2]); // obj is on track 2
      const obj = makeObj(1, { polarAngle: 1.0, trackIndex: 2 });

      const triggers = scheduler.evaluateTriggers(
        [obj],
        0.16,
        'circular',
        0,
        120,
        WEDGE_WIDTH,
        mutedTracks,
      );

      expect(triggers.length).toBe(0);
    });
  });

  describe('cleanupStaleObjects', () => {
    it('removes trigger state for removed objects', () => {
      const scheduler = new Scheduler();
      scheduler.triggerStates.set(1, {
        objectId: 1,
        wasInZone: false,
        lastTriggerBeat: -1,
      });
      scheduler.triggerStates.set(2, {
        objectId: 2,
        wasInZone: false,
        lastTriggerBeat: -1,
      });

      const activeIds = new Set([1]); // object 2 removed
      scheduler.cleanupStaleObjects(activeIds);

      expect(scheduler.triggerStates.has(1)).toBe(true);
      expect(scheduler.triggerStates.has(2)).toBe(false);
    });
  });
});

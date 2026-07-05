import type { DetectedObject, SweepMode } from '../types';
import { isPlayheadOverObject } from '../coordinates/polar';
import { bpmToSecondsPerBeat } from './clock';

export interface ObjectTriggerState {
  objectId: number;
  wasInZone: boolean;
  lastTriggerBeat: number;
}

export interface TriggerEvent {
  objectId: number;
  trackIndex: number;
  classifierLabel: string;
}

export class Scheduler {
  triggerStates = new Map<number, ObjectTriggerState>();

  evaluateTriggers(
    objects: DetectedObject[],
    playheadPosition: number,
    mode: SweepMode,
    elapsedSeconds: number,
    bpm: number,
    tolerance: number,
    mutedTracks?: Set<number>,
  ): TriggerEvent[] {
    const triggers: TriggerEvent[] = [];
    const secondsPerBeat = bpmToSecondsPerBeat(bpm);
    const currentBeat = Math.floor(elapsedSeconds / secondsPerBeat);

    for (const obj of objects) {
      if (obj.trackIndex === null) continue;
      if (mutedTracks?.has(obj.trackIndex)) continue;

      let state = this.triggerStates.get(obj.id);
      if (!state) {
        state = {
          objectId: obj.id,
          wasInZone: false,
          lastTriggerBeat: -1,
        };
        this.triggerStates.set(obj.id, state);
      }

      const inZone = isPlayheadOverObject(
        playheadPosition,
        obj,
        mode,
        tolerance,
      );

      if (inZone && !state.wasInZone && state.lastTriggerBeat !== currentBeat) {
        triggers.push({
          objectId: obj.id,
          trackIndex: obj.trackIndex,
          classifierLabel: obj.classifierLabel,
        });
        state.lastTriggerBeat = currentBeat;
      }

      state.wasInZone = inZone;
    }

    return triggers;
  }

  cleanupStaleObjects(activeObjectIds: Set<number>): void {
    for (const id of this.triggerStates.keys()) {
      if (!activeObjectIds.has(id)) {
        this.triggerStates.delete(id);
      }
    }
  }
}

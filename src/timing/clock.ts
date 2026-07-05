import type { SweepMode, TimingState } from '../types';
import { computePlayheadPosition } from '../coordinates/polar';

export function bpmToSecondsPerBeat(bpm: number): number {
  return 60 / bpm;
}

export function createTimingState(
  bpm: number,
  sweepMode: SweepMode,
): TimingState {
  return {
    bpm,
    isPlaying: false,
    sweepMode,
    playheadPosition: 0,
    startTime: 0,
    pausedElapsed: 0,
  };
}

export function updateTimingState(
  state: TimingState,
  audioClockTime: number,
): TimingState {
  if (!state.isPlaying) {
    return state;
  }

  const elapsed = audioClockTime - state.startTime + state.pausedElapsed;
  const playheadPosition = computePlayheadPosition(
    elapsed,
    state.bpm,
    state.sweepMode,
  );

  return {
    ...state,
    playheadPosition,
  };
}

export function computeLookaheadPosition(
  currentPosition: number,
  bpm: number,
  lookaheadSeconds: number,
): number {
  const advance = lookaheadSeconds / bpmToSecondsPerBeat(bpm);
  return (currentPosition + advance) % 1;
}

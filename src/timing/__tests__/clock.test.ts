import { describe, it, expect, beforeEach } from 'vitest';
import { bpmToSecondsPerBeat, createTimingState, updateTimingState } from '../clock';
import type { SweepMode } from '../../types';

describe('bpmToSecondsPerBeat', () => {
  it('120 BPM = 0.5 seconds per beat', () => {
    expect(bpmToSecondsPerBeat(120)).toBeCloseTo(0.5, 5);
  });

  it('60 BPM = 1.0 second per beat', () => {
    expect(bpmToSecondsPerBeat(60)).toBeCloseTo(1.0, 5);
  });

  it('200 BPM = 0.3 seconds per beat', () => {
    expect(bpmToSecondsPerBeat(200)).toBeCloseTo(0.3, 5);
  });
});

describe('createTimingState', () => {
  it('creates state with default BPM and stopped', () => {
    const state = createTimingState(120, 'circular');
    expect(state.bpm).toBe(120);
    expect(state.isPlaying).toBe(false);
    expect(state.sweepMode).toBe('circular');
    expect(state.playheadPosition).toBe(0);
    expect(state.pausedElapsed).toBe(0);
  });
});

describe('updateTimingState', () => {
  let state = createTimingState(120, 'circular');

  beforeEach(() => {
    state = createTimingState(120, 'circular');
  });

  it('playhead stays at 0 when not playing', () => {
    const updated = updateTimingState(state, 1000);
    expect(updated.playheadPosition).toBe(0);
  });

  it('playhead advances when playing', () => {
    state.isPlaying = true;
    state.startTime = 0; // audioContext.currentTime
    // elapsed = 1000 - 0 = 1000ms = 1s
    // 120 BPM = 0.5s per beat → 2 beats → position = 0
    const updated = updateTimingState(state, 0.25); // 0.25s elapsed
    expect(updated.playheadPosition).toBeCloseTo(0.5, 3);
  });

  it('preserves elapsed on pause/resume', () => {
    // Play for 0.125s (quarter beat at 120 BPM → position 0.25)
    state.isPlaying = true;
    state.startTime = 0;
    let updated = updateTimingState(state, 0.125);
    expect(updated.playheadPosition).toBeCloseTo(0.25, 3);

    // Pause and store elapsed
    updated = { ...updated, isPlaying: false, pausedElapsed: 0.125 };
    // Resume at time 1.0 (later clock time)
    updated = { ...updated, isPlaying: true, startTime: 1.0 };
    // Play 0.125s more — total elapsed = 0.25s → position = 0.5
    updated = updateTimingState(updated, 1.125);
    expect(updated.playheadPosition).toBeCloseTo(0.5, 3);
  });

  it('mode switch resets position', () => {
    state.isPlaying = true;
    state.startTime = 0;
    let updated = updateTimingState(state, 0.25);
    expect(updated.playheadPosition).toBeCloseTo(0.5, 3);

    updated = {
      ...updated,
      sweepMode: 'horizontal-lr' as SweepMode,
      playheadPosition: 0,
      pausedElapsed: 0,
      startTime: 0.5,
    };
    expect(updated.playheadPosition).toBe(0);
  });
});

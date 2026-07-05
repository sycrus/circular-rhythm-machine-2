# Timing Engine

## Overview

The timing engine drives the playhead across the sweep surface and evaluates trigger conditions. It uses the Web Audio API clock as a timing reference (not rAF timestamps) for jitter-free scheduling. The scheduler runs at 60fps via rAF for display updates, but all MIDI/OSC message timing is computed from `audioContext.currentTime`.

## Types

```ts
type SweepMode = 'circular' | 'horizontal-lr' | 'horizontal-rl' | 'vertical-tb' | 'vertical-bt';

interface TimingState {
  bpm: number;
  isPlaying: boolean;
  sweepMode: SweepMode;
  playheadPosition: number;    // 0–1, normalized position along sweep path
  startTime: number;           // audioContext.currentTime when playback started
  pausedElapsed: number;       // seconds elapsed at pause time (resume offset)
}
```

## Clock Functions

### `bpmToSecondsPerBeat(bpm: number): number`

```
return 60 / bpm
```

### `computePlayheadPosition(elapsedSeconds: number, bpm: number, mode: SweepMode): number`

Compute normalized playhead position (0–1) from elapsed time. All modes map time to a linear 0→1 ramp within each beat.

```
secondsPerBeat = 60 / bpm
phase = (elapsedSeconds / secondsPerBeat) % 1
// phase is 0→1 within each beat

switch mode:
  'circular':           return phase
  'horizontal-lr':      return phase
  'horizontal-rl':      return 1 - phase
  'vertical-tb':        return phase
  'vertical-bt':        return 1 - phase
```

The circular mode uses `phase * TWO_PI` to get the hand angle, but the playhead position is still stored as 0–1 for consistency.

### `computePlayheadAngle(playheadPosition: number): number`

Only meaningful in circular mode. Converts the 0–1 position to radians.

```
return playheadPosition * TWO_PI
```

### `computeLookaheadPosition(currentPos: number, bpm: number, lookaheadSeconds: number): number`

Where will the playhead be in `lookaheadSeconds` seconds?

```
advance = lookaheadSeconds / (60 / bpm)
return (currentPos + advance) % 1
```

## Scheduler

### Trigger State Per Object

Each detected object maintains:

```ts
interface ObjectTriggerState {
  objectId: number;
  wasInZone: boolean;            // previous frame's overlap state
  lastTriggerBeat: number;       // which beat this object last fired on (prevents double-triggers within same beat)
}
```

### Trigger Evaluation (runs every rAF frame, ~60fps)

For each detected object on each frame:

```
playheadPos = state.playheadPosition
currentBeat = floor(elapsed / secondsPerBeat)

if track is muted: skip

overlap = isPlayheadOverObject(playheadPos, object, sweepMode, tolerance)

if overlap AND NOT triggerState.wasInZone AND triggerState.lastTriggerBeat != currentBeat:
    EMIT trigger for (object.trackIndex, object.colorLabel)
    triggerState.lastTriggerBeat = currentBeat

triggerState.wasInZone = overlap
```

The `lastTriggerBeat` guard handles the edge case where the playhead snaps back (linear modes) and re-enters an object's zone within the same beat.

### Lookahead Scheduling

When a trigger is emitted during the rAF callback:

```
now = audioContext.currentTime
advanceSeconds = compute advance needed for playhead to reach object position
scheduleTime = now + advanceSeconds + SCHEDULE_AHEAD (100ms)

midiOutput.scheduleNoteOn(track, color, scheduleTime)
// or
oscOutput.scheduleMessage(address, args, scheduleTime)
```

The actual MIDI/OSC output is scheduled to fire at `scheduleTime` using a lightweight internal timer. A separate scheduling loop (also driven by rAF) fires messages whose scheduled times have arrived.

## Edge Cases

- **BPM change during playback**: Playhead recalculates from elapsed time every frame. BPM changes take effect on the next frame.
- **Play/pause**: On pause, capture `pausedElapsed`. On resume, set `startTime` such that elapsed continues from the paused point.
- **Sweep mode change**: Reset `pausedElapsed` to 0 (effectively restart the beat). Objects immediately remap to new coordinate interpretation.
- **Very low BPM (20)**: 3 seconds per beat. Playhead moves slowly but detection is still frame-accurate.
- **Very high BPM (300)**: 200ms per beat. At 60fps that's ~12 frames per beat — plenty for clean trigger edges.
- **Linear snap-back**: When the playhead jumps from 1→0 (beat boundary), objects near the boundary won't double-trigger because `lastTriggerBeat` has incremented.

## Test Scenarios

1. `bpmToSecondsPerBeat(120)` → 0.5
2. `computePlayheadPosition` at 0s, 120 BPM, circular → 0
3. `computePlayheadPosition` at 0.25s, 120 BPM → 0.5
4. `computePlayheadPosition` at 0.5s, 120 BPM → 0 (beat boundary)
5. `computePlayheadPosition` horizontal-rl at 0s → 1 (starts at right)
6. `computePlayheadPosition` horizontal-rl at 0.25s, 120 BPM → 0.5
7. Rising edge: playhead enters object zone → trigger fires
8. Sustained overlap: playhead stays in zone → no additional trigger
9. Beat boundary reset: playhead leaves and re-enters on next beat → trigger fires again
10. Linear snap-back: playhead jumps from 0.99 to 0.0, object at 0.01 → no false trigger
11. Mode switch mid-playback → playhead position resets, objects remap
12. Pause/resume: elapsed time preserved correctly

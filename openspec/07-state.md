# State Management

## Overview

Single Zustand store. Different slices update at different frequencies. Components subscribe via selectors to minimize re-renders. The store is the single source of truth connecting CV output, timing, user configuration, MIDI/OSC mappings, and the renderer.

## Store Shape

```ts
interface AppState {
  // Timing
  bpm: number;                    // 20–300, default 120
  isPlaying: boolean;
  sweepMode: SweepMode;
  playheadPosition: number;       // 0–1, updated at 60fps

  // CV Output
  detectedObjects: DetectedObject[];
  cvProcessing: boolean;
  cvFps: number;

  // Calibration
  calibration: CalibrationData | null;

  // Camera
  cameraReady: boolean;
  cameraError: string | null;
  cameraDeviceId: string | null;

  // Classifier config
  classifierMode: ClassifierMode; // 'color' | 'shape' | 'color+shape'
  colorBuckets: ColorBucket[];    // 6 color buckets
  shapeBuckets: ShapeBucket[];    // 4 shape buckets

  // MIDI config
  midiEnabled: boolean;
  midiOutputDeviceId: string | null;
  midiMappings: Mapping[];        // (track, classifierLabel) → note/channel/velocity
  midiGateTime: number;           // ms, default 100

  // OSC config
  oscEnabled: boolean;
  oscConfig: OscConfig;
  oscMappings: Mapping[];         // same shape, for OSC addresses

  // Track config
  trackMuted: boolean[];          // length 8
  trackActiveLabels: string[][];  // length 8, which classifier labels are active per track

  // Palette
  paletteVisible: boolean;
  palettePosition: 'right' | 'bottom';

  // Master
  masterVolume: number;           // 0–1, scales MIDI velocity

  // UI
  debugMode: boolean;
  activeView: 'main' | 'calibration';
  configPanelOpen: boolean;
  controlsVisible: boolean;       // auto-hide state
}

interface Mapping {
  trackIndex: number;       // 0–7
  classifierLabel: string;  // e.g., 'red', 'circle', 'red-circle'
  midiNote: number;         // 0–127
  midiChannel: number;      // 0–15
  velocity: number;         // 0–127
  oscAddress: string;       // e.g., '/crm/t0/red'
}
```

## Actions

```ts
interface AppActions {
  // Timing
  setBpm(bpm: number): void;
  togglePlay(): void;
  setSweepMode(mode: SweepMode): void;
  setPlayheadPosition(pos: number): void;

  // CV
  setDetectedObjects(objects: DetectedObject[]): void;
  setCvProcessing(processing: boolean): void;
  updateCvFps(fps: number): void;

  // Calibration
  setCalibration(data: CalibrationData): void;
  clearCalibration(): void;

  // Camera
  setCameraReady(ready: boolean): void;
  setCameraError(error: string | null): void;
  setCameraDeviceId(id: string): void;

  // Classifier
  setClassifierMode(mode: ClassifierMode): void;
  setColorBuckets(buckets: ColorBucket[]): void;
  updateColorBucket(label: string, updates: Partial<ColorBucket>): void;
  setShapeBuckets(buckets: ShapeBucket[]): void;
  updateShapeBucket(label: string, updates: Partial<ShapeBucket>): void;

  // MIDI
  setMidiEnabled(enabled: boolean): void;
  setMidiOutputDeviceId(id: string | null): void;
  setMapping(trackIndex: number, classifierLabel: string, updates: Partial<Mapping>): void;
  clearMapping(trackIndex: number, classifierLabel: string): void;
  setMidiGateTime(ms: number): void;

  // OSC
  setOscEnabled(enabled: boolean): void;
  updateOscConfig(updates: Partial<OscConfig>): void;

  // Tracks
  toggleTrackMuted(trackIndex: number): void;
  toggleTrackLabel(trackIndex: number, classifierLabel: string): void;

  // Palette
  setPaletteVisible(visible: boolean): void;
  setPalettePosition(pos: 'right' | 'bottom'): void;

  // Master
  setMasterVolume(volume: number): void;

  // UI
  setDebugMode(enabled: boolean): void;
  setActiveView(view: 'main' | 'calibration'): void;
  setConfigPanelOpen(open: boolean): void;
  setControlsVisible(visible: boolean): void;
}
```

## Derived Selectors

```ts
// Objects grouped by track
const objectsByTrack = (state: AppState): Map<number, DetectedObject[]> => { ... };

// Get mapping for a specific (track, label)
const getMapping = (trackIndex: number, classifierLabel: string) =>
  (state: AppState) => state.midiMappings.find(
    m => m.trackIndex === trackIndex && m.classifierLabel === classifierLabel
  );

// All active labels (depends on classifierMode and bucket config)
const activeLabels = (state: AppState): string[] => {
  // Computed from colorBuckets + shapeBuckets + classifierMode
  // Returns ['red', 'green', 'blue', ...] or ['circle', 'rectangle', ...]
  // or ['red-circle', 'red-rectangle', 'blue-circle', ...]
};

// Palette grid data: (track × label) → mapping or null
const paletteGrid = (state: AppState): (Mapping | null)[][] => {
  const labels = activeLabels(state);
  return Array.from({length: 8}, (_, trackIndex) =>
    labels.map(label => getMapping(trackIndex, label)(state) ?? null)
  );
};

// Is the app ready to play?
const canPlay = (state: AppState): boolean =>
  state.cameraReady && state.calibration !== null && !state.cameraError;

// Track summaries for config panel
const trackSummaries = (state: AppState): TrackSummary[] =>
  Array.from({length: 8}, (_, i) => ({
    index: i,
    muted: state.trackMuted[i],
    objectCount: state.detectedObjects.filter(o => o.trackIndex === i).length,
    activeLabels: state.trackActiveLabels[i],
    mappings: state.midiMappings.filter(m => m.trackIndex === i),
  }));
```

## Subscription Guidance

High-frequency slices use separate selectors:

```ts
// BAD — re-renders at 60fps
const store = useStore();

// GOOD
const bpm = useStore(s => s.bpm);
const playheadPosition = useStore(s => s.playheadPosition);
const detectedObjects = useStore(s => s.detectedObjects);
const paletteGrid = useStore(s => paletteGrid(s));
```

The `paletteGrid` selector should be memoized (with `useMemo` or Zustand's `shallow` comparison) to avoid re-rendering the palette panel at 60fps when only playheadPosition changes.

## Persistence

| Slice | Persisted? | Key |
|-------|-----------|-----|
| Calibration | Yes | `crm2_calibration_v2` |
| MIDI mappings | Future | — |
| Classifier config | Future | — |
| All other state | No | — |

## Test Scenarios

1. `setBpm(140)` updates bpm
2. `setClassifierMode('shape')` changes mode, `activeLabels` recomputes
3. `setMapping(2, 'red', { midiNote: 42 })` creates mapping
4. `clearMapping(2, 'red')` removes mapping, cell becomes empty
5. `paletteGrid` returns null for unconfigured cells
6. `toggleTrackLabel(3, 'circle')` enables/disables circle on track 3
7. `updateShapeBucket('rectangle', { enabled: false })` removes rectangle from activeLabels
8. `canPlay` false without calibration or with camera error
9. Playhead position update doesn't trigger palette re-render
10. `activeLabels` in color mode returns only color labels
11. `activeLabels` in shape mode returns only shape labels
12. `activeLabels` in color+shape mode returns combined labels for enabled combos only

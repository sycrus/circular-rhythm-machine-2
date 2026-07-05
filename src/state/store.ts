import { create } from 'zustand';
import type {
  AppState,
  CalibrationData,
  DetectedObject,
  SweepMode,
  ClassifierMode,
  Mapping,
  ColorBucket,
  ShapeBucket,
  OscConfig,
} from '../types';
import { DEFAULT_COLOR_BUCKETS } from '../cv/colorClassifier';
import { DEFAULT_SHAPE_BUCKETS } from '../cv/shapeClassifier';

const DEFAULT_OSC_CONFIG: OscConfig = {
  enabled: false,
  relayHost: 'localhost',
  relayPort: 9999,
  oscHost: 'localhost',
  oscPort: 9998,
};

function createInitialState(): AppState {
  return {
    bpm: 120,
    isPlaying: false,
    sweepMode: 'circular',
    playheadPosition: 0,
    detectedObjects: [],
    cvProcessing: false,
    cvFps: 0,
    calibration: null,
    cameraReady: false,
    cameraError: null,
    cameraDeviceId: null,
    classifierMode: 'color',
    colorBuckets: [...DEFAULT_COLOR_BUCKETS],
    shapeBuckets: [...DEFAULT_SHAPE_BUCKETS],
    midiEnabled: true,
    midiOutputDeviceId: null,
    midiMappings: [],
    midiGateTime: 100,
    oscEnabled: false,
    oscConfig: { ...DEFAULT_OSC_CONFIG },
    oscMappings: [],
    trackMuted: Array(8).fill(false),
    trackActiveLabels: Array.from({ length: 8 }, () => []),
    paletteVisible: true,
    palettePosition: 'right',
    masterVolume: 1.0,
    debugMode: false,
    activeView: 'main',
    configPanelOpen: false,
    controlsVisible: true,
  };
}

interface AppActions {
  setBpm: (bpm: number) => void;
  togglePlay: () => void;
  setSweepMode: (mode: SweepMode) => void;
  setPlayheadPosition: (pos: number) => void;
  setDetectedObjects: (objects: DetectedObject[]) => void;
  setCvProcessing: (processing: boolean) => void;
  updateCvFps: (fps: number) => void;
  setCalibration: (data: CalibrationData) => void;
  clearCalibration: () => void;
  setCameraReady: (ready: boolean) => void;
  setCameraError: (error: string | null) => void;
  setCameraDeviceId: (id: string) => void;
  setClassifierMode: (mode: ClassifierMode) => void;
  setColorBuckets: (buckets: ColorBucket[]) => void;
  updateColorBucket: (label: string, updates: Partial<ColorBucket>) => void;
  setShapeBuckets: (buckets: ShapeBucket[]) => void;
  updateShapeBucket: (label: string, updates: Partial<ShapeBucket>) => void;
  setMidiEnabled: (enabled: boolean) => void;
  setMidiOutputDeviceId: (id: string | null) => void;
  setMapping: (trackIndex: number, classifierLabel: string, updates: Partial<Mapping>) => void;
  clearMapping: (trackIndex: number, classifierLabel: string) => void;
  setMidiGateTime: (ms: number) => void;
  setOscEnabled: (enabled: boolean) => void;
  updateOscConfig: (updates: Partial<OscConfig>) => void;
  toggleTrackMuted: (trackIndex: number) => void;
  toggleTrackLabel: (trackIndex: number, classifierLabel: string) => void;
  setPaletteVisible: (visible: boolean) => void;
  setPalettePosition: (pos: 'right' | 'bottom') => void;
  setMasterVolume: (volume: number) => void;
  setDebugMode: (enabled: boolean) => void;
  setActiveView: (view: 'main' | 'calibration') => void;
  setConfigPanelOpen: (open: boolean) => void;
  setControlsVisible: (visible: boolean) => void;
  // Selectors
  objectsByTrack: () => Map<number, DetectedObject[]>;
  canPlay: () => boolean;
}

export type AppStore = AppState & AppActions;

export const useAppStore = create<AppStore>((set, get) => ({
  ...createInitialState(),

  setBpm: (bpm) => set({ bpm: Math.max(20, Math.min(300, bpm)) }),
  togglePlay: () => set((s) => ({ isPlaying: !s.isPlaying })),
  setSweepMode: (mode) => set({ sweepMode: mode, playheadPosition: 0 }),
  setPlayheadPosition: (pos) => set({ playheadPosition: pos }),
  setDetectedObjects: (objects) => set({ detectedObjects: objects }),
  setCvProcessing: (processing) => set({ cvProcessing: processing }),
  updateCvFps: (fps) => set({ cvFps: fps }),

  setCalibration: (data) => set({ calibration: data }),
  clearCalibration: () => set({ calibration: null }),
  setCameraReady: (ready) => set({ cameraReady: ready }),
  setCameraError: (error) => set({ cameraError: error }),
  setCameraDeviceId: (id) => set({ cameraDeviceId: id }),

  setClassifierMode: (mode) => set({ classifierMode: mode }),
  setColorBuckets: (buckets) => set({ colorBuckets: buckets }),
  updateColorBucket: (label, updates) =>
    set((s) => ({
      colorBuckets: s.colorBuckets.map((b) =>
        b.label === label ? { ...b, ...updates } : b,
      ),
    })),
  setShapeBuckets: (buckets) => set({ shapeBuckets: buckets }),
  updateShapeBucket: (label, updates) =>
    set((s) => ({
      shapeBuckets: s.shapeBuckets.map((b) =>
        b.label === label ? { ...b, ...updates } : b,
      ),
    })),

  setMidiEnabled: (enabled) => set({ midiEnabled: enabled }),
  setMidiOutputDeviceId: (id) => set({ midiOutputDeviceId: id }),

  setMapping: (trackIndex, classifierLabel, updates) =>
    set((s) => {
      const existing = s.midiMappings.findIndex(
        (m) => m.trackIndex === trackIndex && m.classifierLabel === classifierLabel,
      );
      const newMappings = [...s.midiMappings];

      if (existing >= 0) {
        newMappings[existing] = { ...newMappings[existing], ...updates };
      } else {
        newMappings.push({
          trackIndex,
          classifierLabel,
          midiNote: 36 + trackIndex * 4,
          midiChannel: 0,
          velocity: 100,
          oscAddress: `/crm/t${trackIndex}/${classifierLabel}`,
          ...updates,
        });
      }
      return { midiMappings: newMappings };
    }),

  clearMapping: (trackIndex, classifierLabel) =>
    set((s) => ({
      midiMappings: s.midiMappings.filter(
        (m) => !(m.trackIndex === trackIndex && m.classifierLabel === classifierLabel),
      ),
    })),

  setMidiGateTime: (ms) => set({ midiGateTime: ms }),

  setOscEnabled: (enabled) =>
    set((s) => ({ oscEnabled: enabled, oscConfig: { ...s.oscConfig, enabled } })),
  updateOscConfig: (updates) =>
    set((s) => ({ oscConfig: { ...s.oscConfig, ...updates } })),

  toggleTrackMuted: (i) =>
    set((s) => {
      const next = [...s.trackMuted];
      next[i] = !next[i];
      return { trackMuted: next };
    }),

  toggleTrackLabel: (trackIndex, classifierLabel) =>
    set((s) => {
      const next = [...s.trackActiveLabels];
      const labels = [...(next[trackIndex] ?? [])];
      const idx = labels.indexOf(classifierLabel);
      if (idx >= 0) labels.splice(idx, 1);
      else labels.push(classifierLabel);
      next[trackIndex] = labels;
      return { trackActiveLabels: next };
    }),

  setPaletteVisible: (visible) => set({ paletteVisible: visible }),
  setPalettePosition: (pos) => set({ palettePosition: pos }),
  setMasterVolume: (volume) => set({ masterVolume: Math.max(0, Math.min(1, volume)) }),
  setDebugMode: (enabled) => set({ debugMode: enabled }),
  setActiveView: (view) => set({ activeView: view }),
  setConfigPanelOpen: (open) => set({ configPanelOpen: open }),
  setControlsVisible: (visible) => set({ controlsVisible: visible }),

  objectsByTrack: () => {
    const groups = new Map<number, DetectedObject[]>();
    for (const obj of get().detectedObjects) {
      if (obj.trackIndex !== null) {
        const arr = groups.get(obj.trackIndex) ?? [];
        arr.push(obj);
        groups.set(obj.trackIndex, arr);
      }
    }
    return groups;
  },

  canPlay: () => {
    const s = get();
    return s.cameraReady && s.calibration !== null && !s.cameraError;
  },
}));

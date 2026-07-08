// ─── Coordinate types ───

export interface Point {
  x: number; // 0–1, normalized
  y: number; // 0–1, normalized
}

export interface PolarCoordinate {
  radius: number;
  angle: number; // radians, 0 = 3 o'clock, clockwise positive
}

export type SweepMode =
  | 'circular'
  | 'horizontal-lr'
  | 'horizontal-rl'
  | 'vertical-tb'
  | 'vertical-bt';

export type ClassifierMode = 'color' | 'shape' | 'color+shape';

// ─── Calibration ───

export interface CalibrationData {
  version: 2;
  sweepMode: SweepMode;
  centerX: number;
  centerY: number;
  trackBoundaries: number[]; // length 8, monotonically increasing
  timestamp: number;
}

// ─── CV types ───

export interface CVConfig {
  minArea: number;
  maxArea: number;
  bgThreshold: number;
  learningRate: number;
  warmupFrames: number;
  detectionConfidence: number;
  absenceThreshold: number;
  colorSampleRadius: number;
  classifierMode: ClassifierMode;
}

export interface ColorBucket {
  label: string;
  hMin: number; hMax: number;
  sMin: number; sMax: number;
  vMin: number; vMax: number;
  enabled: boolean;
}

export interface ShapeBucket {
  label: string;
  circularityMin: number; circularityMax: number;
  rectangularityMin: number; rectangularityMax: number;
  minVertices: number; maxVertices: number;
  enabled: boolean;
}

export interface BoundingBox {
  x: number; y: number; width: number; height: number;
}

export interface DetectedObject {
  id: number;
  centroidX: number;
  centroidY: number;
  area: number;
  perimeter: number;
  boundingBox: BoundingBox;
  confidence: number;
  trackIndex: number | null;
  // Position
  polarAngle: number | null;
  xPosition: number | null;
  yPosition: number | null;
  // Classifier
  classifierLabel: string;
  colorLabel: string;
  colorConfidence: number;
  avgHue: number;
  avgSaturation: number;
  avgValue: number;
  shapeLabel: string;
  shapeConfidence: number;
  circularity: number;
  rectangularity: number;
  aspectRatio: number;
  vertexCount: number;
  // Tracking
  firstSeenAt: number;
  lastSeenAt: number;
  consecutiveDetections: number;
}

// ─── Timing ───

export interface TimingState {
  bpm: number;
  isPlaying: boolean;
  sweepMode: SweepMode;
  playheadPosition: number;
  startTime: number;
  pausedElapsed: number;
}

// ─── Output ───

export interface Mapping {
  trackIndex: number;
  classifierLabel: string;
  midiNote: number;
  midiChannel: number;
  velocity: number;
  oscAddress: string;
}

export interface OscConfig {
  enabled: boolean;
  relayHost: string;
  relayPort: number;
  oscHost: string;
  oscPort: number;
}

// ─── State ───

export interface AppState {
  bpm: number;
  isPlaying: boolean;
  sweepMode: SweepMode;
  playheadPosition: number;
  detectedObjects: DetectedObject[];
  cvProcessing: boolean;
  cvFps: number;
  calibration: CalibrationData | null;
  cameraReady: boolean;
  cameraError: string | null;
  cameraDeviceId: string | null;
  noCameraMode: boolean;
  classifierMode: ClassifierMode;
  colorBuckets: ColorBucket[];
  shapeBuckets: ShapeBucket[];
  midiEnabled: boolean;
  midiOutputDeviceId: string | null;
  midiMappings: Mapping[];
  midiGateTime: number;
  oscEnabled: boolean;
  oscConfig: OscConfig;
  oscMappings: Mapping[];
  trackMuted: boolean[];
  trackActiveLabels: string[][];
  paletteVisible: boolean;
  palettePosition: 'right' | 'bottom';
  masterVolume: number;
  debugMode: boolean;
  activeView: 'main' | 'calibration';
  configPanelOpen: boolean;
  controlsVisible: boolean;
  subdivisions: number;   // ticks per beat (4 = 16th notes in each beat)
  beatsPerBar: number;    // quarter-note beats per bar (typically 4)
  barsPerLoop: number;    // bars per loop cycle (typically 4)
  currentBar: number;     // 0-based bar index within the loop
  currentBeat: number;    // 0-based beat index within current bar
}

// ─── Render config ───

export interface RenderConfig {
  width: number;
  height: number;
  trackColors: string[];
  playheadColor: string;
  playheadWidth: number;
  triggerFlashDuration: number;
  palettePosition: 'right' | 'bottom' | 'hidden';
  paletteCellSize: number;
  fontFamily: string;
}

import React, { useRef, useEffect, useCallback } from 'react';
import { useAppStore } from '../state/store';
import {
  drawCameraLayer,
  drawTrackLayer,
  drawPlayheadLayer,
  drawObjectsLayer,
  drawFlashLayer,
  drawDebugLayer,
  addTriggerFlash,
} from '../canvas/layers';
import type { RenderConfig, DetectedObject } from '../types';
import { getPositionForMode } from '../coordinates/polar';
import { Scheduler } from '../timing/scheduler';
import { OscOutput } from '../output/oscOutput';
import { MidiOutput } from '../output/midiOutput';

const DEFAULT_TRACK_COLORS = [
  '#FF6B6B', '#FFD93D', '#6BCB77', '#4D96FF',
  '#FF922B', '#845EF7', '#20C997', '#F06595',
];

const SYNTHETIC_COLORS = ['red', 'green', 'blue', 'yellow', 'white', 'dark'];

const renderConfig: RenderConfig = {
  width: window.innerWidth,
  height: window.innerHeight,
  trackColors: DEFAULT_TRACK_COLORS,
  playheadColor: '#FFFFFF',
  playheadWidth: 2,
  triggerFlashDuration: 150,
  palettePosition: 'hidden',
  paletteCellSize: 48,
  fontFamily: 'Inter, Helvetica, Arial, sans-serif',
};

export function App(): React.ReactElement {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const animFrameRef = useRef<number>(0);
  const prevPlayheadRef = useRef<number>(0);
  const schedulerRef = useRef<Scheduler>(new Scheduler());
  const oscRef = useRef<OscOutput | null>(null);
  const midiRef = useRef<MidiOutput | null>(null);
  const synthIdCounter = useRef<number>(0);
  const activeNotesRef = useRef<Map<string, number>>(new Map()); // key → trackIndex

  const noCameraMode = useAppStore((s) => s.noCameraMode);
  const setPlayheadPosition = useAppStore((s) => s.setPlayheadPosition);
  const setCurrentBeat = useAppStore((s) => s.setCurrentBeat);
  const setCurrentBar = useAppStore((s) => s.setCurrentBar);
  const setCameraReady = useAppStore((s) => s.setCameraReady);
  const setCameraError = useAppStore((s) => s.setCameraError);

  // ── Initialize OSC output ──
  useEffect(() => {
    const state = useAppStore.getState();
    const osc = new OscOutput(state.oscConfig);
    oscRef.current = osc;

    if (state.oscEnabled) {
      osc.connect().catch(() => {
        // Relay not available — silent failure, indicator handles UI
      });
    }

    return () => {
      osc.disconnect();
      oscRef.current = null;
    };
  }, []);

  // ── Initialize MIDI output ──
  useEffect(() => {
    const midi = new MidiOutput();
    midiRef.current = midi;

    midi.init().then((available) => {
      if (available) {
        const state = useAppStore.getState();
        if (state.midiOutputDeviceId) {
          midi.setOutputDevice(state.midiOutputDeviceId);
        }
        midi.setMappings(state.midiMappings);
      }
    });

    return () => {
      midi.dispose();
      midiRef.current = null;
    };
  }, []);

  // ── Keep OSC mappings in sync ──
  useEffect(() => {
    const unsub = useAppStore.subscribe((state, prev) => {
      if (state.midiMappings !== prev.midiMappings) {
        oscRef.current?.setMappings(state.midiMappings);
        midiRef.current?.setMappings(state.midiMappings);
      }
    });
    return unsub;
  }, []);

  // ── Keep OSC enabled/config in sync ──
  useEffect(() => {
    const unsub = useAppStore.subscribe((state, prev) => {
      if (state.oscConfig !== prev.oscConfig) {
        oscRef.current?.updateConfig(state.oscConfig);
      }
      if (state.oscEnabled !== prev.oscEnabled) {
        if (state.oscEnabled) {
          oscRef.current?.updateConfig(state.oscConfig);
          oscRef.current?.connect().catch(() => {});
        } else {
          oscRef.current?.disconnect();
        }
      }
    });
    return unsub;
  }, []);

  // ── No-camera mode: auto-set camera ready ──
  useEffect(() => {
    const unsub = useAppStore.subscribe((state, prev) => {
      if (state.noCameraMode !== prev.noCameraMode) {
        if (state.noCameraMode) {
          setCameraReady(true);
          setCameraError(null);
        }
        // When toggling back to camera mode, let the camera init handle it
      }
    });
    // Set initial state if starting in no-camera mode
    if (useAppStore.getState().noCameraMode) {
      setCameraReady(true);
      setCameraError(null);
    }
    return unsub;
  }, [setCameraReady, setCameraError]);

  // ── Initialize camera (skip in no-camera mode) ──
  useEffect(() => {
    let cancelled = false;
    const state = useAppStore.getState();
    if (state.noCameraMode) return;

    async function startCamera(): Promise<void> {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { width: 640, height: 480, facingMode: 'environment' },
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }

        const video = document.createElement('video');
        video.srcObject = stream;
        video.playsInline = true;
        await video.play();
        videoRef.current = video;
        setCameraReady(true);
      } catch (err) {
        if (!cancelled) {
          setCameraError(
            err instanceof DOMException && err.name === 'NotAllowedError'
              ? 'Camera access denied.'
              : 'Camera not available.',
          );
        }
      }
    }

    startCamera();
    return () => {
      cancelled = true;
      if (videoRef.current) {
        const tracks = (videoRef.current.srcObject as MediaStream)?.getTracks();
        tracks?.forEach((t) => t.stop());
      }
    };
  }, [setCameraReady, setCameraError]);

  // ── Keyboard shortcuts ──
  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent): void {
      // Don't capture when typing in inputs
      const tag = (e.target as HTMLElement).tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      const store = useAppStore.getState();

      switch (e.key.toLowerCase()) {
        case 'd': {
          const next = !store.noCameraMode;
          store.setNoCameraMode(next);
          // Auto-enable OSC when entering demo mode
          if (next && !store.oscEnabled) {
            store.setOscEnabled(true);
          }
          break;
        }
        case 'c': {
          // Clear all synthetic objects (negative IDs)
          store.setDetectedObjects(
            store.detectedObjects.filter((o) => o.id >= 0),
          );
          break;
        }
        case 'o': {
          store.setOscEnabled(!store.oscEnabled);
          break;
        }
      }
    }

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  // ── Canvas click → place synthetic object ──
  const handleCanvasClick = useCallback(
    (e: React.MouseEvent<HTMLCanvasElement>) => {
      const store = useAppStore.getState();
      if (!store.noCameraMode) return;
      if (!store.calibration) return;

      const canvas = canvasRef.current;
      if (!canvas) return;

      const rect = canvas.getBoundingClientRect();
      const x = (e.clientX - rect.left) / rect.width;
      const y = (e.clientY - rect.top) / rect.height;

      const pos = getPositionForMode({ x, y }, store.calibration, store.sweepMode);
      if (pos.trackIndex === null) return;

      const epoch = performance.now() / 1000;
      const label = SYNTHETIC_COLORS[synthIdCounter.current % SYNTHETIC_COLORS.length];
      const id = -(synthIdCounter.current + 1);
      synthIdCounter.current += 1;

      const obj: DetectedObject = {
        id,
        centroidX: x,
        centroidY: y,
        area: 200,
        perimeter: 50,
        boundingBox: { x: x - 0.02, y: y - 0.02, width: 0.04, height: 0.04 },
        confidence: 0.9,
        trackIndex: pos.trackIndex,
        polarAngle: pos.angle,
        xPosition: pos.xPosition,
        yPosition: pos.yPosition,
        classifierLabel: label,
        colorLabel: label,
        colorConfidence: 0.9,
        avgHue: 0,
        avgSaturation: 0,
        avgValue: 0,
        shapeLabel: 'circle',
        shapeConfidence: 0.9,
        circularity: 0.9,
        rectangularity: 0.1,
        aspectRatio: 1.0,
        vertexCount: 0,
        firstSeenAt: epoch,
        lastSeenAt: epoch,
        consecutiveDetections: 1,
      };

      store.setDetectedObjects([...store.detectedObjects, obj]);
    },
    [],
  );

  // ── Right-click → remove nearest synthetic object ──
  const handleCanvasContextMenu = useCallback(
    (e: React.MouseEvent<HTMLCanvasElement>) => {
      e.preventDefault();
      const store = useAppStore.getState();
      if (!store.noCameraMode) return;

      const canvas = canvasRef.current;
      if (!canvas) return;

      const rect = canvas.getBoundingClientRect();
      const cx = (e.clientX - rect.left) / rect.width;
      const cy = (e.clientY - rect.top) / rect.height;

      const synthetic = store.detectedObjects.filter((o) => o.id < 0);
      if (synthetic.length === 0) return;

      // Find nearest synthetic object
      let nearest = synthetic[0];
      let nearestDist = Infinity;
      for (const obj of synthetic) {
        const dx = obj.centroidX - cx;
        const dy = obj.centroidY - cy;
        const dist = dx * dx + dy * dy;
        if (dist < nearestDist) {
          nearestDist = dist;
          nearest = obj;
        }
      }

      store.setDetectedObjects(store.detectedObjects.filter((o) => o.id !== nearest.id));
    },
    [],
  );

  // ── Render loop ──
  const render = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const state = useAppStore.getState();
    const dpr = window.devicePixelRatio || 1;

    // Resize if needed
    if (canvas.width !== window.innerWidth * dpr) {
      canvas.width = window.innerWidth * dpr;
      canvas.height = window.innerHeight * dpr;
      canvas.style.width = `${window.innerWidth}px`;
      canvas.style.height = `${window.innerHeight}px`;
      ctx.scale(dpr, dpr);
      renderConfig.width = window.innerWidth;
      renderConfig.height = window.innerHeight;
    }

    ctx.save();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const layerCtx = { ctx, state, config: renderConfig, video: videoRef.current };

    drawCameraLayer(layerCtx);
    drawTrackLayer(layerCtx);
    drawPlayheadLayer(layerCtx);
    drawObjectsLayer(layerCtx);
    drawFlashLayer(layerCtx);
    drawDebugLayer(layerCtx);

    ctx.restore();

    // ── Playhead update & trigger evaluation ──
    if (state.isPlaying) {
      const elapsed = performance.now() / 1000;
      const secondsPerBar = (60 / state.bpm) * state.beatsPerBar;
      const pos = (elapsed / secondsPerBar) % 1;
      setPlayheadPosition(pos);

      // Derive current beat & bar
      const beat = Math.floor(pos * state.beatsPerBar);
      if (beat !== state.currentBeat) {
        setCurrentBeat(beat);
      }
      if (pos < prevPlayheadRef.current) {
        setCurrentBar((state.currentBar + 1) % state.barsPerLoop);
      }
      prevPlayheadRef.current = pos;

      // ── Evaluate triggers ──
      const scheduler = schedulerRef.current;
      const mutedSet = new Set(
        state.trackMuted.reduce<number[]>((acc, muted, i) => {
          if (muted) acc.push(i);
          return acc;
        }, []),
      );

      const tolerance = state.sweepMode === 'circular' ? Math.PI / 12 : 0.02;

      const triggers = scheduler.evaluateTriggers(
        state.detectedObjects,
        state.playheadPosition,
        state.sweepMode,
        elapsed,
        state.bpm,
        tolerance,
        mutedSet,
      );

      // ── Fire outputs for new triggers ──
      const cal = state.calibration;
      for (const trigger of triggers) {
        // Trigger flash at object's screen position
        const obj = state.detectedObjects.find((o) => o.id === trigger.objectId);
        if (obj && cal) {
          addTriggerFlash(
            obj.centroidX * renderConfig.width,
            obj.centroidY * renderConfig.height,
            trigger.trackIndex,
            trigger.classifierLabel,
          );
        }

        // OSC
        oscRef.current?.setMappings(state.midiMappings);
        oscRef.current?.sendTrigger(
          trigger.trackIndex,
          trigger.classifierLabel,
          elapsed,
        );

        // MIDI
        midiRef.current?.setMappings(state.midiMappings);
        midiRef.current?.sendNoteOn(
          trigger.trackIndex,
          trigger.classifierLabel,
          elapsed,
        );

        // Track active note for note-off
        const noteKey = `${trigger.trackIndex}:${trigger.classifierLabel}:${trigger.objectId}`;
        activeNotesRef.current.set(noteKey, trigger.trackIndex);
      }

      // ── Fire note-off for objects that left the zone ──
      const activeObjectIds = new Set(state.detectedObjects.map((o) => o.id));
      const notesToRemove: string[] = [];
      for (const [key] of activeNotesRef.current.entries()) {
        const [t, label, objIdStr] = key.split(':');
        const objId = parseInt(objIdStr, 10);
        if (!activeObjectIds.has(objId)) {
          notesToRemove.push(key);
          midiRef.current?.sendNoteOff(parseInt(t, 10), label, elapsed);
          continue;
        }
        // Check if object is still in zone
        const obj = state.detectedObjects.find((o) => o.id === objId);
        if (!obj) {
          notesToRemove.push(key);
          midiRef.current?.sendNoteOff(parseInt(t, 10), label, elapsed);
        }
      }
      for (const key of notesToRemove) {
        activeNotesRef.current.delete(key);
      }

      // Cleanup stale scheduler state
      scheduler.cleanupStaleObjects(activeObjectIds);
    }

    animFrameRef.current = requestAnimationFrame(render);
  }, [setPlayheadPosition, setCurrentBeat, setCurrentBar]);

  useEffect(() => {
    animFrameRef.current = requestAnimationFrame(render);
    return () => cancelAnimationFrame(animFrameRef.current);
  }, [render]);

  return (
    <canvas
      ref={canvasRef}
      onClick={handleCanvasClick}
      onContextMenu={handleCanvasContextMenu}
      style={{
        display: 'block',
        width: '100%',
        height: '100%',
        background: '#0D0D0D',
        cursor: noCameraMode ? 'crosshair' : 'default',
      }}
    />
  );
}

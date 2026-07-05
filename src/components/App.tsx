import React, { useRef, useEffect, useCallback } from 'react';
import { useAppStore } from '../state/store';
import {
  drawCameraLayer,
  drawTrackLayer,
  drawPlayheadLayer,
  drawObjectsLayer,
  drawFlashLayer,
  drawDebugLayer,
} from '../canvas/layers';
import type { RenderConfig } from '../types';

const DEFAULT_TRACK_COLORS = [
  '#FF6B6B', '#FFD93D', '#6BCB77', '#4D96FF',
  '#FF922B', '#845EF7', '#20C997', '#F06595',
];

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

  const setPlayheadPosition = useAppStore((s) => s.setPlayheadPosition);
  const setCameraReady = useAppStore((s) => s.setCameraReady);
  const setCameraError = useAppStore((s) => s.setCameraError);

  // Initialize camera
  useEffect(() => {
    let cancelled = false;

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

  // Render loop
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

    // Update playhead
    if (state.isPlaying) {
      const elapsed = performance.now() / 1000;
      const secondsPerBeat = 60 / state.bpm;
      setPlayheadPosition((elapsed / secondsPerBeat) % 1);
    }

    animFrameRef.current = requestAnimationFrame(render);
  }, [setPlayheadPosition]);

  useEffect(() => {
    animFrameRef.current = requestAnimationFrame(render);
    return () => cancelAnimationFrame(animFrameRef.current);
  }, [render]);

  return (
    <canvas
      ref={canvasRef}
      style={{
        display: 'block',
        width: '100%',
        height: '100%',
        background: '#0D0D0D',
      }}
    />
  );
}

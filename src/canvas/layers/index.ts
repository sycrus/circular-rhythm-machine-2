import type { AppState, RenderConfig } from '../../types';
import { computePlayheadAngle, TWO_PI, WEDGE_WIDTH } from '../../coordinates/polar';

const LABEL_COLORS: Record<string, string> = {
  red: '#FF4444',
  green: '#44CC66',
  blue: '#4488FF',
  yellow: '#FFCC00',
  white: '#EEEEEE',
  dark: '#444444',
  circle: '#888888',
  rectangle: '#888888',
  triangle: '#888888',
  irregular: '#666666',
  unclassified: '#555555',
};

function getLabelColor(label: string): string {
  if (LABEL_COLORS[label]) return LABEL_COLORS[label];
  // For combined labels like 'red-circle', use the color part
  const parts = label.split('-');
  return LABEL_COLORS[parts[0]] ?? '#888888';
}

export interface LayerContext {
  ctx: CanvasRenderingContext2D;
  state: AppState;
  config: RenderConfig;
  video: HTMLVideoElement | null;
}

// ─── Layer 1: Camera Feed ───

export function drawCameraLayer({ ctx, config, video }: LayerContext): void {
  if (video && video.readyState >= 2) {
    // Center-crop the video to fit canvas
    const vw = video.videoWidth;
    const vh = video.videoHeight;
    const scale = Math.max(config.width / vw, config.height / vh);
    const sw = config.width / scale;
    const sh = config.height / scale;
    const sx = (vw - sw) / 2;
    const sy = (vh - sh) / 2;
    ctx.drawImage(video, sx, sy, sw, sh, 0, 0, config.width, config.height);
  } else {
    ctx.fillStyle = '#1A1A1A';
    ctx.fillRect(0, 0, config.width, config.height);
  }
}

// ─── Layer 2: Track Overlay ───

export function drawTrackLayer({ ctx, state, config }: LayerContext): void {
  const cal = state.calibration;
  if (!cal) return;

  const { trackBoundaries } = cal;
  const cx = cal.centerX * config.width;
  const cy = cal.centerY * config.height;

  switch (state.sweepMode) {
    case 'circular': {
      const maxRadius = Math.min(config.width, config.height) * 0.45;
      const centerDist = trackBoundaries[trackBoundaries.length - 1] || 0.7;
      const scale = centerDist > 0 ? maxRadius / centerDist : maxRadius;

      for (let i = 0; i < trackBoundaries.length; i++) {
        const outerR = trackBoundaries[i] * scale;
        const innerR = i === 0 ? 0.05 * scale : trackBoundaries[i - 1] * scale;

        ctx.beginPath();
        ctx.arc(cx, cy, outerR, 0, TWO_PI);
        ctx.arc(cx, cy, innerR, 0, TWO_PI, true);
        ctx.fillStyle = config.trackColors[i] + '26'; // 15% opacity
        ctx.fill();
        ctx.strokeStyle = config.trackColors[i] + '66';
        ctx.lineWidth = 1;
        ctx.stroke();
      }

      // Draw radial tick marks: quarter-note beats + 16th-note subdivisions
      const outerR = trackBoundaries[trackBoundaries.length - 1] * scale;
      const beats = state.beatsPerBar;          // 4 quarter notes per bar
      const subdivs = state.subdivisions;        // 4 ticks within each beat (16th notes)
      const totalTicks = beats * subdivs;        // 16 total

      for (let t = 0; t < totalTicks; t++) {
        const angle = (t / totalTicks) * TWO_PI;
        const isBeat = t % subdivs === 0;        // quarter-note beat
        const isBarStart = t === 0;              // bar downbeat

        // Tick length: beats go full radius, subdivisions are shorter
        const innerTickR = outerR - (isBeat ? 0 : outerR * 0.92);

        ctx.beginPath();
        ctx.moveTo(
          cx + Math.cos(angle) * innerTickR,
          cy + Math.sin(angle) * innerTickR,
        );
        ctx.lineTo(
          cx + Math.cos(angle) * outerR,
          cy + Math.sin(angle) * outerR,
        );

        if (isBarStart) {
          ctx.strokeStyle = config.playheadColor + '99';  // bar 1 downbeat: brightest
          ctx.lineWidth = 2.5;
        } else if (isBeat) {
          ctx.strokeStyle = config.playheadColor + '55';  // quarter-note beat
          ctx.lineWidth = 1.5;
        } else {
          ctx.strokeStyle = config.playheadColor + '1F';  // 16th-note subdivision
          ctx.lineWidth = 0.5;
        }
        ctx.stroke();
      }

      // Bar/beat label at the bar line (0° = 3 o'clock)
      const labelR = outerR + 18;
      const labelX = cx + Math.cos(0) * labelR;
      const labelY = cy + Math.sin(0) * labelR;
      ctx.font = 'bold 13px monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = config.playheadColor + 'CC';
      ctx.fillText(`${state.currentBar + 1}.${state.currentBeat + 1}`, labelX, labelY);
      break;
    }

    case 'horizontal-lr':
    case 'horizontal-rl': {
      for (let i = 0; i < trackBoundaries.length; i++) {
        const yTop = i === 0 ? 0 : trackBoundaries[i - 1] * config.height;
        const yBottom = trackBoundaries[i] * config.height;

        ctx.fillStyle = config.trackColors[i] + '26';
        ctx.fillRect(0, yTop, config.width, yBottom - yTop);
        ctx.strokeStyle = config.trackColors[i] + '66';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(0, yBottom);
        ctx.lineTo(config.width, yBottom);
        ctx.stroke();
      }
      break;
    }

    case 'vertical-tb':
    case 'vertical-bt': {
      for (let i = 0; i < trackBoundaries.length; i++) {
        const xLeft = i === 0 ? 0 : trackBoundaries[i - 1] * config.width;
        const xRight = trackBoundaries[i] * config.width;

        ctx.fillStyle = config.trackColors[i] + '26';
        ctx.fillRect(xLeft, 0, xRight - xLeft, config.height);
        ctx.strokeStyle = config.trackColors[i] + '66';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(xRight, 0);
        ctx.lineTo(xRight, config.height);
        ctx.stroke();
      }
      break;
    }
  }
}

// ─── Layer 3: Playhead ───

export function drawPlayheadLayer({ ctx, state, config }: LayerContext): void {
  const cal = state.calibration;
  if (!cal) return;

  const cx = cal.centerX * config.width;
  const cy = cal.centerY * config.height;

  switch (state.sweepMode) {
    case 'circular': {
      const angle = computePlayheadAngle(state.playheadPosition);
      const maxR = Math.min(config.width, config.height) * 0.44;

      // Wedge highlight
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.arc(cx, cy, maxR, angle - WEDGE_WIDTH / 2, angle + WEDGE_WIDTH / 2);
      ctx.closePath();
      ctx.fillStyle = config.playheadColor + '1A';
      ctx.fill();

      // Hand line
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx + Math.cos(angle) * maxR, cy + Math.sin(angle) * maxR);
      ctx.strokeStyle = config.playheadColor;
      ctx.lineWidth = config.playheadWidth;
      ctx.lineCap = 'round';
      ctx.stroke();

      // Hand tip
      const tipX = cx + Math.cos(angle) * maxR;
      const tipY = cy + Math.sin(angle) * maxR;
      ctx.beginPath();
      ctx.arc(tipX, tipY, 4, 0, TWO_PI);
      ctx.fillStyle = config.playheadColor;
      ctx.fill();
      break;
    }

    case 'horizontal-lr':
    case 'horizontal-rl': {
      const px = state.playheadPosition * config.width;

      // Sweep zone gradient
      const gradient = ctx.createLinearGradient(px - 20, 0, px + 20, 0);
      gradient.addColorStop(0, 'transparent');
      gradient.addColorStop(0.5, config.playheadColor + '26');
      gradient.addColorStop(1, 'transparent');
      ctx.fillStyle = gradient;
      ctx.fillRect(px - 20, 0, 40, config.height);

      // Line
      ctx.beginPath();
      ctx.moveTo(px, 0);
      ctx.lineTo(px, config.height);
      ctx.strokeStyle = config.playheadColor;
      ctx.lineWidth = config.playheadWidth;
      ctx.stroke();
      break;
    }

    case 'vertical-tb':
    case 'vertical-bt': {
      const py = state.playheadPosition * config.height;

      const gradient = ctx.createLinearGradient(0, py - 20, 0, py + 20);
      gradient.addColorStop(0, 'transparent');
      gradient.addColorStop(0.5, config.playheadColor + '26');
      gradient.addColorStop(1, 'transparent');
      ctx.fillStyle = gradient;
      ctx.fillRect(0, py - 20, config.width, 40);

      ctx.beginPath();
      ctx.moveTo(0, py);
      ctx.lineTo(config.width, py);
      ctx.strokeStyle = config.playheadColor;
      ctx.lineWidth = config.playheadWidth;
      ctx.stroke();
      break;
    }
  }
}

// ─── Layer 4: Detected Objects ───

export function drawObjectsLayer({ ctx, state, config }: LayerContext): void {
  for (const obj of state.detectedObjects) {
    if (obj.trackIndex === null) continue;

    const x = obj.centroidX * config.width;
    const y = obj.centroidY * config.height;
    const size = 6 + obj.confidence * 4;
    const strokeColor = config.trackColors[obj.trackIndex];
    const fillColor = getLabelColor(obj.classifierLabel);
    const isSynthetic = obj.id < 0;

    ctx.save();

    switch (obj.shapeLabel) {
      case 'circle':
        ctx.beginPath();
        ctx.arc(x, y, size, 0, TWO_PI);
        ctx.fillStyle = fillColor + 'B3';
        ctx.fill();
        if (isSynthetic) {
          ctx.setLineDash([4, 3]);
        }
        ctx.strokeStyle = strokeColor;
        ctx.lineWidth = isSynthetic ? 2.5 : 2;
        ctx.stroke();
        break;

      case 'rectangle':
        ctx.fillStyle = fillColor + 'B3';
        ctx.fillRect(x - size, y - size, size * 2, size * 2);
        if (isSynthetic) {
          ctx.setLineDash([4, 3]);
        }
        ctx.strokeStyle = strokeColor;
        ctx.lineWidth = isSynthetic ? 2.5 : 2;
        ctx.strokeRect(x - size, y - size, size * 2, size * 2);
        break;

      case 'triangle':
        ctx.beginPath();
        ctx.moveTo(x, y - size);
        ctx.lineTo(x + size * 0.87, y + size * 0.5);
        ctx.lineTo(x - size * 0.87, y + size * 0.5);
        ctx.closePath();
        ctx.fillStyle = fillColor + 'B3';
        ctx.fill();
        if (isSynthetic) {
          ctx.setLineDash([4, 3]);
        }
        ctx.strokeStyle = strokeColor;
        ctx.lineWidth = isSynthetic ? 2.5 : 2;
        ctx.stroke();
        break;

      default:
        ctx.beginPath();
        ctx.moveTo(x, y - size);
        ctx.lineTo(x + size, y);
        ctx.lineTo(x, y + size);
        ctx.lineTo(x - size, y);
        ctx.closePath();
        ctx.fillStyle = fillColor + '80';
        ctx.fill();
        if (isSynthetic) {
          ctx.setLineDash([4, 3]);
        }
        ctx.strokeStyle = strokeColor;
        ctx.lineWidth = isSynthetic ? 2.5 : 1.5;
        ctx.stroke();
    }

    ctx.restore();
  }
}

// ─── Layer 5: Trigger Flashes ───

interface Flash {
  x: number; y: number;
  trackIndex: number;
  classifierLabel: string;
  startTime: number;
}

const activeFlashes: Flash[] = [];

export function addTriggerFlash(
  x: number, y: number,
  trackIndex: number,
  classifierLabel: string,
): void {
  activeFlashes.push({ x, y, trackIndex, classifierLabel, startTime: performance.now() });
}

export function drawFlashLayer({ ctx, config }: LayerContext): void {
  const now = performance.now();

  for (let i = activeFlashes.length - 1; i >= 0; i--) {
    const flash = activeFlashes[i];
    const elapsed = now - flash.startTime;

    if (elapsed > config.triggerFlashDuration) {
      activeFlashes.splice(i, 1);
      continue;
    }

    const alpha = 1 - elapsed / config.triggerFlashDuration;
    const radius = 6 + (1 - alpha) * 14;
    const color = getLabelColor(flash.classifierLabel);

    ctx.beginPath();
    ctx.arc(flash.x, flash.y, radius, 0, TWO_PI);
    ctx.strokeStyle = color + Math.round(alpha * 255).toString(16).padStart(2, '0');
    ctx.lineWidth = 2;
    ctx.stroke();
  }
}

// ─── Layer 6: Debug Overlay ───

export function drawDebugLayer({ ctx, state }: LayerContext): void {
  if (!state.debugMode && !state.noCameraMode) return;

  const lines: string[] = [];

  if (state.noCameraMode) {
    lines.push(
      '═══ DEMO MODE ═══',
      'Click canvas to place objects',
      'Right-click to remove',
      'D = toggle demo   C = clear all',
      '',
    );
  }

  if (state.debugMode) {
    lines.push(
      `FPS: ${Math.round(state.cvFps)}`,
      `Objects: ${state.detectedObjects.length}`,
      `Playhead: ${state.playheadPosition.toFixed(3)}`,
      `Bar: ${state.currentBar + 1}/${state.barsPerLoop}  Beat: ${state.currentBeat + 1}/${state.beatsPerBar}`,
      `Mode: ${state.sweepMode}`,
      `MIDI: ${state.midiOutputDeviceId ? 'connected' : 'none'}`,
      `OSC: ${state.oscEnabled ? `ws://${state.oscConfig.relayHost}:${state.oscConfig.relayPort}` : 'off'}`,
    );
  }

  const lineHeight = 14;
  const padding = 8;
  const boxWidth = 260;
  const boxHeight = lines.length * lineHeight + padding * 2;

  ctx.fillStyle = 'rgba(0,0,0,0.7)';
  ctx.fillRect(0, 0, boxWidth, boxHeight);

  ctx.font = '11px monospace';
  ctx.fillStyle = state.noCameraMode ? '#FFD93D' : '#fff';
  lines.forEach((line, i) => {
    ctx.fillText(line, padding, padding + 12 + i * lineHeight);
  });
}

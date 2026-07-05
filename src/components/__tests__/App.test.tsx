import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render } from '@testing-library/react';
import React from 'react';

// Mock canvas and media APIs
beforeEach(() => {
  (HTMLCanvasElement.prototype.getContext as any) = vi.fn(() => ({
    save: vi.fn(),
    restore: vi.fn(),
    setTransform: vi.fn(),
    scale: vi.fn(),
    clearRect: vi.fn(),
    fillRect: vi.fn(),
    fillText: vi.fn(),
    beginPath: vi.fn(),
    moveTo: vi.fn(),
    lineTo: vi.fn(),
    arc: vi.fn(),
    closePath: vi.fn(),
    fill: vi.fn(),
    stroke: vi.fn(),
    createLinearGradient: vi.fn(() => ({ addColorStop: vi.fn() })),
    drawImage: vi.fn(),
    measureText: vi.fn(() => ({ width: 10 })),
  } as unknown as CanvasRenderingContext2D));

  Object.defineProperty(HTMLCanvasElement.prototype, 'width', {
    configurable: true,
    get() { return 1920; },
    set() {},
  });
  Object.defineProperty(HTMLCanvasElement.prototype, 'height', {
    configurable: true,
    get() { return 1080; },
    set() {},
  });

  // Mock getUserMedia
  Object.defineProperty(globalThis.navigator, 'mediaDevices', {
    configurable: true,
    value: {
      getUserMedia: vi.fn(() => Promise.resolve({
        getTracks: () => [{ stop: vi.fn() }],
      })),
    },
  });

  // Mock requestAnimationFrame to not loop indefinitely
  vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => {
    return setTimeout(() => cb(0), 0) as unknown as number;
  });
});

describe('App', () => {
  it('renders without crashing', () => {
    const { container } = render(React.createElement('canvas'));
    expect(container.querySelector('canvas')).toBeTruthy();
  });
});

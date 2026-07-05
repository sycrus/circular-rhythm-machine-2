import { describe, it, expect, vi, beforeEach } from 'vitest';
import { OscOutput } from '../oscOutput';
import type { OscConfig, Mapping } from '../../types';

function createMockWebSocket() {
  const ws: {
    send: ReturnType<typeof vi.fn>;
    close: ReturnType<typeof vi.fn>;
    addEventListener: ReturnType<typeof vi.fn>;
    removeEventListener: ReturnType<typeof vi.fn>;
    readyState: number;
    onopen: (() => void) | null;
    onclose: (() => void) | null;
    onerror: (() => void) | null;
  } = {
    send: vi.fn(),
    close: vi.fn(),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    readyState: 0, // CONNECTING
    onopen: null as (() => void) | null,
    onclose: null as (() => void) | null,
    onerror: null as (() => void) | null,
  };

  return ws;
}

describe('OscOutput', () => {
  let osc: OscOutput;
  let mockWs: ReturnType<typeof createMockWebSocket>;
  let config: OscConfig;

  beforeEach(() => {
    mockWs = createMockWebSocket();
    config = {
      enabled: true,
      relayHost: 'localhost',
      relayPort: 9999,
      oscHost: 'localhost',
      oscPort: 9998,
    };

    // Reset stubs
    vi.unstubAllGlobals();
    vi.stubGlobal('WebSocket', vi.fn(() => mockWs));

    osc = new OscOutput(config);
  });

  describe('connect', () => {
    it('connects to relay via WebSocket', async () => {
      const connectPromise = osc.connect();
      // Simulate connection opening
      mockWs.readyState = WebSocket.OPEN;
      mockWs.onopen?.();

      await expect(connectPromise).resolves.toBeUndefined();
    });

    it('rejects when connection fails', async () => {
      const connectPromise = osc.connect();
      mockWs.onerror?.();

      await expect(connectPromise).rejects.toThrow();
    });

    it('does not connect when disabled', async () => {
      const disabledOsc = new OscOutput({ ...config, enabled: false });
      await expect(disabledOsc.connect()).resolves.toBeUndefined();
    });
  });

  describe('send', () => {
    beforeEach(async () => {
      const connectPromise = osc.connect();
      mockWs.readyState = 1; // OPEN
      mockWs.onopen?.();
      await connectPromise;
    });

    it('sends JSON message with correct OSC address and args', () => {
      osc.send('/crm/track0/red', [1.0], 1234.567);

      expect(mockWs.send).toHaveBeenCalledWith(
        JSON.stringify({
          type: 'osc',
          address: '/crm/track0/red',
          args: [1.0],
          scheduleTime: 1234.567,
        }),
      );
    });

    it('does not send when WebSocket is not open', () => {
      // 3 = CLOSED
      mockWs.readyState = 3;
      // Clear any send calls from the connect process
      mockWs.send.mockClear();
      osc.send('/crm/track0/red', [1.0], 0);
      expect(mockWs.send).not.toHaveBeenCalled();
    });

    it('handles multiple args', () => {
      osc.send('/crm/beat', [42, 0.5], 1000);
      expect(mockWs.send).toHaveBeenCalledWith(
        JSON.stringify({
          type: 'osc',
          address: '/crm/beat',
          args: [42, 0.5],
          scheduleTime: 1000,
        }),
      );
    });
  });

  describe('sendTrigger', () => {
    it('sends using mapping from lookup', () => {
      // Ensure WS is open first (1 = OPEN)
      mockWs.readyState = 1;

      const mappings: Mapping[] = [
        { trackIndex: 2, classifierLabel: 'red-circle', midiNote: 48, midiChannel: 0, velocity: 100, oscAddress: '/crm/t2/red-circle' },
      ];
      osc.setMappings(mappings);

      // Wire the WebSocket to osc (bypass connect flow)
      (osc as any).ws = mockWs;

      osc.sendTrigger(2, 'red-circle', 10.0);

      expect(mockWs.send).toHaveBeenCalledWith(
        JSON.stringify({
          type: 'osc',
          address: '/crm/t2/red-circle',
          args: [1.0],
          scheduleTime: 10.0,
        }),
      );
    });

    it('does not send for unmapped (track, label)', () => {
      mockWs.readyState = WebSocket.OPEN;
      osc.sendTrigger(7, 'nonexistent', 10.0);
      expect(mockWs.send).not.toHaveBeenCalled();
    });
  });

  describe('disconnect', () => {
    it('closes WebSocket connection', async () => {
      const connectPromise = osc.connect();
      mockWs.readyState = WebSocket.OPEN;
      mockWs.onopen?.();
      await connectPromise;

      osc.disconnect();
      expect(mockWs.close).toHaveBeenCalled();
    });
  });
});

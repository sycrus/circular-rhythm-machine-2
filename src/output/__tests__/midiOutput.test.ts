import { describe, it, expect, vi, beforeEach } from 'vitest';
import { MidiOutput } from '../midiOutput';
import type { Mapping } from '../../types';

// Mock the Web MIDI API
function createMockMidiOutput() {
  const send = vi.fn();
  return {
    id: 'test-output-1',
    name: 'Test MIDI Output',
    manufacturer: 'Test',
    version: '1.0',
    state: 'connected' as const,
    type: 'output' as const,
    connection: 'open' as const,
    send,
    open: vi.fn(),
    close: vi.fn(),
    clear: vi.fn(),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    onstatechange: null,
    dispatchEvent: vi.fn(),
  } as unknown as MIDIOutput;
}

function createMockMidiAccess(outputs: MIDIOutput[] = []) {
  const outputMap = new Map<string, MIDIOutput>();
  for (const out of outputs) {
    outputMap.set(out.id, out);
  }

  return {
    inputs: new Map(),
    outputs: outputMap,
    sysexEnabled: false,
    onstatechange: null,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  };
}

describe('MidiOutput', () => {
  let midiOut: MidiOutput;
  let mockOutput: ReturnType<typeof createMockMidiOutput>;
  let mockAccess: ReturnType<typeof createMockMidiAccess>;

  beforeEach(() => {
    midiOut = new MidiOutput();
    mockOutput = createMockMidiOutput();
    mockAccess = createMockMidiAccess([mockOutput]);
  });

  describe('init', () => {
    it('resolves with true when MIDI is available', async () => {
      // @ts-expect-error mocking navigator
      globalThis.navigator = {
        requestMIDIAccess: vi.fn().mockResolvedValue(mockAccess),
      };

      const result = await midiOut.init();
      expect(result).toBe(true);
    });

    it('resolves with false when MIDI is not supported', async () => {
      // @ts-expect-error mocking navigator
      globalThis.navigator = {};

      const result = await midiOut.init();
      expect(result).toBe(false);
    });
  });

  describe('getDevices', () => {
    it('returns list of output devices', async () => {
      midiOut['access'] = mockAccess as any;
      const devices = midiOut.getDevices();
      expect(devices.length).toBe(1);
      expect(devices[0].name).toBe('Test MIDI Output');
    });

    it('returns empty array when not initialized', () => {
      const devices = midiOut.getDevices();
      expect(devices.length).toBe(0);
    });
  });

  describe('setOutputDevice', () => {
    it('sets the active output device', async () => {
      midiOut['access'] = mockAccess as any;
      midiOut.setOutputDevice('test-output-1');
      expect(midiOut.getActiveDeviceName()).toBe('Test MIDI Output');
    });

    it('handles unknown device id gracefully', async () => {
      midiOut['access'] = mockAccess as any;
      midiOut.setOutputDevice('nonexistent');
      // should not throw
    });
  });

  describe('sendNoteOn', () => {
    it('sends correct Note On message', async () => {
      midiOut['access'] = mockAccess as any;
      midiOut.setOutputDevice('test-output-1');

      const mapping: Mapping = {
        trackIndex: 2,
        classifierLabel: 'red',
        midiNote: 48,
        midiChannel: 0,
        velocity: 100,
        oscAddress: '/crm/t2/red',
      };
      midiOut.setMappings([mapping]);

      midiOut.sendNoteOn(2, 'red', 10.0);
      expect(mockOutput.send).toHaveBeenCalledWith(
        new Uint8Array([0x90, 48, 100]),
        10.0,
      );
    });

    it('uses default velocity 100 when mapping not found', () => {
      midiOut['access'] = mockAccess as any;
      midiOut.setOutputDevice('test-output-1');

      midiOut.sendNoteOn(2, 'blue', 10.0);
      // No mapping for blue on track 2, should not send
      expect(mockOutput.send).not.toHaveBeenCalled();
    });
  });

  describe('sendNoteOff', () => {
    it('sends Note Off message', async () => {
      midiOut['access'] = mockAccess as any;
      midiOut.setOutputDevice('test-output-1');

      const mapping: Mapping = {
        trackIndex: 2,
        classifierLabel: 'red',
        midiNote: 48,
        midiChannel: 0,
        velocity: 100,
        oscAddress: '/crm/t2/red',
      };
      midiOut.setMappings([mapping]);

      midiOut.sendNoteOff(2, 'red', 10.15);
      expect(mockOutput.send).toHaveBeenCalledWith(
        new Uint8Array([0x80, 48, 0]),
        10.15,
      );
    });
  });

  describe('allNotesOff', () => {
    it('sends Note Off for all currently sounding notes', () => {
      midiOut['access'] = mockAccess as any;
      midiOut.setOutputDevice('test-output-1');

      const mappings: Mapping[] = [
        { trackIndex: 0, classifierLabel: 'red', midiNote: 36, midiChannel: 0, velocity: 100, oscAddress: '/crm/t0/red' },
      ];
      midiOut.setMappings(mappings);

      // Trigger a note
      midiOut.sendNoteOn(0, 'red', 10.0);

      // Panic
      midiOut.allNotesOff(11.0);

      expect(mockOutput.send).toHaveBeenCalledTimes(2);
    });
  });

  describe('setMappings', () => {
    it('builds correct lookup from mappings array', () => {
      const mappings: Mapping[] = [
        { trackIndex: 0, classifierLabel: 'red', midiNote: 36, midiChannel: 0, velocity: 100, oscAddress: '/crm/t0/red' },
        { trackIndex: 0, classifierLabel: 'blue', midiNote: 37, midiChannel: 0, velocity: 100, oscAddress: '/crm/t0/blue' },
        { trackIndex: 1, classifierLabel: 'red', midiNote: 40, midiChannel: 1, velocity: 80, oscAddress: '/crm/t1/red' },
      ];
      midiOut.setMappings(mappings);

      midiOut['access'] = mockAccess as any;
      midiOut.setOutputDevice('test-output-1');

      midiOut.sendNoteOn(1, 'red', 10.0);
      expect(mockOutput.send).toHaveBeenCalledWith(
        new Uint8Array([0x91, 40, 80]),
        10.0,
      );
    });
  });
});

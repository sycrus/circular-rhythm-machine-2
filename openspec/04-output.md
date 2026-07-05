# Output — MIDI & OSC

## Overview

The app sends control messages to external sound engines via two protocols. MIDI is the primary path (browser-native, zero-config). OSC is an optional secondary path via a small companion relay script. Both are driven by the same trigger events from the scheduler.

## MIDI Output

### API

```ts
interface MidiConfig {
  enabled: boolean;
  outputDeviceId: string | null;  // Web MIDI output device ID
}

interface TrackColorMapping {
  trackIndex: number;       // 0–7
  colorLabel: string;       // e.g., 'red', 'blue', 'green'
  midiNote: number;         // 0–127
  midiChannel: number;      // 0–15 (default: trackIndex)
  velocity: number;         // 0–127 (default: 100)
}

interface MidiOutput {
  init(): Promise<boolean>;                  // request MIDI access, enumerate outputs
  getDevices(): Promise<MIDIOutputDevice[]>; // list available outputs
  setOutputDevice(deviceId: string): void;
  sendNoteOn(trackIndex: number, colorLabel: string, time: number): void;
  sendNoteOff(trackIndex: number, colorLabel: string, time: number): void;
  allNotesOff(): void;                       // panic — stop all sounding notes
  dispose(): void;
}
```

### Implementation

Uses the Web MIDI API (`navigator.requestMIDIAccess()`). On init:
1. Request MIDI access
2. Enumerate outputs
3. Create a virtual mapping from (trackIndex, colorLabel) → MIDI note number

On trigger (called from scheduler at the scheduled time):
```
note = mapping.get(trackIndex, colorLabel).midiNote
channel = mapping.get(trackIndex, colorLabel).midiChannel
velocity = mapping.get(trackIndex, colorLabel).velocity

midiOutput.send([0x90 | channel, note, velocity], scheduleTime)
```

Note Off is sent after a short gate time (default 100ms, configurable):
```
midiOutput.send([0x80 | channel, note, 0], scheduleTime + gateTime)
```

### Default MIDI Mapping (Circular Mode, 8 tracks × 3 common colors)

| Track | Dark (note) | White (note) | Red (note) |
|-------|------------|-------------|-----------|
| 0 | C1 (36) | C#1 (37) | D1 (38) |
| 1 | E1 (40) | F1 (41) | F#1 (42) |
| 2 | G#1 (44) | A1 (45) | A#1 (46) |
| 3 | C2 (48) | C#2 (49) | D2 (50) |
| 4 | E2 (52) | F2 (53) | F#2 (54) |
| 5 | G#2 (56) | A2 (57) | A#2 (58) |
| 6 | C3 (60) | C#3 (61) | D3 (62) |
| 7 | E3 (64) | F3 (65) | F#3 (66) |

Green, Blue, Yellow get their own parallel mappings (configurable). Unclassified objects use the Dark/White slot for their track.

### Scheduling MIDI with Precision

The Web MIDI API's `send()` accepts an optional timestamp. We use the Web Audio clock (`audioContext.currentTime`) converted to the MIDI time base. The scheduler computes the exact future time each note should fire and passes it to `send()`.

### Edge Cases

- **No MIDI support** (some browsers): `init()` returns false. MIDI section of UI shows "MIDI not available in this browser."
- **No MIDI devices**: MIDI is available but no outputs found. UI shows "No MIDI devices found — connect a synth or open a DAW."
- **Device disconnected**: Listen for `statechange` on MIDI access. Update device list. If active device disconnects, show warning.
- **Note stuck**: `allNotesOff()` sends Note Off for all active notes. Called on stop, mode switch, and a "panic" button.

## OSC Output

### Architecture

```
Browser                    Node.js Relay              Pd / Max / SC
────────                   ─────────────              ─────────────
WebSocket ───────────────▶ ws://localhost:9999 ────── UDP :9998 ───▶ [netreceive]
 client      (JSON)         osc-relay.js    (OSC)     
```

The relay script (`osc-relay.js`) is a ~40-line Node.js script included in the project. It:
1. Listens on a WebSocket port (default 9999)
2. Receives JSON messages from the browser: `{address, args}`
3. Converts to OSC binary format and forwards via UDP to a configurable host:port (default localhost:9998)

### API

```ts
interface OscConfig {
  enabled: boolean;
  relayHost: string;        // WebSocket relay host (default: 'localhost')
  relayPort: number;        // WebSocket relay port (default: 9999)
  oscHost: string;          // target OSC host (default: 'localhost')
  oscPort: number;          // target OSC port (default: 9998)
}

interface OscTrackColorMapping {
  trackIndex: number;
  colorLabel: string;
  oscAddress: string;       // e.g., '/crm/track0/red'
}

interface OscOutput {
  connect(): Promise<void>;           // open WebSocket to relay
  send(address: string, args: (number | string)[], time: number): void;
  disconnect(): void;
}
```

### Message Format

Browser sends over WebSocket (JSON):

```json
{
  "type": "osc",
  "address": "/crm/track0/red",
  "args": [1.0],
  "scheduleTime": 1234.567
}
```

Relay converts to OSC binary and sends via UDP with the address and typed arguments.

### Default OSC Addressing

```
/crm/track/{0-7}/{color}    — trigger (float 1.0)
/crm/beat                   — beat boundary (int beatNumber)
/crm/playhead               — current playhead position (float 0–1)
```

### Edge Cases

- **Relay not running**: `connect()` fails. OSC section shows "OSC relay not reachable — run `node osc-relay.js` to start."
- **Relay disconnects mid-session**: Auto-reconnect with exponential backoff. Show status indicator.
- **High message rate**: At 120 BPM with 20 objects per beat, that's ~20 messages per beat = 40/sec. Well within WebSocket/UDP capacity.

## Combined Configuration

Both MIDI and OSC can be enabled simultaneously. The same trigger event fires both outputs. A per-track mute also suppresses both.

### Default: MIDI enabled, OSC disabled

MIDI "just works" for most users. OSC requires running the relay, so it's opt-in.

## Test Scenarios (MIDI)

1. `init()` with MIDI available returns true and populates device list
2. `init()` without MIDI support returns false
3. `sendNoteOn(0, 'red', now)` sends correct Note On message on channel 0
4. `sendNoteOff(0, 'red', now + 0.1)` sends Note Off after gate time
5. `allNotesOff()` sends Note Off for all currently sounding notes
6. Missing mapping for (track, color) → no message sent, no error
7. Device disconnect triggers statechange handler

## Test Scenarios (OSC)

1. `connect()` opens WebSocket to relay
2. `send('/crm/track0/red', [1.0], now)` sends JSON message with correct shape
3. `connect()` with no relay → rejects with clear error
4. `disconnect()` closes WebSocket cleanly
5. Auto-reconnect on unexpected close

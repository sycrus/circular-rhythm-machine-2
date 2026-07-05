# Architecture

## System Diagram

```
┌──────────────────────────────────────────────────────────────────┐
│  Browser (single-page app, no backend)                           │
│                                                                  │
│  ┌──────────┐   ┌──────────────┐                                │
│  │ Camera   │   │ CV Pipeline  │   Color + Shape + Position      │
│  │ (hidden  │──▶│ (10fps)      │──▶ detected objects ──┐         │
│  │ <video>) │   │              │                        │         │
│  └──────────┘   └──────────────┘                        │         │
│                                                         ▼         │
│                                              ┌─────────────────┐  │
│  ┌──────────────┐                            │  Zustand Store  │  │
│  │ Timing Engine│                            │                 │  │
│  │ (60fps rAF)  │─── handAngle ─────────────▶│ - objects       │  │
│  │ - clock      │                            │ - handAngle     │  │
│  │ - scheduler  │                            │ - sweepMode     │  │
│  │ - sweep mode │                            │ - calibration   │  │
│  └──────────────┘                            │ - midiMapping   │  │
│                                              │ - oscConfig     │  │
│                                              └───────┬─────────┘  │
│                                                      │            │
│  ┌───────────────────────────────────────────────────┤            │
│  │                                                   │            │
│  ▼                                                   ▼            │
│  ┌──────────────┐                        ┌──────────────────┐    │
│  │ MIDI Output  │                        │  Canvas Renderer │    │
│  │ Web MIDI API │                        │  (60fps rAF)     │    │
│  │ - noteOn/Off │                        │  - camera layer  │    │
│  │ - per virtual│                        │  - tracks layer  │    │
│  │   MIDI port  │                        │  - playhead      │    │
│  └──────┬───────┘                        │  - objects       │    │
│         │                                │  - trigger flash │    │
│         │                                └──────────────────┘    │
└─────────┼────────────────────────────────────────────────────────┘
          │
          ▼
    ┌──────────────┐     ┌──────────────────┐
    │ Pure Data /   │     │ OSC Relay (Node) │
    │ DAW / Synth   │     │                  │
    │ (via MIDI)    │     │ WS → UDP OSC     │
    └──────────────┘     └────────┬─────────┘
                                  │ UDP :9999
                                  ▼
                          ┌──────────────┐
                          │ Pure Data /  │
                          │ Max / SC     │
                          └──────────────┘
```

## Data Flow

```
Camera frame → CV Pipeline → [{trackIndex, angle/xPos/yPos, color, id, confidence}]
                                        │
Timing Engine → playheadPosition (depends on sweepMode)
                                        │
                  ┌─────────────────────┘
                  ▼
            Store: objects + playheadPosition
                  │
      ┌───────────┼───────────┐
      ▼           ▼           ▼
  Scheduler   Renderer    (state for UI)
      │
      ▼
  Trigger? → Look up (track, color) → MIDI note / OSC address
      │
      ▼
  MIDI: midiOut.send([0x90, note, velocity])  (at scheduled time)
  OSC:  ws.send({address, args})              (at scheduled time)
```

## Threading Model

Everything runs on the main thread. CV at 10fps (throttled), rendering and scheduling at 60fps (rAF). MIDI output via Web MIDI API is synchronous and cheap (<1ms). OSC output is async (WebSocket send) but fire-and-forget.

A future v2 could move CV to a Web Worker with `OffscreenCanvas`. The timing engine can also move to a `setInterval`-based worker for more consistent scheduling.

## Update Frequencies

| Pipeline | Frequency | Budget |
|----------|-----------|--------|
| CV detection + color + shape classification | 10 Hz | <80ms per frame |
| Playhead position update | 60 Hz | <1ms (pure math) |
| Trigger evaluation | 60 Hz | <2ms per frame |
| Canvas render | 60 Hz | <8ms |
| MIDI output | On trigger | <1ms per message |
| OSC output | On trigger | <1ms (async send) |

## Module Dependency Graph

```
types (no deps)
  ├── coordinates (no deps)
  ├── timing (→ coordinates)
  ├── output/
  │   ├── midiOutput (→ types)
  │   └── oscOutput (→ types)
  ├── cv/
  │   ├── imageProcessor (no deps)
  │   ├── colorClassifier (no deps)
  │   ├── shapeClassifier (no deps)
  │   ├── backgroundSubtractor (no deps)
  │   └── objectDetector (→ imageProcessor, colorClassifier, shapeClassifier, backgroundSubtractor, coordinates)
  ├── calibration (no deps)
  ├── state (→ types)
  ├── canvas/
  │   ├── layers/* (→ types)     # camera, tracks, playhead, objects, flash, palette, debug
  │   └── compositeRenderer (→ layers, state)
  └── components (→ state, canvas, output, cv, calibration)
```

## Key Technical Decisions

| Decision | Choice | Rationale |
|----------|--------|-----------|
| Audio output | MIDI + OSC (no Web Audio samples) | Browser as sequencer only. Pd/D AW/synths handle sound. More flexible, less browser audio baggage. |
| MIDI | Web MIDI API, virtual port per track | Native browser API, no relay needed. Pd receives via `[notein]`. Zero-config for MIDI users. |
| OSC | WebSocket → Node relay → UDP | Browsers can't send UDP. Relay is ~30 lines of Node. |
| Sweep modes | Runtime-switchable enum | Different modes = different musical metaphors. Same physical setup, instant switch. |
| Color detection | HSV thresholding into configurable buckets | Simple, fast, tunable. 6 default colors cover common objects (M&Ms, caps, LEGO). |
| CV library | Hand-rolled (no OpenCV) | Avoid 8MB WASM. Our needs: bg sub, contours, centroids, color sampling. |
| State | Zustand | No providers, selector subscriptions, 1KB. |
| Canvas | Single canvas, 6 layered draws | Layers are pure functions. Simpler than multi-canvas compositing. |
| Coordinates | Normalized 0–1 | Resolution-independent across cameras and window sizes. |
| Timing | Web Audio clock + 100ms lookahead | Sample-accurate reference clock. Scheduler stays ahead of output. |

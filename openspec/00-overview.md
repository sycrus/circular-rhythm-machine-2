# Circular Rhythm Machine 2 — Overview

## Elevator Pitch

A browser-based physical sequencer. Place objects on a surface under a camera — they become steps in a rhythm. A sweeping playhead triggers MIDI notes and OSC messages as it passes over each object. Different colors and shapes trigger different notes. Multiple sweep modes (circular, horizontal, vertical) change how the rhythm maps to physical space. The browser doesn't make sound — it sends everything to Pure Data, Max/MSP, Ableton, or any MIDI/OSC-capable synth.

## Core Experience

1. Print a sheet with tracks (rings or bands) and place it under a camera.
2. Place physical objects — coins, bottle caps, blue and green M&Ms, square LEGO bricks, triangular tokens — on different tracks.
3. Each object is classified by color, shape, or both. Each (track × classifier label) pair sends a different MIDI note or OSC message.
4. Choose a sweep mode: circular (like a clock), horizontal (like a typewriter), or vertical.
5. Press play. The playhead sweeps across the surface at the configured BPM.
6. When the playhead passes over an object, the mapped MIDI note / OSC message fires.
7. Move objects to change the pattern. Use different colors or shapes on the same track for different sounds.
8. The screen shows the camera feed overlaid with the tracks, playhead, detected objects, trigger flashes, and a palette legend.

## Output Model

The browser is a sequencer, not a synthesizer. It sends control data to external sound engines:

| Protocol | Transport | Receiver |
|----------|-----------|----------|
| **MIDI** | Web MIDI API (native) | Pure Data `[notein]`, Ableton, any DAW, hardware synths |
| **OSC** | WebSocket → relay script → UDP | Pure Data `[netreceive]`, Max/MSP, SuperCollider |

Each (track, classifier label) pair maps to a configurable MIDI note number + OSC address. The classifier can be color-based, shape-based, or both combined.

## Object Classification

The CV pipeline classifies each detected object along two independent axes:

### Color

| Color | Detection | Example objects |
|-------|-----------|----------------|
| Red | High R, low G+B | Red M&Ms, bottle caps |
| Green | High G, low R+B | Green M&Ms, leaves |
| Blue | High B, low R+G | Blue M&Ms, LEGO bricks |
| Yellow | High R+G, low B | Yellow M&Ms, coins |
| White | High all channels | White objects, paper |
| Dark | Low all channels | Black objects, dark stones |

### Shape

| Shape | Detection | Example objects |
|-------|-----------|----------------|
| Circle | Circularity > 0.85 | Coins, M&Ms, buttons, bottle caps |
| Rectangle | Rectangularity > 0.80, 4 vertices | LEGO bricks, cards, pieces of paper |
| Triangle | 3 vertices after contour approximation | Triangular tokens, folded paper |
| Irregular | Doesn't match any shape | Keys, crumpled objects, organic shapes |

### Classifier Mode

The user chooses which axes to use:

- **Color only** (default): Objects differ by color. Shape is ignored. Blue M&M ≠ Green M&M.
- **Shape only**: Objects differ by shape. Color is ignored. Circle ≠ Square.
- **Color + Shape**: Combined labels. "red-circle" ≠ "blue-circle" ≠ "red-square". Maximum expressivity.

Unclassified objects (don't match any bucket) still trigger their track's default output.

## Palette

The palette is the central configuration artifact — a grid mapping every (track × classifier label) to its musical output. It serves dual purpose:

1. **On-screen**: A panel in the UI showing the full grid. Each cell is a box containing the label (color swatch + shape icon), the MIDI note it sends, and the OSC address. Empty/unconfigured cells show as dashed outlines — inviting the user to fill them. Click a cell to edit its mapping.

2. **Printable**: A reference card the user can print and place next to their physical setup. Shows the same grid: "Blue circle on track 3 → C2 (48)."

The palette is NOT hidden in a settings menu. It is a first-class UI element, always visible or one click away.

## Sweep Modes

| Mode | Tracks are... | Playhead moves... | Good for... |
|------|--------------|-------------------|-------------|
| **Circular** | Concentric rings | Clockwise from 0° | Drum patterns, cyclical loops |
| **Horizontal L→R** | Horizontal bands | Left to right, snaps back | Melodic sequences, timelines |
| **Horizontal R→L** | Horizontal bands | Right to left, snaps back | Reversed melodies |
| **Vertical T→B** | Vertical bands | Top to bottom, snaps back | Layered builds, frequency sweeps |
| **Vertical B→T** | Vertical bands | Bottom to top, snaps back | Rising patterns |

## User Stories

- **Performer**: I place blue circles and green circles on the same ring — they trigger different drum sounds. Moving them changes the rhythm instantly.
- **Shape user**: I cut triangles, squares, and circles from cardboard. Same color, different shapes → different notes per shape.
- **Advanced performer**: I use color AND shape. Red squares are kicks, red circles are snares, blue squares are hi-hats. The palette shows me the full matrix.
- **Sound designer**: I route MIDI into Pd where I've built a custom synth. The palette is printed next to my camera setup so I know exactly what goes where.
- **Experimenter**: I switch from circular to horizontal sweep mid-session and my objects become a melodic timeline instead of a drum loop.

## Design Principles

1. **Physical-first**: The primary interaction is moving objects on a surface. The screen is feedback, not the interface.
2. **Browser as sequencer, not synth**: No Web Audio sample playback. All sound generation happens externally via MIDI/OSC.
3. **Classification-flexible**: Color, shape, or both. The system adapts to what makes your objects different.
4. **The palette is the interface**: The mapping of (track × label) → output is always visible. No hidden config. Empty boxes invite configuration.
5. **Less, but better** (Dieter Rams): The UI is minimal, restrained, and functional. Every element serves a purpose. Nothing decorative.
6. **Sweep-flexible**: The same physical setup works as a drum machine (circular) or a melodic sequencer (linear).
7. **Tolerant CV**: Objects of different sizes, shapes, and materials should work. Lighting changes shouldn't break detection.
8. **Rock-solid timing**: MIDI/OSC messages are scheduled via Web Audio clock lookahead.
9. **Self-contained**: No backend. The OSC relay is a tiny opt-in script. MIDI works with zero extra software.

## Non-Goals (v1)

- Built-in audio synthesis or sample playback
- Audio input / recording
- Multiple simultaneous cameras
- Custom sweep path editor (only presets)
- Mobile-native app (browser only)
- OCR or symbol recognition (only basic shape classification)

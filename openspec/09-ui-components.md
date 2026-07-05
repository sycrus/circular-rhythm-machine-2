# UI Components

## Overview

React component tree following Dieter Rams' principles: less but better. Honest, unobtrusive, functional. The palette is a first-class UI element, always visible or one gesture away. Controls are minimal — they appear when needed and fade when not.

## Component Tree

```
<App>
  <ErrorBoundary>
    {activeView === 'main' ?
      <MainView>
        <OverlayCanvas />         {/* Full-viewport canvas with palette overlay */}
        <ControlsBar>             {/* Bottom bar, auto-hides after 3s idle */}
          <BpmControl />
          <SweepModeSelector />
          <PlayPauseButton />
          <Space />
          <ClassifierModeToggle />
          <CalibrateButton />
          <MidiIndicator />       {/* Dot only — no text */}
          <OscIndicator />        {/* Dot only — no text */}
          <PaletteToggle />
          <ConfigToggle />
        </ControlsBar>
        <PalettePanel>            {/* Slide-up from bottom or right */}
          {/* 8×N grid of cells. Each cell = (track × label) → output */}
        </PalettePanel>
        <ConfigPanel>             {/* Slide-out from right */}
          <MidiSettings />
          <OscSettings />
          <ColorBucketEditor />
          <ShapeBucketEditor />
          <TrackSettings />
        </ConfigPanel>
      </MainView>
    :
      <CalibrationView>
        <CalibrationCanvas />
        <CalibrationControls />
      </CalibrationView>
    }
  </ErrorBoundary>
</App>
```

## Design Language — Dieter Rams Principles Applied

### Typography

- **Font**: Inter (screen), Helvetica (fallback), monospace for data (MIDI notes, numbers)
- **Weights**: Regular (400) for body, Medium (500) for labels, no bold
- **Sizes**: 11px (data, labels), 14px (body), 20px (BPM display), no decorative sizes
- **Case**: Sentence case for labels. Uppercase only for track labels ("T1", "T2")
- **Tracking**: Normal. No letter-spacing tricks.

### Color

- **Background**: #0D0D0D (near-black, not pure black)
- **Surface**: #1A1A1A (panels, cards)
- **Border**: #333333 (subtle, 1px)
- **Text primary**: #FFFFFF
- **Text secondary**: #888888
- **Text tertiary**: #555555 (disabled, hints)
- **Accent**: Functional only — track colors (8 distinct hues), classifier label colors
- **Error**: #CC4444 (not pure red — restrained)
- **Success**: #44AA66 (not pure green)

No gradients. No shadows. No blur. Color exists only to convey information.

### Spacing

Grid based on 4px:
- **4px**: Tight gap (between related controls)
- **8px**: Standard gap (between control groups)
- **16px**: Section gap
- **24px**: Panel padding
- **48px**: Palette cell size

### Shape

- **Border radius**: 0px (buttons, panels) or 2px (small elements, cells). Never rounded.
- **Borders**: 1px solid, never thicker.
- **Icons**: 16×16px, stroke-based, weight 1.5px. No filled icons except the play/pause indicator.

### Motion

- **Transitions**: 150ms ease-out. Only opacity and transform (GPU-composited).
- **No** spring animations, bounces, or staggered reveals.
- Playhead movement is the only continuous animation — and it's in the canvas, not the DOM.

### Layout

- Controls sit at the bottom edge. 48px tall.
- Controls auto-hide after 3 seconds of no mouse/touch interaction. A thin 2px bar remains. Touch/mouse near the bottom brings them back.
- The palette slides up from the bottom or right edge. 300ms, no bounce.
- The config panel slides in from the right. 300ms.

## Palette Panel

The primary configuration interface. Not hidden in settings.

### Layout

```
┌─────────────────────────────────────────────────────┐
│  PALETTE                                    [close] │
│                                                     │
│  Classifier:  Color  |  Shape  |  Color + Shape     │
│                                                     │
│         red    green   blue   yellow   white   dark │
│  T0  ┌─────┐ ┌─────┐ ┌─────┐ ┌─────┐ ┌─────┐ ┌──┐ │
│      │ C1  │ │     │ │ D1  │ │     │ │     │ │  │ │ │
│      │ (36)│ │  -  │ │(38) │ │  -  │ │  -  │ │ -│ │ │
│      └─────┘ └─────┘ └─────┘ └─────┘ └─────┘ └──┘ │
│  T1  ┌─────┐ ┌─────┐ ┌─────┐ ┌─────┐ ┌─────┐ ┌──┐ │
│      │ E1  │ │     │ │     │ │     │ │     │ │  │ │ │
│      │(40) │ │  -  │ │  -  │ │  -  │ │  -  │ │ -│ │ │
│      └─────┘ └─────┘ └─────┘ └─────┘ └─────┘ └──┘ │
│  ...                                                │
│  T7  ┌─────┐ ┌─────┐ ┌─────┐ ┌─────┐ ┌─────┐ ┌──┐ │
│      │     │ │     │ │     │ │     │ │     │ │  │ │ │
│      │  -  │ │  -  │ │  -  │ │  -  │ │  -  │ │ -│ │ │
│      └─────┘ └─────┘ └─────┘ └─────┘ └─────┘ └──┘ │
└─────────────────────────────────────────────────────┘
```

### Cell States

Each cell represents a (track, classifier label) mapping:

- **Configured**: Filled background (label color at 30%), track-colored border, MIDI note name centered. Example: `C2` centered in a blue-tinted box with track 3's border color.
- **Empty**: Dashed border, no fill, subtle dot in center. Invites: "put something here."
- **Highlighted**: On trigger, the cell flashes — background goes to 80% opacity, border brightens, then fades over 150ms.
- **Hovered**: Background slightly brighter. Shows full details: MIDI note number, channel, OSC address.

### Cell Interaction

Click a cell to open a minimal inline editor:

```
┌──────────────┐
│ Note: [C2 ▼] │  ← dropdown or type
│ Chan: [ 1 ▼] │
│ Vel:  [==●=] │  ← slider, current = 100
│ OSC: [/crm/  │
│       t0/red] │  ← text input
│              │
│   [clear]    │  ← remove mapping (makes cell empty)
└──────────────┘
```

Changes save immediately. No "Save" button. The cell updates in real-time.

### MIDI Learn

A "Learn" toggle at the top of the palette panel. When active:
- Click any cell to select it
- Press a key on your MIDI controller
- The cell automatically maps to that note + channel
- Learn stays active for the next cell (rapid mapping workflow)

### Printable View

A "Print" button exports the current palette as a clean, print-optimized view:
- White background, black text
- Color swatches as filled boxes with labels
- Track colors shown as small indicators
- MIDI note names and numbers
- OSC addresses
- Optimized for A4/Letter

## Controls Bar

### Layout

```
[BPM: 120] [Circ ▼] [▶]  ···  [Color|Shape] [◎] [MIDI·] [OSC·] [▣] [⚙]
```

48px tall. All elements vertically centered. Items spaced with 16px gaps.

### Auto-hide Behavior

- Visible for 3 seconds after last mouse move or touch
- Fades to 10% opacity (just a faint hint bar)
- Mouse within 80px of bottom edge → restores immediately
- Touch near bottom → restores
- Never hides while a panel (palette, config) is open

### Individual Controls

**BpmControl**: Large number "120" with small "BPM" label below. Click and drag up/down to adjust (±1 per 4px). Click to type exact value. No slider — too imprecise for BPM.

**SweepModeSelector**: Text label showing current mode: "Circular", "Horiz. →", "Horiz. ←", "Vert. ↓", "Vert. ↑". Click cycles or opens a small popup.

**PlayPauseButton**: Simple triangle (▶) or two bars (⏸). No circle around it. Just the icon. Changes instantly.

**ClassifierModeToggle**: Three-state toggle: "Color" | "Shape" | "Both". Segmented control, not a dropdown — all options visible.

**CalibrateButton**: Crosshair icon (◎). Subtle. Shows a dot badge if calibration exists.

**MidiIndicator**: 6px dot. Green (connected), yellow (no device), gray (unavailable). Click opens MIDI settings in config panel.

**OscIndicator**: Same dot pattern. Click opens OSC settings.

**PaletteToggle**: Grid icon (▣). Toggles the palette panel. Active state when palette is open.

**ConfigToggle**: Gear icon (⚙). Toggles the config panel.

## Config Panel

Slides in from right edge. 320px wide. Sections:

### MIDI Settings
- Output device dropdown
- Gate time slider (50–500ms)
- "All Notes Off" (panic) button

### OSC Settings
- Enable toggle
- Relay host:port inputs
- Target host:port inputs
- Connection status

### Color Bucket Editor
- List of color buckets, each with:
  - Enable toggle
  - Color name (editable)
  - HSV range display (compact: "H:0–15 S:30–100 V:30–100")
  - Sample button (click, then click object in camera)
  - Expand for individual sliders

### Shape Bucket Editor
- List of shape buckets:
  - Enable toggle
  - Shape name
  - Circularity/rectangularity range sliders
  - Vertex count range

### Track Settings
- Per track (8 rows):
  - Mute toggle
  - Label (editable: "Track 1 — Kick")
  - Active labels (which classifier labels are enabled for this track)

## States

| State | Visual |
|-------|--------|
| **Loading** | Thin progress indicator (not a spinner). 2px line animating across the top of the canvas. |
| **Empty** | Text only. No icons, no illustrations. "No camera connected." "Calibrate to begin." "No objects detected." |
| **Error** | Red-tinted text (not a banner, not a toast). "Camera access denied. Check browser permissions." |
| **Active** | Normal |
| **Disabled** | Reduced opacity (40%), no interaction |

### Key States Messaging

- **No camera**: "Connect a camera." (5 words)
- **Camera denied**: "Camera access denied. Check permissions and reload." (7 words)
- **No calibration**: "Calibrate." with a subtle arrow pointing to the calibrate button. (1 word)
- **No MIDI device**: MIDI dot is yellow. Tooltip: "No MIDI output."
- **MIDI unsupported**: MIDI dot is gray. Tooltip: "Web MIDI not available."
- **OSC relay down**: OSC dot is red. Tooltip: "Relay not reachable. Run node osc-relay.js."
- **No objects**: "Place objects on the surface." Only shows after 5s of calibration + camera + zero detections.

## Accessibility

- All interactive elements have aria-labels
- Palette cells: `aria-label="Track 0, Red: MIDI note C2 (36), Channel 1"`
- Empty palette cells: `aria-label="Track 0, Red: unassigned. Click to configure."`
- BPM: aria-live region
- Play/pause: `aria-label="Play"` / `aria-label="Pause"`
- Keyboard: full Tab order, Space/Enter to activate, Escape to close panels
- Focus rings: 1px white outline, 2px offset. Always visible when keyboard-navigating.

## Responsive

- Desktop (≥1024px): Full layout. Palette on right side. Config panel slides from right.
- Tablet (768–1023px): Palette on bottom. Config panel narrower (280px).
- Mobile (<768px): Controls bar reduced to 40px. Palette and config as full-screen overlays. BPM drag replaced with tap-to-type.

## Test Scenarios

1. Palette renders correct grid for current classifier mode
2. Empty cells show dashed border
3. Clicking empty cell opens inline editor
4. Configuring a note updates the cell display immediately
5. Trigger on (T2, 'red') highlights the (T2, 'red') palette cell
6. MIDI learn: selecting cell + pressing MIDI key sets the mapping
7. Controls auto-hide after 3s idle
8. Mouse near bottom restores controls
9. Classifier mode switch updates palette columns
10. Print view renders clean palette
11. All empty/error states render compact messages
12. Keyboard navigation: Tab through all controls, Enter to activate

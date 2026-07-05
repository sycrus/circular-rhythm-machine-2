# Design System — Dieter Rams Principles

## Philosophy

> "Less, but better." — Dieter Rams

The interface should be so simple that it disappears. Every element must justify its existence. Decoration is error. The most important thing on screen is the camera feed and the objects in it — everything else is supporting information, rendered as quietly as possible.

## Ten Principles, Applied

### 1. Good design is innovative
The physical sequencer concept IS the innovation. The UI must not compete with it. The interface recedes; the physical objects advance.

### 2. Good design makes a product useful
Every pixel on screen serves the core task: placing objects → hearing sound. The palette shows you what maps to what. The playhead shows you when. Nothing else.

### 3. Good design is aesthetic
Beauty arises from clarity, proportion, and restraint — not decoration. A well-set line of 11px Inter Regular can be beautiful.

### 4. Good design makes a product understandable
The palette IS the mental model. (track × label) → output. A grid. Empty boxes invite: "configure me." No mystery.

### 5. Good design is unobtrusive
Controls auto-hide. Panels slide away. The camera feed fills the screen. The interface is a tool — it serves, it doesn't demand.

### 6. Good design is honest
The CV shows you what it sees. If it classifies your square as a circle, you see a circle rendered on screen. The system doesn't pretend to be more accurate than it is.

### 7. Good design is long-lasting
No trends. No rounded corners, gradients, shadows, or blur effects. These date quickly. Straight lines, flat surfaces, system fonts — they looked good 20 years ago and will look good in 20 years.

### 8. Good design is thorough down to the last detail
1px borders. 4px grid. Consistent 150ms transitions. Every spacing value is a multiple of 4. Nothing is "close enough."

### 9. Good design is environmentally friendly
The UI is minimal DOM. No heavy animation libraries. Canvas rendering is efficient. The app works on modest hardware.

### 10. Good design is as little design as possible
Delete before you add. A control that's only used once per session doesn't deserve a permanent button. An explanation that takes two sentences should take one. Then zero.

## Visual Specification

### Grid

All spacing is multiples of 4px. All typography uses a 4px baseline grid.

```
4px   — minimum gap, icon padding
8px   — control gap, inline spacing
12px  — group internal padding
16px  — section gap, panel padding (horizontal)
20px  — panel padding (vertical)
24px  — section padding
48px  — palette cell, controls bar height
```

### Typographic Scale

```
10px  — micro labels, tooltips
11px  — data (MIDI notes, coordinates), palette cells
12px  — body text, control labels
14px  — section headers
20px  — BPM display
```

Font stack: `'Inter', 'Helvetica Neue', 'Helvetica', 'Arial', sans-serif`
Monospace stack: `'JetBrains Mono', 'SF Mono', 'Menlo', 'Consolas', monospace`

### Color Tokens

```css
--bg-primary: #0D0D0D;
--bg-secondary: #1A1A1A;
--bg-tertiary: #242424;
--border-primary: #333333;
--border-secondary: #222222;
--text-primary: #FFFFFF;
--text-secondary: #888888;
--text-tertiary: #555555;
--accent-error: #CC4444;
--accent-success: #44AA66;
--accent-warning: #CCAA44;
--accent-info: #4488CC;
```

Track colors (8 distinct, high contrast against dark bg):

```
Track 0: #FF6B6B  (warm red)
Track 1: #FFD93D  (yellow)
Track 2: #6BCB77  (green)
Track 3: #4D96FF  (blue)
Track 4: #FF922B  (orange)
Track 5: #845EF7  (violet)
Track 6: #20C997  (teal)
Track 7: #F06595  (pink)
```

Classifier label colors (mapped automatically):

```
Labels get assigned a color from the palette sequentially.
Same label always gets same color within a session.
```

### Component Anatomy

**Button** (text action):
```
padding: 4px 8px
height: 32px
border: 1px solid --border-primary
background: transparent
color: --text-primary
font: 12px Inter Regular
border-radius: 0
```

**Button** (icon):
```
width: 32px
height: 32px
border: none
background: transparent
color: --text-secondary
display: grid; place-items: center
```

**Toggle** (segmented):
```
height: 28px
border: 1px solid --border-primary
background: --bg-secondary
Each segment: padding 4px 12px, font 11px
Active segment: background --bg-tertiary, color --text-primary
Inactive segment: color --text-secondary
No border-radius. Flat.
```

**Panel** (slide-out):
```
width: 320px (config) or auto (palette)
background: --bg-secondary
border-left: 1px solid --border-primary
padding: 20px
```

**Slider** (continuous):
```
height: 24px
track: 2px, --border-primary
thumb: 12px circle, --text-primary, 1px border --border-secondary
No fill on the active side. Minimal.
```

**Input** (text):
```
height: 32px
border: 1px solid --border-primary
background: --bg-primary
color: --text-primary
font: 12px Inter Regular
padding: 0 8px
border-radius: 0
```

### Iconography

16×16px viewbox. Stroke width 1.5px. `round` linecap, `round` linejoin. No fills except for solid indicators (play, record).

```
play:     triangle (filled)
pause:    two vertical bars
stop:     square (filled)
calibrate: crosshair ( + )
config:   three horizontal lines, decreasing length
palette:  2×2 grid of squares
sweep:    circle with arrow arc
midi:     5-pin DIN connector (simplified)
osc:      radio wave arcs
mute:     speaker with X
close:    X (two diagonal lines)
```

### Motion Tokens

```
--duration-fast: 100ms    (hover, focus)
--duration-normal: 150ms  (toggle, show/hide, flash)
--duration-slow: 300ms    (panel slide, mode transition)
--easing: ease-out        (all transitions)
```

Only `opacity` and `transform` are animated. Never animate `width`, `height`, `color`, or layout-affecting properties.

## Empty State Design

Empty states are not illustrations. They are not "empty state" components with icons and paragraphs. They are a single line of text in `--text-tertiary`, placed where the content would be.

```
"No camera connected."
"Calibrate to begin."
"No objects detected."
"No mappings configured."
```

The palette's empty cells (dashed borders) are the primary "empty state" pattern. They don't say "empty" — they show the shape of what could be there.

## Print Stylesheet

The printable palette view uses:
- White background (#FFF)
- Black text (#000) for note names
- Thin borders (#CCC) for cell outlines
- Color swatches as 8×8mm filled squares
- Track labels left-aligned
- Font: Helvetica, 8pt for data, 10pt for headers
- Page: A4 or Letter, landscape orientation

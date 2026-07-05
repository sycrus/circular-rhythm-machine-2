# Canvas Renderer

## Overview

Renders the camera feed overlaid with sweep-mode-appropriate tracks, playhead, detected objects (rendered with shape and color feedback), trigger flashes, and a palette legend. Runs at 60fps via `requestAnimationFrame`.

## Render Config

```ts
interface RenderConfig {
  width: number;
  height: number;
  trackColors: string[];
  playheadColor: string;
  playheadWidth: number;
  triggerFlashDuration: number;   // ms, default 150
  palettePosition: 'right' | 'bottom' | 'hidden';
  paletteCellSize: number;        // px, default 48
  fontFamily: string;             // 'Inter' or 'Helvetica'
}
```

## Layer Order (bottom → top)

1. **Camera Feed** — scaled to fill canvas (cover, center-cropped)
2. **Track Overlay** — drawn per sweep mode
3. **Playhead** — moving element per sweep mode
4. **Detected Objects** — rendered per shape classification
5. **Trigger Flashes** — expanding outlines at trigger locations
6. **Palette Overlay** — grid legend of (track × label) → output
7. **Debug Overlay** — FPS, object count, raw metrics

## Object Rendering (Shape-Aware)

Objects are drawn differently based on their classified shape, giving immediate visual feedback:

```
for each obj in detectedObjects:
  if obj.trackIndex === null: continue

  x = obj.centroidX * canvasWidth
  y = obj.centroidY * canvasHeight
  size = 6 + obj.confidence * 4  // base radius

  // Track color = stroke
  strokeColor = trackColors[obj.trackIndex]

  // Classifier label = fill
  // Use a consistent color for the label (same as in palette)
  fillColor = getLabelColor(obj.classifierLabel)

  switch obj.shapeLabel:
    'circle':
      ctx.beginPath()
      ctx.arc(x, y, size, 0, TWO_PI)
      ctx.fillStyle = fillColor @ 70%
      ctx.fill()
      ctx.strokeStyle = strokeColor
      ctx.lineWidth = 2
      ctx.stroke()

    'rectangle':
      // Draw axis-aligned rect centered on centroid
      ctx.fillStyle = fillColor @ 70%
      ctx.fillRect(x - size, y - size, size * 2, size * 2)
      ctx.strokeStyle = strokeColor
      ctx.lineWidth = 2
      ctx.strokeRect(x - size, y - size, size * 2, size * 2)

    'triangle':
      ctx.beginPath()
      ctx.moveTo(x, y - size)
      ctx.lineTo(x + size * 0.87, y + size * 0.5)
      ctx.lineTo(x - size * 0.87, y + size * 0.5)
      ctx.closePath()
      ctx.fillStyle = fillColor @ 70%
      ctx.fill()
      ctx.strokeStyle = strokeColor
      ctx.lineWidth = 2
      ctx.stroke()

    'irregular':
      // Draw a diamond
      ctx.beginPath()
      ctx.moveTo(x, y - size)
      ctx.lineTo(x + size, y)
      ctx.lineTo(x, y + size)
      ctx.lineTo(x - size, y)
      ctx.closePath()
      ctx.fillStyle = fillColor @ 50%
      ctx.fill()
      ctx.strokeStyle = strokeColor
      ctx.lineWidth = 1.5
      ctx.stroke()
```

The rendered shape gives the user immediate confirmation: "the CV sees this as a triangle." Fill color matches the palette cell. Stroke color matches the track.

## Palette Overlay

A semi-transparent grid drawn in the corner of the canvas (or as a vertical strip). This is the on-screen legend.

```
PALETTE MARGIN = 16px
CELL SIZE = config.paletteCellSize (default 48px)
CELL GAP = 4px

// Background
ctx.fillStyle = 'rgba(0, 0, 0, 0.75)'
roundedRect(ctx, px, py, gridWidth, gridHeight, 4)
ctx.fill()

// Header row: classifier labels
for each active label L:
  draw label name (e.g., "red-circle") in 10px font

// Rows: tracks 0–7
for each track T (0–7):
  // Row header: track number + color swatch
  draw small swatch (track color) + "T0"

  // Cells: each active label
  for each active label L:
    cellX, cellY = grid position

    mapping = getMapping(T, L)
    if mapping exists:
      // Filled cell
      ctx.fillStyle = getLabelColor(L) @ 60%
      roundedRect(ctx, cellX, cellY, CELL SIZE, CELL SIZE, 2)
      ctx.fill()
      ctx.strokeStyle = trackColors[T]
      ctx.lineWidth = 1
      ctx.stroke()

      // MIDI note name (e.g., "C2")
      ctx.fillStyle = '#fff'
      ctx.font = '11px Inter, Helvetica, sans-serif'
      ctx.textAlign = 'center'
      ctx.fillText(midiNoteToName(mapping.midiNote), cellX + CELL_SIZE/2, cellY + CELL_SIZE/2 + 4)
    else:
      // Empty cell — dashed outline
      ctx.strokeStyle = 'rgba(255,255,255,0.25)'
      ctx.lineWidth = 1
      ctx.setLineDash([3, 3])
      roundedRect(ctx, cellX, cellY, CELL SIZE, CELL SIZE, 2)
      ctx.stroke()
      ctx.setLineDash([])  // reset
```

### Palette Layout

- **Right side** (default): Vertical strip on the right edge. Tracks as rows, labels as columns. Fits well with 16:9 screens.
- **Bottom**: Horizontal strip below the camera view. Better for ultrawide or when the canvas is letterboxed.
- **Hidden**: Toggleable. User can hide the palette to maximize camera view.

### Highlighting

When a trigger fires on (track T, label L), briefly highlight the corresponding palette cell — bright border, white background flash, then decay. This connects the visual trigger on the object with its entry in the legend.

## Trigger Flash (Updated)

Flash uses the object's rendered shape (circle expands, rect expands, etc.):

```
for each flash:
  elapsed = now - flash.startTime
  if elapsed > triggerFlashDuration: remove
  alpha = 1 - (elapsed / triggerFlashDuration)
  size = baseSize + (1 - alpha) * baseSize * 2  // grows 1→3x

  // Draw same shape as the object, but outline-only, brighter
  drawShape(flash.shapeLabel, flash.x, flash.y, size)
  ctx.strokeStyle = getLabelColor(flash.classifierLabel) @ alpha
  ctx.lineWidth = 3
  ctx.stroke()
```

## Debug Overlay

Adds to the existing debug info:
- Per-object: shape metrics (circularity, rectangularity, vertex count)
- Classifier mode
- Per-object label on hover (show raw classification)

## Edge Cases

- **No palette configured**: All palette cells are empty (dashed outlines). The grid still renders — it invites configuration.
- **Many labels** (color+shape mode, 6 colors × 4 shapes = 24 labels): Grid scrolls or paginates. Only show labels that have at least one configured mapping.
- **Palette too large for screen**: Labels with no mappings are hidden to reduce grid width. Minimum cell size enforced.
- **Shape misclassification**: The rendered shape on screen is what the CV classified it as, not what it "really" is. This is honest feedback — user sees when CV is wrong.

## Test Scenarios

1. Circular object renders as a filled circle
2. Rectangular object renders as a filled rectangle
3. Triangular object renders as a filled triangle
4. Object fill color matches its classifier label color
5. Object stroke color matches its track color
6. Palette grid draws with correct track rows and label columns
7. Empty palette cell shows dashed outline
8. Configured palette cell shows MIDI note name
9. Trigger flash uses object's shape
10. Palette cell highlights on trigger
11. Palette hidden when config says hidden
12. Shape renders correctly at small and large sizes

# LEF/DEF Viewer (Web Studio)

A pure static, client-side **LEF / DEF / Tech / DRC** EDA layout viewer rewritten with **React + Vite + TypeScript + Tailwind CSS**, inspired by [xinpian-tech/lefdef-viewer](https://github.com/xinpian-tech/lefdef-viewer) with full upstream parity plus all roadmap features implemented.

**Live Demo**: [https://xinpian-tech.github.io/lefdef-web-viewer/](https://xinpian-tech.github.io/lefdef-web-viewer/)

## Highlights

- **Pure Static Browser App (Drag & Drop)**: Drop `.lef`, `.tlef`, `.def`, `.lyp`, `.tf`, `.layermap`, `.tech.json`, `.rpt`, `.lyrdb`, or `.drc.json` files directly into the browser — zero backend or file upload required.
- **Decoupled Modular Packages**:
  - `@lefdef/core` (`packages/core`) — Data structures, 8-way DEF orientation math, bus grouping/compression, `FlatSpatialGrid` index, layer themes & PDK presets.
  - `@lefdef/parser` (`packages/parser`) — Quote-aware preprocessor, LEF 5.8 (Technology + Macro), complete DEF 5.8 (`UNITS`, `DIEAREA`, `ROW`/`ROWS`, `TRACKS`, `GCELLGRID`, `VIAS` + `VIARULE`, `COMPONENTS`, `PINS`, `SPECIALNETS`, `NETS`, `BLOCKAGES`, `REGIONS`, `GROUPS`, `NONDEFAULTRULES`), KLayout `.lyp`, `.tf`, `.layermap`, and DRC report parsers.
  - `@lefdef/drc` (`packages/drc`) — Built-in spatial-grid DRC engine checking Min Width, Min Spacing, Net Short, Min Area, Component Overlap, Out of Die, Missing Macro, Unplaced Component, and Off-Grid.
  - `@lefdef/exporters` (`packages/exporters`) — Vector SVG, High-DPI PNG (1x/2x/4x), LEF CSV, Pinlist CSV/ZIP, Verilog Stub (`.v`), and Liberty Stub (`.lib`) with Enhanced Voltage Configuration.
  - `@lefdef/renderer` (`packages/renderer`) — High-FPS Canvas2D viewport with dirty-flag `requestAnimationFrame` loop, Z-ordered layer style batching, 3-tier LOD, screen-space label collision culling, minimap, and precision snap measurement tools (`Ruler`, `Area`).
- **Off-Main-Thread Performance**: Web Worker parsing & DRC execution, `FlatSpatialGrid` culling, and a built-in **25,000-cell stress benchmark**.

## Nix Flake Quickstart

```bash
# Enter reproducible dev shell (Node.js, esbuild, python3, Chromium)
nix develop

# Build static bundle (runs Vitest checkPhase + TypeScript + Vite build)
nix build

# Serve the built static site locally
nix run
```

## Local Development (npm)

```bash
npm install
npm run dev        # Start Vite dev server
npm run test       # Run Vitest unit & performance test suites
npm run build      # Typecheck + build static output into dist/
```

## Keyboard Shortcuts

- `V`: Select / Pan tool
- `Z`: Rubber-band Box Zoom tool
- `M`: Distance Ruler (`Shift` locks orthogonal axis)
- `A`: Area / Bounding-Box Measure
- `S`: Toggle precision Snap (`Vertex`, `Pin Center`, `Edge`)
- `F`: Fit layout to view
- `Esc`: Cancel active measurement / return to Select tool

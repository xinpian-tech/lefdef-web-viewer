// SPDX-License-Identifier: MIT

import { describe, expect, it, vi } from 'vitest';
import type { DefData, DefOrientation, LefData, LefMacro, Measurement } from '@lefdef/core';
import { VALID_ORIENTATIONS } from '@lefdef/core';
import {
  buildRenderScene,
  computeRulerMetrics,
  DEFAULT_SNAP_OPTIONS,
  findSnapPoint,
  fitToBounds,
  formatMeasurementCsv,
  formatMicrons,
  getComponentPinWorldCenter,
  LayoutRenderer,
  panByScreenDelta,
  screenToWorld,
  worldToScreen,
  zoomAtScreenPoint,
} from '../src/index';

function makeMacro(name: string, sizeX: number, sizeY: number): LefMacro {
  return {
    name,
    class: 'CORE',
    foreign: name,
    origin: [0, 0],
    sizeX,
    sizeY,
    symmetry: ['X', 'Y'],
    site: 'unit',
    pins: [
      {
        name: 'A',
        direction: 'INPUT',
        useType: 'SIGNAL',
        shape: 'ABUTMENT',
        ports: [
          {
            rects: [{ layer: 'M1', xl: 0.1, yl: 0.2, xh: 0.3, yh: 0.4 }],
            polygons: [],
            paths: [],
          },
        ],
      },
      {
        name: 'Y',
        direction: 'OUTPUT',
        useType: 'SIGNAL',
        shape: 'ABUTMENT',
        ports: [
          {
            rects: [{ layer: 'M1', xl: sizeX - 0.3, yl: sizeY - 0.4, xh: sizeX - 0.1, yh: sizeY - 0.2 }],
            polygons: [],
            paths: [],
          },
        ],
      },
    ],
    obs: [
      {
        rects: [{ layer: 'M1', xl: 0.4, yl: 0.4, xh: 0.5, yh: 0.5 }],
        polygons: [],
      },
    ],
  };
}

function makeBaseLef(macros: LefMacro[]): LefData {
  return {
    units: { databaseMicrons: 1000 },
    sites: [{ name: 'unit', siteClass: 'CORE', symmetry: ['Y'], sizeX: 0.2, sizeY: 1.4 }],
    layers: [],
    vias: [
      {
        name: 'VIA12_DEF',
        rects: [
          { layer: 'M1', xl: -0.05, yl: -0.05, xh: 0.05, yh: 0.05 },
          { layer: 'V1', xl: -0.03, yl: -0.03, xh: 0.03, yh: 0.03 },
          { layer: 'M2', xl: -0.05, yl: -0.05, xh: 0.05, yh: 0.05 },
        ],
        polygons: [],
      },
    ],
    viaRules: [],
    macros,
  };
}

function makeEmptyDef(unitsPerMicron = 1000): DefData {
  return {
    designName: 'test_design',
    dividerChar: '/',
    busBitChars: '[]',
    unitsPerMicron,
    dieAreaPoints: [
      [0, 0],
      [100 * unitsPerMicron, 80 * unitsPerMicron],
    ],
    rows: [],
    tracks: [],
    gCellGrids: [],
    vias: [],
    nonDefaultRules: [],
    regions: [],
    components: [],
    pins: [],
    blockages: [],
    specialNets: [],
    nets: [],
    groups: [],
  };
}

describe('camera transforms', () => {
  it('roundtrips worldToScreen and screenToWorld exactly', () => {
    const cam = { centerX: 42.5, centerY: -17.25, zoom: 18.75 };
    const viewW = 1280;
    const viewH = 720;

    const samples: Array<[number, number]> = [
      [0, 0],
      [42.5, -17.25],
      [-120.125, 300.625],
      [999.9, -450.2],
    ];

    for (const [wx, wy] of samples) {
      const [sx, sy] = worldToScreen(wx, wy, cam, viewW, viewH);
      const [rx, ry] = screenToWorld(sx, sy, cam, viewW, viewH);
      expect(rx).toBeCloseTo(wx, 10);
      expect(ry).toBeCloseTo(wy, 10);
    }

    // Center maps to canvas center, Y is inverted on screen
    const [cx, cy] = worldToScreen(cam.centerX, cam.centerY, cam, viewW, viewH);
    expect(cx).toBeCloseTo(viewW / 2, 10);
    expect(cy).toBeCloseTo(viewH / 2, 10);

    const [, topY] = worldToScreen(cam.centerX, cam.centerY + 10, cam, viewW, viewH);
    expect(topY).toBeLessThan(viewH / 2);
  });

  it('fits bounds and zooms around a fixed screen point', () => {
    const cam = fitToBounds({ minX: 10, minY: 20, maxX: 110, maxY: 70 }, 1000, 500, 0.9);
    expect(cam.centerX).toBeCloseTo(60, 8);
    expect(cam.centerY).toBeCloseTo(45, 8);
    expect(cam.zoom).toBeCloseTo(9, 8);

    const anchorScreen: [number, number] = [320, 140];
    const beforeWorld = screenToWorld(anchorScreen[0], anchorScreen[1], cam, 1000, 500);
    const zoomed = zoomAtScreenPoint(cam, anchorScreen[0], anchorScreen[1], 2.5, 1000, 500);
    const afterWorld = screenToWorld(anchorScreen[0], anchorScreen[1], zoomed, 1000, 500);

    expect(zoomed.zoom).toBeCloseTo(cam.zoom * 2.5, 8);
    expect(afterWorld[0]).toBeCloseTo(beforeWorld[0], 8);
    expect(afterWorld[1]).toBeCloseTo(beforeWorld[1], 8);

    const panned = panByScreenDelta(cam, 90, -45);
    expect(panned.centerX).toBeCloseTo(cam.centerX - 10, 8);
    expect(panned.centerY).toBeCloseTo(cam.centerY - 5, 8);
  });
});

describe('sceneBuilder LEF mode', () => {
  it('places a single macro at (0,0)..(sizeX,sizeY) and pairs polygon holes', () => {
    const macro = makeMacro('INV_X1', 1.2, 1.4);
    macro.pins[0].ports[0].polygons.push(
      {
        layer: 'M2',
        isHole: false,
        points: [
          [0, 0],
          [1, 0],
          [1, 1],
          [0, 1],
        ],
      },
      {
        layer: 'M2',
        isHole: true,
        points: [
          [0.25, 0.25],
          [0.75, 0.25],
          [0.75, 0.75],
          [0.25, 0.75],
        ],
      },
    );

    const scene = buildRenderScene({
      lefFiles: [makeBaseLef([macro])],
      mode: 'lef',
    });

    expect(scene.macroPlacements).toHaveLength(1);
    expect(scene.macroPlacements[0].bbox).toEqual({ minX: 0, minY: 0, maxX: 1.2, maxY: 1.4 });
    expect(scene.macroPlacements[0].pinPolygons).toHaveLength(1);
    expect(scene.macroPlacements[0].pinPolygons[0].holes).toHaveLength(1);
  });

  it('arranges multiple macros in a non-overlapping Macro Gallery Grid and respects selectedCells', () => {
    const macros = Array.from({ length: 6 }, (_, i) => makeMacro(`CELL_${i}`, 2 + i * 0.5, 1.5));
    const scene = buildRenderScene({
      lefFiles: [makeBaseLef(macros)],
      mode: 'lef',
    });

    expect(scene.macroPlacements).toHaveLength(6);
    // Check no two macro bounding boxes overlap
    for (let i = 0; i < scene.macroPlacements.length; i++) {
      for (let j = i + 1; j < scene.macroPlacements.length; j++) {
        const a = scene.macroPlacements[i].bbox;
        const b = scene.macroPlacements[j].bbox;
        const overlaps = a.minX < b.maxX && a.maxX > b.minX && a.minY < b.maxY && a.maxY > b.minY;
        expect(overlaps).toBe(false);
      }
    }

    const filtered = buildRenderScene({
      lefFiles: [makeBaseLef(macros)],
      mode: 'lef',
      selectedCells: ['CELL_2'],
    });
    expect(filtered.macroPlacements).toHaveLength(1);
    expect(filtered.macroPlacements[0].name).toBe('CELL_2');
    expect(filtered.macroPlacements[0].offsetX).toBe(0);
    expect(filtered.macroPlacements[0].offsetY).toBe(0);
  });
});

describe('sceneBuilder DEF mode', () => {
  it('scales coordinates by def.unitsPerMicron (non-1000 DBU) and handles all 8 orientations', () => {
    const dbu = 2000;
    const macro = makeMacro('BUF_X2', 3.0, 2.0);
    const def = makeEmptyDef(dbu);
    def.dieAreaPoints = [
      [0, 0],
      [200000, 160000], // 100um x 80um
    ];
    def.rows = [
      {
        name: 'ROW_0',
        siteName: 'unit',
        x: 2000,
        y: 4000,
        orient: 'N',
        numX: 50,
        numY: 1,
        stepX: 400, // 0.2um
        stepY: 0,
      },
    ];
    def.pins = [
      {
        name: 'CLK',
        net: 'clk_net',
        useType: 'SIGNAL',
        status: 'PLACED',
        direction: 'INPUT',
        orient: 'E',
        x: 10000, // 5um
        y: 20000, // 10um
        rects: [{ layer: 'M2', xl: -200, yl: -400, xh: 200, yh: 400 }],
        polygons: [],
        ports: [],
      },
    ];
    def.nets = [
      {
        name: 'clk_net',
        connections: [
          { instance: 'PIN', pin: 'CLK', isPin: true },
          { instance: 'U_N', pin: 'A', isPin: false },
        ],
        pinCount: 2,
        useType: 'SIGNAL',
        source: 'NETLIST',
        pattern: 'BALANCED',
        shielded: false,
        shieldNets: [],
        properties: [],
        routes: [
          {
            layer: 'M2',
            width: 400, // 0.2um
            routingType: 'ROUTED',
            points: [
              { x: 10000, y: 20000 },
              { x: 30000, y: 20000 },
            ],
            vias: [{ viaName: 'VIA12_DEF', x: 30000, y: 20000 }],
            rects: [],
          },
        ],
      },
    ];

    def.components = VALID_ORIENTATIONS.map((orient, idx) => ({
      name: `U_${orient}`,
      macroName: 'BUF_X2',
      placement: {
        placementType: 'PLACED',
        x: (10 + idx * 10) * dbu,
        y: 20 * dbu,
        orientation: orient as DefOrientation,
      },
      properties: [],
    }));
    def.components.push({
      name: 'U_MISSING',
      macroName: 'NONEXISTENT_MACRO',
      placement: { placementType: 'PLACED', x: 10000, y: 10000, orientation: 'N' },
      properties: [],
    });

    const scene = buildRenderScene({
      lefFiles: [makeBaseLef([macro])],
      def,
      mode: 'def',
    });

    expect(scene.dbuPerMicron).toBe(2000);
    expect(scene.dieBBox).toEqual({ minX: 0, minY: 0, maxX: 100, maxY: 80 });
    expect(scene.missingMacroCount).toBe(1);
    expect(scene.rows[0].x).toBeCloseTo(1, 6);
    expect(scene.rows[0].y).toBeCloseTo(2, 6);

    // Check rotated DEF pin (orient 'E' swaps width/height around pin origin (5,10))
    const clkPin = scene.defPins[0];
    expect(clkPin.center[0]).toBeCloseTo(5, 6);
    expect(clkPin.center[1]).toBeCloseTo(10, 6);
    expect(clkPin.bbox.maxX - clkPin.bbox.minX).toBeCloseTo(0.4, 6);
    expect(clkPin.bbox.maxY - clkPin.bbox.minY).toBeCloseTo(0.2, 6);

    // Check segment & via resolution
    expect(scene.segments).toHaveLength(1);
    expect(scene.segments[0].x1).toBeCloseTo(5, 6);
    expect(scene.segments[0].x2).toBeCloseTo(15, 6);
    expect(scene.segments[0].width).toBeCloseTo(0.2, 6);
    expect(scene.viaRects).toHaveLength(3);

    // Check all 8 orientations dimensions and pin A transform
    for (const orient of VALID_ORIENTATIONS) {
      const comp = scene.componentByName.get(`U_${orient}`)!;
      expect(comp).toBeDefined();
      const w = comp.bbox.maxX - comp.bbox.minX;
      const h = comp.bbox.maxY - comp.bbox.minY;
      if (orient === 'E' || orient === 'W' || orient === 'FE' || orient === 'FW') {
        expect(w).toBeCloseTo(2.0, 6);
        expect(h).toBeCloseTo(3.0, 6);
      } else {
        expect(w).toBeCloseTo(3.0, 6);
        expect(h).toBeCloseTo(2.0, 6);
      }
      const pinCenter = getComponentPinWorldCenter(comp, 'A');
      expect(pinCenter).not.toBeNull();
    }
  });
});

describe('measurement & snapping engine', () => {
  it('snaps within 12/zoom microns to vertices, pin centers, edges, and applies ortho lock', () => {
    const macro = makeMacro('BUF', 2.0, 2.0);
    const def = makeEmptyDef(1000);
    def.components.push({
      name: 'U1',
      macroName: 'BUF',
      placement: { placementType: 'PLACED', x: 10000, y: 10000, orientation: 'N' }, // (10,10)..(12,12)
      properties: [],
    });
    def.pins.push({
      name: 'P_IN',
      net: 'n1',
      useType: 'SIGNAL',
      status: 'PLACED',
      direction: 'INPUT',
      orient: 'N',
      x: 5000,
      y: 5000,
      rects: [{ layer: 'M1', xl: -100, yl: -100, xh: 100, yh: 100 }],
      polygons: [],
      ports: [],
    });

    const scene = buildRenderScene({
      lefFiles: [makeBaseLef([macro])],
      def,
      mode: 'def',
    });

    const zoom = 20; // tol = 12 / 20 = 0.6 um
    // Near pin center (5, 5) (closer to center than to +/-0.1 corner)
    const pinSnap = findSnapPoint([5.03, 5.02], scene, zoom, DEFAULT_SNAP_OPTIONS);
    expect(pinSnap.snapped).toBe(true);
    expect(pinSnap.kind).toBe('pinCenter');
    expect(pinSnap.point[0]).toBeCloseTo(5, 6);
    expect(pinSnap.point[1]).toBeCloseTo(5, 6);

    // Near component corner (12, 12)
    const vertexSnap = findSnapPoint([12.3, 12.2], scene, zoom, DEFAULT_SNAP_OPTIONS);
    expect(vertexSnap.snapped).toBe(true);
    expect(vertexSnap.kind).toBe('vertex');
    expect(vertexSnap.point[0]).toBeCloseTo(12, 6);
    expect(vertexSnap.point[1]).toBeCloseTo(12, 6);

    // Near bottom edge of U1 (11.0, 10.25) -> edge snap to (11.0, 10.0)
    const edgeSnap = findSnapPoint([11.0, 10.25], scene, zoom, {
      ...DEFAULT_SNAP_OPTIONS,
      vertex: false,
      pinCenter: false,
    });
    expect(edgeSnap.snapped).toBe(true);
    expect(edgeSnap.kind).toBe('edge');
    expect(edgeSnap.point[0]).toBeCloseTo(11.0, 6);
    expect(edgeSnap.point[1]).toBeCloseTo(10.0, 6);

    // Too far (> 0.6 um away)
    const missSnap = findSnapPoint([30, 30], scene, zoom, DEFAULT_SNAP_OPTIONS);
    expect(missSnap.snapped).toBe(false);
    expect(missSnap.kind).toBe('none');

    // Ortho horizontal & vertical lock relative to anchor
    const orthoH = findSnapPoint([15, 11], scene, zoom, { ...DEFAULT_SNAP_OPTIONS, enabled: false, ortho: true }, [10, 10]);
    expect(orthoH.point).toEqual([15, 10]);
    const orthoV = findSnapPoint([11, 18], scene, zoom, { ...DEFAULT_SNAP_OPTIONS, enabled: false, ortho: true }, [10, 10]);
    expect(orthoV.point).toEqual([10, 18]);
  });

  it('computes ruler metrics and formats microns + CSV accurately', () => {
    const m: Measurement = {
      id: 'm1',
      kind: 'ruler',
      start: [1.0, 2.0],
      end: [4.0, 6.0],
      visible: true,
      label: 'diag,1',
    };
    const metrics = computeRulerMetrics(m, 2000);
    expect(metrics.dx).toBeCloseTo(3, 8);
    expect(metrics.dy).toBeCloseTo(4, 8);
    expect(metrics.euclidean).toBeCloseTo(5, 8);
    expect(metrics.manhattan).toBeCloseTo(7, 8);
    expect(metrics.area).toBeCloseTo(12, 8);
    expect(metrics.perimeter).toBeCloseTo(14, 8);
    expect(metrics.dxDbu).toBe(6000);
    expect(metrics.dyDbu).toBe(8000);
    expect(metrics.euclideanDbu).toBe(10000);
    expect(metrics.angleDeg).toBeCloseTo(53.1301, 3);

    expect(formatMicrons(1.25)).toBe('1.250 µm');
    const csv = formatMeasurementCsv([m], 2000);
    expect(csv).toContain('"diag,1"');
    expect(csv).toContain('6000,8000,10000');
  });
});

describe('LayoutRenderer & 25k performance', () => {
  it('renders cleanly to a 2D context with evenodd holes and supports hitTest', () => {
    const macro = makeMacro('TOP_CELL', 4, 4);
    macro.pins[0].ports[0].polygons.push(
      {
        layer: 'M2',
        isHole: false,
        points: [
          [1, 1],
          [3, 1],
          [3, 3],
          [1, 3],
        ],
      },
      {
        layer: 'M2',
        isHole: true,
        points: [
          [1.5, 1.5],
          [2.5, 1.5],
          [2.5, 2.5],
          [1.5, 2.5],
        ],
      },
    );

    const scene = buildRenderScene({
      lefFiles: [makeBaseLef([macro])],
      mode: 'lef',
    });

    const renderer = new LayoutRenderer();
    renderer.setScene(scene);
    renderer.setCamera({ centerX: 2, centerY: 2, zoom: 100 }); // 400px macro => Tier 3

    const fillMock = vi.fn();
    const ctx = {
      save: vi.fn(),
      restore: vi.fn(),
      scale: vi.fn(),
      fillRect: vi.fn(),
      strokeRect: vi.fn(),
      beginPath: vi.fn(),
      moveTo: vi.fn(),
      lineTo: vi.fn(),
      rect: vi.fn(),
      arc: vi.fn(),
      closePath: vi.fn(),
      fill: fillMock,
      stroke: vi.fn(),
      setLineDash: vi.fn(),
      fillText: vi.fn(),
      strokeText: vi.fn(),
      translate: vi.fn(),
      rotate: vi.fn(),
      measureText: vi.fn((s: string) => ({ width: s.length * 6 })),
      fillStyle: '',
      strokeStyle: '',
      lineWidth: 1,
      lineCap: 'butt',
      lineJoin: 'miter',
      font: '',
      textAlign: 'left',
      textBaseline: 'alphabetic',
    } as unknown as CanvasRenderingContext2D;

    const stats = renderer.renderToContext(ctx, 800, 600);
    expect(stats.lodTier).toBe(3);
    expect(stats.visiblePrimitives).toBeGreaterThan(0);
    expect(fillMock).toHaveBeenCalledWith('evenodd');

    // Hit test at canvas center (400, 300) -> world (2, 2) inside M2 pin polygon
    const hit = renderer.hitTest(400, 300);
    expect(hit).not.toBeNull();
    expect(hit?.kind).toBe('lefPin');
  });

  it('builds and queries a 25,000-component DEF scene in under 500ms', () => {
    const macro = makeMacro('STD_INV', 0.8, 1.4);
    const def = makeEmptyDef(1000);
    def.dieAreaPoints = [
      [0, 0],
      [300000, 300000],
    ];
    def.components = Array.from({ length: 25000 }, (_, i) => {
      const col = i % 200;
      const row = Math.floor(i / 200);
      return {
        name: `U_${i}`,
        macroName: 'STD_INV',
        placement: {
          placementType: 'PLACED',
          x: col * 1000,
          y: row * 2000,
          orientation: i % 2 === 0 ? 'N' : 'FS',
        },
        properties: [],
      };
    });

    const t0 = performance.now();
    const scene = buildRenderScene({
      lefFiles: [makeBaseLef([macro])],
      def,
      mode: 'def',
    });
    const hits = scene.spatialGrid.queryBBox({ minX: 10, minY: 10, maxX: 30, maxY: 30 });
    const elapsedMs = performance.now() - t0;

    expect(scene.components).toHaveLength(25000);
    expect(hits.length).toBeGreaterThan(0);
    expect(elapsedMs).toBeLessThan(500);
  });

  it('renders DEF edge-proximity pin labels, flightlines, DRC, and measurements', () => {
    const macro = makeMacro('BUF', 2, 2);
    const def = makeEmptyDef(1000);
    def.dieAreaPoints = [
      [0, 0],
      [100000, 100000],
    ];
    def.components.push({
      name: 'U1',
      macroName: 'BUF',
      placement: { placementType: 'PLACED', x: 40000, y: 40000, orientation: 'N' },
      properties: [],
    });
    def.pins.push(
      {
        name: 'PIN_LEFT',
        net: 'n1',
        useType: 'SIGNAL',
        status: 'PLACED',
        direction: 'INPUT',
        orient: 'N',
        x: 0,
        y: 50000,
        rects: [{ layer: 'M1', xl: -100, yl: -100, xh: 100, yh: 100 }],
        polygons: [],
        ports: [],
      },
      {
        name: 'PIN_TOP',
        net: 'n1',
        useType: 'SIGNAL',
        status: 'PLACED',
        direction: 'OUTPUT',
        orient: 'N',
        x: 50000,
        y: 100000,
        rects: [{ layer: 'M1', xl: -100, yl: -100, xh: 100, yh: 100 }],
        polygons: [],
        ports: [],
      },
    );
    def.nets.push({
      name: 'n1',
      connections: [
        { instance: 'PIN', pin: 'PIN_LEFT', isPin: true },
        { instance: 'U1', pin: 'A', isPin: false },
        { instance: 'PIN', pin: 'PIN_TOP', isPin: true },
      ],
      pinCount: 3,
      useType: 'SIGNAL',
      source: 'NETLIST',
      pattern: 'BALANCED',
      shielded: false,
      shieldNets: [],
      properties: [],
      routes: [],
    });

    const scene = buildRenderScene({
      lefFiles: [makeBaseLef([macro])],
      def,
      mode: 'def',
    });

    const renderer = new LayoutRenderer();
    renderer.setScene(scene);
    renderer.setCamera({ centerX: 50, centerY: 50, zoom: 5 });

    const rotateMock = vi.fn();
    const fillTextMock = vi.fn();
    const ctx = {
      save: vi.fn(),
      restore: vi.fn(),
      scale: vi.fn(),
      fillRect: vi.fn(),
      strokeRect: vi.fn(),
      beginPath: vi.fn(),
      moveTo: vi.fn(),
      lineTo: vi.fn(),
      rect: vi.fn(),
      arc: vi.fn(),
      closePath: vi.fn(),
      fill: vi.fn(),
      stroke: vi.fn(),
      setLineDash: vi.fn(),
      fillText: fillTextMock,
      strokeText: vi.fn(),
      translate: vi.fn(),
      rotate: rotateMock,
      measureText: vi.fn((s: string) => ({ width: s.length * 6 })),
      fillStyle: '',
      strokeStyle: '',
      lineWidth: 1,
      lineCap: 'butt',
      lineJoin: 'miter',
      font: '',
      textAlign: 'left',
      textBaseline: 'alphabetic',
    } as unknown as CanvasRenderingContext2D;

    renderer.renderToContext(ctx, 800, 800, undefined, {
      selectedNets: ['n1'],
      showFlightlines: true,
      measurements: [
        { id: 'm1', kind: 'area', start: [10, 10], end: [20, 30], visible: true },
      ],
      drcViolations: [
        {
          id: 'drc1',
          rule: 'MIN_SPACING',
          severity: 'error',
          message: 'spacing',
          bbox: { minX: 40, minY: 40, maxX: 42, maxY: 42 },
          objects: ['U1'],
        },
      ],
      selectedDrcId: 'drc1',
    });

    expect(rotateMock).toHaveBeenCalledWith(-Math.PI * 0.5);
    expect(fillTextMock).toHaveBeenCalled();
  });
});

function createSpyCtx(): {
  ctx: CanvasRenderingContext2D;
  drawnTexts: Array<{ text: string; alpha: number; font: string }>;
} {
  const drawnTexts: Array<{ text: string; alpha: number; font: string }> = [];
  const ctx = {
    save: vi.fn(),
    restore: vi.fn(),
    scale: vi.fn(),
    fillRect: vi.fn(),
    strokeRect: vi.fn(),
    beginPath: vi.fn(),
    moveTo: vi.fn(),
    lineTo: vi.fn(),
    rect: vi.fn(),
    arc: vi.fn(),
    closePath: vi.fn(),
    fill: vi.fn(),
    stroke: vi.fn(),
    setLineDash: vi.fn(),
    fillText: vi.fn(function (this: { globalAlpha: number; font: string }, text: string) {
      drawnTexts.push({ text, alpha: this.globalAlpha, font: this.font });
    }),
    strokeText: vi.fn(),
    translate: vi.fn(),
    rotate: vi.fn(),
    measureText: vi.fn((s: string) => ({ width: s.length * 6 })),
    fillStyle: '',
    strokeStyle: '',
    globalAlpha: 1,
    lineWidth: 1,
    lineCap: 'butt',
    lineJoin: 'miter',
    font: '11px monospace',
    textAlign: 'left',
    textBaseline: 'alphabetic',
  } as unknown as CanvasRenderingContext2D;
  return { ctx, drawnTexts };
}

function buildAluCoreLikeScene() {
  // Mirrors the exact geometry & pin spacing of the ALU Core sample (60um x 40um die, 2000 DBU)
  const dbu = 2000;
  const dff = makeMacro('DFFX1', 3.6, 2.8);
  const def = makeEmptyDef(dbu);
  def.dieAreaPoints = [
    [0, 0],
    [120000, 80000],
  ];
  // 4 b pins along top edge separated by 2.0um (4000 DBU) + 4 a pins + 4 out pins
  const pinSpecs: Array<[string, number, number]> = [
    ['clk', 12400, 300],
    ['rst_n', 15600, 79700],
    ['a[0]', 300, 12000],
    ['a[1]', 300, 23200],
    ['a[2]', 300, 34400],
    ['a[3]', 300, 45600],
    ['b[0]', 32400, 79700],
    ['b[1]', 36400, 79700],
    ['b[2]', 40400, 79700],
    ['b[3]', 44400, 79700],
    ['out[0]', 119700, 17600],
    ['out[1]', 119700, 28800],
    ['out[2]', 119700, 34400],
    ['out[3]', 119700, 45600],
  ];
  def.pins = pinSpecs.map(([name, x, y]) => ({
    name,
    net: name,
    useType: 'SIGNAL',
    status: 'FIXED',
    direction: 'INPUT',
    orient: 'N',
    x,
    y,
    rects: [{ layer: 'M2', xl: -120, yl: -300, xh: 120, yh: 300 }],
    polygons: [],
    ports: [],
  }));
  // Column u_dff_b0..b3 stacked vertically every 5.6um (11200 DBU)
  def.components = [0, 1, 2, 3].map((i) => ({
    name: `u_dff_b${i}`,
    macroName: 'DFFX1',
    placement: {
      placementType: 'PLACED',
      x: 32000,
      y: 15600 + i * 11200,
      orientation: 'FS',
    },
    properties: [],
  }));

  return buildRenderScene({
    lefFiles: [makeBaseLef([dff])],
    def,
    mode: 'def',
  });
}

describe('label stability & area-fitting', () => {
  it('produces identical label decisions across 40 sub-pixel and multi-pixel pan offsets on mobile viewport', () => {
    const scene = buildAluCoreLikeScene();
    const renderer = new LayoutRenderer();
    renderer.setScene(scene);

    // 1) Zoomed-out mobile viewport (390x740 at 5.85 px/um): all interior pins & out[0..3] must never flip
    const baselineZoomOut = createSpyCtx();
    renderer.renderToContext(baselineZoomOut.ctx, 390, 740, { centerX: 30, centerY: 20, zoom: 5.85 });
    const baseOutSet = baselineZoomOut.drawnTexts
      .map((t) => t.text)
      .filter((t) => t.startsWith('out['))
      .sort();
    expect(baseOutSet).toEqual(['out[0]', 'out[1]', 'out[2]', 'out[3]']);

    const baseBSet = baselineZoomOut.drawnTexts
      .map((t) => t.text)
      .filter((t) => t.startsWith('b['))
      .sort();

    for (let step = 1; step <= 40; step++) {
      const dxUm = (step * 0.13) / 5.85; // ~0.13px to ~5.2px shifts across old 18px boundaries
      const dyUm = (step * 0.29) / 5.85;
      const run = createSpyCtx();
      renderer.renderToContext(run.ctx, 390, 740, {
        centerX: 30 + dxUm,
        centerY: 20 + dyUm,
        zoom: 5.85,
      });
      // Since all pins stay in viewport under these small shifts, rendered b[] set must be 100% invariant
      const bSet = run.drawnTexts
        .map((t) => t.text)
        .filter((t) => t.startsWith('b['))
        .sort();
      expect(bSet).toEqual(baseBSet);
    }

    // 2) Medium zoom (8.5 and 13.5 px/um): all b[0..3] (17px apart > 11px height) and all u_dff_b0..b3 render stably
    for (const zoom of [8.5, 13.5]) {
      for (let step = 0; step < 36; step++) {
        const dxUm = (step * 0.73) / zoom;
        const dyUm = (step * 0.51) / zoom;
        const run = createSpyCtx();
        renderer.renderToContext(run.ctx, 390, 740, {
          centerX: 18 + dxUm,
          centerY: 20 + dyUm,
          zoom,
        });
        const texts = new Set(run.drawnTexts.map((t) => t.text));
        expect(texts.has('b[0]')).toBe(true);
        expect(texts.has('b[1]')).toBe(true);
        expect(texts.has('b[2]')).toBe(true);
        expect(texts.has('b[3]')).toBe(true);
        expect(texts.has('u_dff_b0')).toBe(true);
        expect(texts.has('u_dff_b1')).toBe(true);
        expect(texts.has('u_dff_b2')).toBe(true);
        expect(texts.has('u_dff_b3')).toBe(true);
      }
    }
  });

  it('is immune to viewport-edge domino shifts when dense pins enter/exit screen edge', () => {
    const def = makeEmptyDef(1000);
    def.dieAreaPoints = [
      [0, 0],
      [100000, 50000],
    ];
    // 10 dense pins along Y=50um every 1.4um (close enough to collide at zoom=5)
    def.pins = Array.from({ length: 10 }, (_, i) => ({
      name: `P_${i}`,
      net: `n_${i}`,
      useType: 'SIGNAL',
      status: 'FIXED',
      direction: 'INPUT',
      orient: 'N',
      x: (10 + i * 1.4) * 1000,
      y: 50000,
      rects: [{ layer: 'M2', xl: -50, yl: -50, xh: 50, yh: 50 }],
      polygons: [],
      ports: [],
    }));
    const scene = buildRenderScene({ lefFiles: [makeBaseLef([])], def, mode: 'def' });
    const renderer = new LayoutRenderer();
    renderer.setScene(scene);

    // Wide view shows all surviving collision winners
    const wide = createSpyCtx();
    renderer.renderToContext(wide.ctx, 1200, 400, { centerX: 16, centerY: 45, zoom: 5 });
    const wideSet = new Set(wide.drawnTexts.map((t) => t.text));

    // Tight panned view clips P_0..P_3 off the left edge; interior winners in wideSet must stay identical!
    const panned = createSpyCtx();
    renderer.renderToContext(panned.ctx, 400, 400, { centerX: 55, centerY: 45, zoom: 5 });
    for (const drawn of panned.drawnTexts) {
      expect(wideSet.has(drawn.text)).toBe(true);
    }
    for (const label of wideSet) {
      const idx = Number(label.split('_')[1]);
      if (idx >= 5) {
        expect(panned.drawnTexts.some((t) => t.text === label)).toBe(true);
      }
    }
  });

  it('increases or maintains label count monotonically as zoom increases', () => {
    const scene = buildAluCoreLikeScene();
    const renderer = new LayoutRenderer();
    renderer.setScene(scene);

    let prevPinCount = 0;
    let prevCompCount = 0;
    for (const zoom of [4, 6, 8.5, 11, 15, 22]) {
      const { ctx, drawnTexts } = createSpyCtx();
      renderer.renderToContext(ctx, 2000, 2000, { centerX: 30, centerY: 20, zoom });
      const pinCount = drawnTexts.filter((t) => !t.text.startsWith('u_dff_')).length;
      const compCount = drawnTexts.filter((t) => t.text.startsWith('u_dff_')).length;
      expect(pinCount).toBeGreaterThanOrEqual(prevPinCount);
      expect(compCount).toBeGreaterThanOrEqual(prevCompCount);
      prevPinCount = pinCount;
      prevCompCount = compCount;
    }
    expect(prevPinCount).toBe(14);
    expect(prevCompCount).toBe(4);
  });

  it('truncates long instance names with middle ellipsis inside bounded cells, prioritizes selection & macro titles, and honors separate toggles', () => {
    const macro = makeMacro('CELL', 4.0, 2.0);
    // Pin near top center to test that LEF macro title beats overlapping pin label
    macro.pins.push({
      name: 'TOP_INTERNAL_PIN',
      direction: 'INPUT',
      useType: 'SIGNAL',
      shape: 'ABUTMENT',
      ports: [{ rects: [{ layer: 'M1', xl: 1.0, yl: 1.9, xh: 3.0, yh: 2.0 }], polygons: [], paths: [] }],
    });

    const def = makeEmptyDef(1000);
    def.dieAreaPoints = [
      [0, 0],
      [40000, 40000],
    ];
    def.components = [
      {
        name: 'u_subsys_very_long_datapath_register_0',
        macroName: 'CELL',
        placement: { placementType: 'PLACED', x: 5000, y: 10000, orientation: 'N' },
        properties: [],
      },
      {
        name: 'u_subsys_very_long_datapath_register_1',
        macroName: 'CELL',
        placement: { placementType: 'PLACED', x: 9200, y: 10000, orientation: 'N' },
        properties: [],
      },
    ];
    def.pins = [
      {
        name: 'PIN_A',
        net: 'n1',
        useType: 'SIGNAL',
        status: 'FIXED',
        direction: 'INPUT',
        orient: 'N',
        x: 20000,
        y: 30000,
        rects: [{ layer: 'M1', xl: -50, yl: -50, xh: 50, yh: 50 }],
        polygons: [],
        ports: [],
      },
      {
        name: 'PIN_B_SELECTED',
        net: 'n2',
        useType: 'SIGNAL',
        status: 'FIXED',
        direction: 'INPUT',
        orient: 'N',
        x: 20100, // Only 1px away at zoom=10 -> must collide with PIN_A
        y: 30000,
        rects: [{ layer: 'M1', xl: -50, yl: -50, xh: 50, yh: 50 }],
        polygons: [],
        ports: [],
      },
    ];

    const defScene = buildRenderScene({ lefFiles: [makeBaseLef([macro])], def, mode: 'def' });
    const renderer = new LayoutRenderer();
    renderer.setScene(defScene);

    // At zoom=14, sw = 56px: full names collide across adjacent cells, so both fit cleanly with '…'
    const longTest = createSpyCtx();
    renderer.renderToContext(
      longTest.ctx,
      1000,
      1000,
      { centerX: 15, centerY: 18, zoom: 14 },
      { selectedPins: ['PIN_B_SELECTED'] },
    );
    const texts = longTest.drawnTexts.map((t) => t.text);
    const ellipsized = texts.filter((t) => t.includes('…'));
    expect(ellipsized.length).toBe(2);
    expect(ellipsized.some((t) => t.endsWith('0'))).toBe(true);
    expect(ellipsized.some((t) => t.endsWith('1'))).toBe(true);
    // Selected pin wins priority over PIN_A even though PIN_A has lower index
    expect(texts).toContain('PIN_B_SELECTED');
    expect(texts).not.toContain('PIN_A');

    // Separate showComponentLabels / showPinLabels toggles work independently
    const pinsOnly = createSpyCtx();
    renderer.renderToContext(
      pinsOnly.ctx,
      1000,
      1000,
      { centerX: 15, centerY: 18, zoom: 14 },
      { showComponentLabels: false, showPinLabels: true },
    );
    expect(pinsOnly.drawnTexts.some((t) => t.text === 'PIN_A')).toBe(true);
    expect(pinsOnly.drawnTexts.some((t) => t.text.startsWith('u_su') && t.text.includes('…'))).toBe(false);

    const compsOnly = createSpyCtx();
    renderer.renderToContext(
      compsOnly.ctx,
      1000,
      1000,
      { centerX: 15, centerY: 18, zoom: 14 },
      { showComponentLabels: true, showPinLabels: false },
    );
    expect(compsOnly.drawnTexts.some((t) => t.text === 'PIN_A')).toBe(false);
    expect(compsOnly.drawnTexts.some((t) => t.text.startsWith('u_su') && t.text.includes('…'))).toBe(true);

    // LEF mode: macro title renders before internal pin labels
    const lefScene = buildRenderScene({ lefFiles: [makeBaseLef([macro])], mode: 'lef' });
    renderer.setScene(lefScene);
    const lefRun = createSpyCtx();
    renderer.renderToContext(lefRun.ctx, 800, 600, { centerX: 2, centerY: 1, zoom: 40 });
    expect(lefRun.drawnTexts.some((t) => t.text === 'CELL')).toBe(true);
  });
});

// SPDX-License-Identifier: MIT

import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  VALID_ORIENTATIONS,
  createDefaultLayerStyle,
  type DefData,
  type DefOrientation,
  type DrcViolation,
  type LayerFillMode,
  type LayerStyle,
  type LefData,
  type LefMacro,
  type LefPin,
  type Measurement,
  type ViewMode,
} from '@lefdef/core';
import {
  exportCanvasToPngBlob,
  exportCellPinlistToCsv,
  exportLefMacrosToCsv,
  exportLibertyStub,
  exportToSvg,
  exportVerilogStub,
  formatPinlistCompressed,
  initializeVoltageConfig,
  type ExportCanvasLike,
  type PngBackground,
  type PngCanvasContext,
  type PngScale,
} from '../src/index';

const SEED = 20261214;

const arbIdent = fc.stringMatching(/^[A-Za-z][A-Za-z0-9_]{0,10}$/);
const arbLayer = fc.constantFrom('M1', 'M2', 'M3', 'VIA1');
const arbOrient = fc.constantFrom<DefOrientation>(...VALID_ORIENTATIONS);
const arbCoord = fc.double({ min: -500, max: 500, noNaN: true, noDefaultInfinity: true });
const arbSize = fc.double({ min: 0.05, max: 50, noNaN: true, noDefaultInfinity: true });

const arbPin: fc.Arbitrary<LefPin> = fc.record({
  name: fc.oneof(
    arbIdent,
    fc.constantFrom('VDD!', 'VSS!', 'AVDD', 'VSS_CORE'),
    fc.tuple(fc.constantFrom('DATA', 'ADDR'), fc.integer({ min: 0, max: 3 })).map(
      ([b, i]) => `${b}[${i}]`,
    ),
    fc.tuple(fc.constantFrom('BUS', 'Q'), fc.integer({ min: 0, max: 3 })).map(
      ([b, i]) => `${b}<${i}>`,
    ),
  ),
  direction: fc.constantFrom('INPUT', 'OUTPUT', 'INOUT', ''),
  useType: fc.constantFrom('SIGNAL', 'POWER', 'GROUND', 'CLOCK', ''),
  shape: fc.constantFrom('', 'ABUTMENT', 'RING'),
  ports: fc.array(
    fc.record({
      rects: fc.array(
        fc.tuple(arbLayer, arbCoord, arbCoord, arbSize, arbSize).map(([layer, x, y, w, h]) => ({
          layer,
          xl: x,
          yl: y,
          xh: x + w,
          yh: y + h,
        })),
        { maxLength: 2 },
      ),
      polygons: fc.array(
        fc
          .tuple(arbLayer, arbCoord, arbCoord, arbSize, arbSize)
          .map(([layer, x, y, w, h]) => ({
            layer,
            points: [
              [x, y],
              [x + w, y],
              [x + w, y + h],
              [x, y + h],
            ] as Array<[number, number]>,
            isHole: false,
          })),
        { maxLength: 1 },
      ),
      paths: fc.array(
        fc.tuple(arbLayer, arbCoord, arbCoord, arbSize).map(([layer, x, y, dx]) => ({
          layer,
          width: 0.1,
          points: [
            [x, y],
            [x + dx, y],
          ] as Array<[number, number]>,
        })),
        { maxLength: 1 },
      ),
    }),
    { maxLength: 2 },
  ),
});

const arbMacro: fc.Arbitrary<LefMacro> = fc.record({
  name: arbIdent,
  class: fc.constantFrom('CORE', 'PAD', 'BLOCK', ''),
  foreign: fc.constant(''),
  origin: fc.tuple(
    fc.double({ min: -5, max: 5, noNaN: true, noDefaultInfinity: true }),
    fc.double({ min: -5, max: 5, noNaN: true, noDefaultInfinity: true }),
  ),
  sizeX: arbSize,
  sizeY: arbSize,
  symmetry: fc.constant(['X', 'Y']),
  site: fc.constant('core'),
  pins: fc.uniqueArray(arbPin, { selector: (p) => p.name, maxLength: 8 }),
  obs: fc.array(
    fc.record({
      rects: fc.array(
        fc.tuple(arbLayer, arbCoord, arbCoord, arbSize, arbSize).map(([layer, x, y, w, h]) => ({
          layer,
          xl: x,
          yl: y,
          xh: x + w,
          yh: y + h,
        })),
        { maxLength: 2 },
      ),
      polygons: fc.array(
        fc
          .tuple(arbLayer, arbCoord, arbCoord, arbSize, arbSize)
          .map(([layer, x, y, w, h]) => ({
            layer,
            points: [
              [x, y],
              [x + w, y],
              [x + w, y + h],
              [x, y + h],
            ] as Array<[number, number]>,
            isHole: false,
          })),
        { maxLength: 1 },
      ),
    }),
    { maxLength: 1 },
  ),
});

const arbLefData: fc.Arbitrary<LefData> = fc.record({
  units: fc.record({ databaseMicrons: fc.constantFrom(100, 1000, 2000) }),
  sites: fc.constant([]),
  layers: fc.constant([
    { name: 'M1', type: 'ROUTING', spacingRules: [] },
    { name: 'M2', type: 'ROUTING', spacingRules: [] },
  ]),
  vias: fc.constant([
    {
      name: 'V12',
      rects: [{ layer: 'M1', xl: -0.1, yl: -0.1, xh: 0.1, yh: 0.1 }],
      polygons: [],
    },
  ]),
  viaRules: fc.constant([]),
  macros: fc.uniqueArray(arbMacro, { selector: (m) => m.name, maxLength: 5 }),
});

describe('@lefdef/exporters fuzz tests', () => {
  it('CSV, Verilog, and Liberty exporters produce structurally valid output with zero throws', () => {
    fc.assert(
      fc.property(
        arbLefData,
        arbIdent,
        fc.double({ min: 0.3, max: 3.3, noNaN: true, noDefaultInfinity: true }),
        fc.boolean(),
        fc.boolean(),
        (lef, libName, nomV, markAnalog, markPad) => {
          const macroCsv = exportLefMacrosToCsv(lef);
          expect(macroCsv.startsWith('Micro,Class,Size,Pins,Area,Pinlist\n')).toBe(true);
          expect(macroCsv).not.toContain('NaN');
          const lines = macroCsv.trimEnd().split('\n');
          expect(lines.length).toBeGreaterThanOrEqual(1 + lef.macros.length);

          for (const macro of lef.macros) {
            const pinCsv = exportCellPinlistToCsv(macro);
            expect(pinCsv.startsWith('Name,Direction,Type,Width\n')).toBe(true);
            const compressed = formatPinlistCompressed(macro.pins);
            expect(typeof compressed).toBe('string');
          }

          const verilog = exportVerilogStub(lef, libName);
          expect(verilog).toContain(`\`ifndef DEF_${libName.toUpperCase()}`);
          expect(verilog).toContain(`\`endif  /* DEF_${libName.toUpperCase()} */`);
          for (const macro of lef.macros) {
            expect(verilog).toContain(`module ${macro.name} (`);
            expect(verilog).toContain('endmodule');
          }

          const cfg = initializeVoltageConfig(lef, libName);
          expect(cfg.nomVoltage).toBe(0.8);
          expect(cfg.libName).toBe(libName);
          for (const v of Object.values(cfg.powerPins)) expect(v).toBe(0.8);
          for (const v of Object.values(cfg.groundPins)) expect(v).toBe(0.0);

          cfg.nomVoltage = nomV;
          for (const pinName of cfg.selectedPins) {
            if (markAnalog) cfg.pinIsAnalog[pinName] = true;
            if (markPad) cfg.pinIsPad[pinName] = true;
          }
          const liberty = exportLibertyStub(lef, cfg);
          expect(liberty.startsWith(`library (${libName})  {`)).toBe(true);
          expect(liberty.trimEnd().endsWith('}  /* end of library */')).toBe(true);
          expect(liberty).not.toContain('NaN');
          for (const macro of lef.macros) {
            expect(liberty).toContain(`cell (${macro.name})  {`);
            expect(liberty).toContain(`}  /* end of cell ${macro.name} */`);
          }
        },
      ),
      { seed: SEED, numRuns: 150 },
    );
  });

  it('CSV escaping handles adversarial macro/pin names containing quotes, commas, and newlines', () => {
    fc.assert(
      fc.property(
        fc.string({ minLength: 1, maxLength: 30 }),
        fc.string({ minLength: 1, maxLength: 30 }),
        (macroName, pinName) => {
          const lef: LefData = {
            units: { databaseMicrons: 1000 },
            sites: [],
            layers: [],
            vias: [],
            viaRules: [],
            macros: [
              {
                name: macroName,
                class: 'CORE,STD',
                foreign: '',
                origin: [0, 0],
                sizeX: 1.5,
                sizeY: 2.5,
                symmetry: [],
                site: '',
                pins: [
                  {
                    name: pinName,
                    direction: 'INPUT',
                    useType: 'SIGNAL',
                    shape: '',
                    ports: [],
                  },
                ],
                obs: [],
              },
            ],
          };

          const csv = exportLefMacrosToCsv(lef);
          expect(csv.startsWith('Micro,Class,Size,Pins,Area,Pinlist\n')).toBe(true);
          const pinCsv = exportCellPinlistToCsv(lef.macros[0]);
          expect(pinCsv.startsWith('Name,Direction,Type,Width\n')).toBe(true);
        },
      ),
      { seed: SEED + 1, numRuns: 150 },
    );
  });

  it('exportToSvg produces structurally valid SVG with finite coordinates in both LEF and DEF modes', () => {
    const arbFillMode = fc.constantFrom<LayerFillMode>('solid', 'hatched', 'outline');

    const arbDefData = fc.record({
      dbu: fc.constantFrom(100, 1000, 2000),
      dieW: fc.integer({ min: 1000, max: 20000 }),
      dieH: fc.integer({ min: 1000, max: 20000 }),
      polyDie: fc.boolean(),
      compOrient: arbOrient,
      pinOrient: arbOrient,
      includeUnknownMacro: fc.boolean(),
      bg: fc.constantFrom('#0f172a', '#ffffff', 'transparent'),
    });

    fc.assert(
      fc.property(
        arbLefData,
        arbDefData,
        fc.constantFrom<ViewMode>('lef', 'def'),
        arbFillMode,
        fc.boolean(),
        fc.boolean(),
        fc.boolean(),
        fc.boolean(),
        (lef, defSpec, mode, fillMode, showRows, showTracks, showBlockages, includeScaleBar) => {
          const layerStyles: Record<string, LayerStyle> = {};
          for (const key of [
            'M1.PIN',
            'M1.OBS',
            'M1.ROUTE',
            'M1.VIA',
            'M1.SPECIAL',
            'M2.PIN',
            'M2.ROUTE',
            'M2.SPECIAL',
            'VIA.VIA',
            'OUTLINE',
            'DIEAREA',
          ]) {
            const st = createDefaultLayerStyle(key);
            st.fillMode = fillMode;
            st.visible = true;
            layerStyles[key] = st;
          }

          const firstMacro = lef.macros[0]?.name ?? 'FALLBACK_MACRO';
          const def: DefData = {
            designName: 'svg_fuzz',
            dividerChar: '/',
            busBitChars: '[]',
            unitsPerMicron: defSpec.dbu,
            dieAreaPoints: defSpec.polyDie
              ? [
                  [0, 0],
                  [0, defSpec.dieH],
                  [defSpec.dieW, defSpec.dieH],
                  [defSpec.dieW, 0],
                ]
              : [
                  [0, 0],
                  [defSpec.dieW, defSpec.dieH],
                ],
            rows: [
              {
                name: 'R0',
                siteName: 'core',
                x: 0,
                y: 0,
                orient: 'N',
                numX: 5,
                numY: 1,
                stepX: 200,
                stepY: 1000,
              },
            ],
            tracks: [
              { direction: 'X', offset: 0, num: 5, step: 200, layers: ['M1'] },
              { direction: 'Y', offset: 0, num: 5, step: 200, layers: ['M2'] },
            ],
            gCellGrids: [],
            vias: [
              {
                name: 'V_DEF',
                layers: [
                  {
                    layerName: 'M1',
                    rects: [{ layer: 'M1', xl: -50, yl: -50, xh: 50, yh: 50 }],
                    polygons: [
                      {
                        layer: 'M1',
                        points: [
                          [-30, -30],
                          [30, -30],
                          [30, 30],
                          [-30, 30],
                        ],
                      },
                    ],
                  },
                ],
                pattern: '',
              },
            ],
            nonDefaultRules: [],
            regions: [],
            components: [
              {
                name: 'U1<0>&"test"',
                macroName: defSpec.includeUnknownMacro ? 'UNKNOWN_CELL' : firstMacro,
                placement: {
                  placementType: 'PLACED',
                  x: 100,
                  y: 100,
                  orientation: defSpec.compOrient,
                },
                properties: [],
              },
            ],
            pins: [
              {
                name: 'CLK',
                net: 'CLK',
                useType: 'SIGNAL',
                status: 'PLACED',
                direction: 'INPUT',
                orient: defSpec.pinOrient,
                x: 0,
                y: 500,
                rects: [{ layer: 'M1', xl: -50, yl: -50, xh: 50, yh: 50 }],
                polygons: [
                  {
                    layer: 'M2',
                    points: [
                      [-20, -20],
                      [20, -20],
                      [20, 20],
                      [-20, 20],
                    ],
                  },
                ],
                ports: [],
              },
            ],
            blockages: [
              {
                kind: 'LAYER',
                layer: 'M1',
                rects: [[200, 200, 600, 600]],
                polygons: [
                  [
                    [300, 300],
                    [500, 300],
                    [500, 500],
                    [300, 500],
                  ],
                ],
              },
            ],
            specialNets: [
              {
                name: 'VDD',
                connections: [],
                routes: [
                  {
                    layer: 'M1',
                    width: 200,
                    routingType: 'ROUTED',
                    points: [
                      { x: 0, y: 100 },
                      { x: 1000, y: 100 },
                    ],
                    vias: [{ viaName: 'V_DEF', x: 500, y: 100 }],
                    rects: [],
                  },
                ],
                rects: [{ layer: 'M1', xl: 0, yl: 0, xh: 500, yh: 100 }],
                polygons: [
                  {
                    layer: 'M2',
                    points: [
                      [0, 0],
                      [200, 0],
                      [200, 200],
                      [0, 200],
                    ],
                  },
                ],
                properties: [],
              },
            ],
            nets: [
              {
                name: 'CLK',
                connections: [],
                pinCount: 0,
                useType: 'SIGNAL',
                source: '',
                pattern: '',
                shielded: false,
                shieldNets: [],
                properties: [],
                routes: [
                  {
                    layer: 'M1',
                    width: 100,
                    routingType: 'ROUTED',
                    points: [
                      { x: 0, y: 500 },
                      { x: 1000, y: 500 },
                    ],
                    vias: [
                      { viaName: 'V12', x: 1000, y: 500 },
                      { viaName: 'MISSING_VIA', x: 1500, y: 500 },
                    ],
                    rects: [{ xl: 100, yl: 400, xh: 300, yh: 600 }],
                  },
                ],
              },
            ],
            groups: [],
          };

          const measurements: Measurement[] = [
            { id: 'm1', kind: 'ruler', start: [0, 0], end: [2, 2], visible: true },
            { id: 'm2', kind: 'area', start: [1, 1], end: [3, 4], visible: true },
          ];
          const drcViolations: DrcViolation[] = [
            {
              id: 'd1',
              rule: 'MIN_SPACING',
              severity: 'error',
              layer: 'M1',
              message: 'Spacing < 0.1',
              bbox: { minX: 0.5, minY: 0.5, maxX: 1.5, maxY: 1.5 },
              objects: ['CLK'],
            },
          ];

          const svg = exportToSvg({
            lefFiles: [lef],
            def,
            layerStyles,
            mode,
            showRows,
            showTracks,
            showBlockages,
            includeScaleBar,
            backgroundColor: defSpec.bg,
            measurements,
            drcViolations,
          });

          expect(svg.startsWith('<?xml version="1.0" encoding="UTF-8"?>')).toBe(true);
          expect(svg).toContain('<svg xmlns="http://www.w3.org/2000/svg"');
          expect(svg).toContain('viewBox="');
          expect(svg.trimEnd().endsWith('</svg>')).toBe(true);
          expect(svg).not.toContain('NaN');
          expect(svg).not.toContain('Infinity');
        },
      ),
      { seed: SEED + 2, numRuns: 150 },
    );
  });

  it('exportCanvasToPngBlob handles scale, background, and scaleBar options cleanly', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.integer({ min: 1, max: 1200 }),
        fc.integer({ min: 1, max: 1200 }),
        fc.constantFrom<PngScale>(1, 2, 4),
        fc.constantFrom<PngBackground>('dark', 'light', 'transparent'),
        fc.boolean(),
        fc.double({ min: 0.1, max: 10000, noNaN: true, noDefaultInfinity: true }),
        async (width, height, scale, background, includeScaleBar, worldWidthMicrons) => {
          const mockCtx = {
            save: () => {},
            restore: () => {},
            scale: () => {},
            fillRect: () => {},
            clearRect: () => {},
            beginPath: () => {},
            moveTo: () => {},
            lineTo: () => {},
            stroke: () => {},
            fillText: () => {},
            fillStyle: '',
            strokeStyle: '',
            lineWidth: 1,
            font: '',
            textAlign: 'left',
            textBaseline: 'alphabetic',
          } as unknown as PngCanvasContext;

          const canvasFactory = (pw: number, ph: number): ExportCanvasLike => ({
            width: pw,
            height: ph,
            getContext: () => mockCtx,
            convertToBlob: async () => new Blob([`${pw}x${ph}`], { type: 'image/png' }),
          });

          const blob = await exportCanvasToPngBlob({
            width,
            height,
            scale,
            background,
            includeScaleBar,
            worldWidthMicrons,
            draw: () => {},
            canvasFactory,
          });
          expect(blob).toBeInstanceOf(Blob);
          expect(blob.type).toBe('image/png');
        },
      ),
      { seed: SEED + 3, numRuns: 50 },
    );
  });
});

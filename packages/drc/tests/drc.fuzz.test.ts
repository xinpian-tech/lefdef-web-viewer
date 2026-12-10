// SPDX-License-Identifier: MIT

import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  VALID_ORIENTATIONS,
  type BBox,
  type DefComponent,
  type DefData,
  type DefNet,
  type DefOrientation,
  type DefPin,
  type DefSpecialNet,
  type DefVia,
  type DrcViolation,
  type LefData,
  type LefMacro,
  type TechData,
  type TechLayerRule,
} from '@lefdef/core';
import { buildRuleDeck, resolveLayerRule, runDrc } from '../src/index';

const SEED = 20261213;

const arbOrient = fc.constantFrom<DefOrientation>(...VALID_ORIENTATIONS);
const arbLayer = fc.constantFrom('M1', 'M2', 'M3', 'VIA1');
const arbDbu = fc.constantFrom(10, 100, 1000, 10000, 1000000);

function assertValidViolations(violations: readonly DrcViolation[], maxViolations: number): void {
  expect(violations.length).toBeLessThanOrEqual(maxViolations);
  for (const v of violations) {
    const b: BBox = v.bbox;
    expect(Number.isFinite(b.minX)).toBe(true);
    expect(Number.isFinite(b.minY)).toBe(true);
    expect(Number.isFinite(b.maxX)).toBe(true);
    expect(Number.isFinite(b.maxY)).toBe(true);
    expect(b.minX).toBeLessThanOrEqual(b.maxX);
    expect(b.minY).toBeLessThanOrEqual(b.maxY);
    if (v.measured !== undefined) expect(Number.isFinite(v.measured)).toBe(true);
    if (v.required !== undefined) expect(Number.isFinite(v.required)).toBe(true);
  }
}

describe('@lefdef/drc fuzz tests', () => {
  it('runDrc never crashes and returns finite normalized violation bboxes over random/edge-case designs', () => {
    const arbMacro: fc.Arbitrary<LefMacro> = fc.record({
      name: fc.constantFrom('INVX1', 'BUF', 'NAND2'),
      class: fc.constant('CORE'),
      foreign: fc.constant(''),
      origin: fc.constant<[number, number]>([0, 0]),
      sizeX: fc.double({ min: 0.1, max: 10, noNaN: true, noDefaultInfinity: true }),
      sizeY: fc.double({ min: 0.1, max: 10, noNaN: true, noDefaultInfinity: true }),
      symmetry: fc.constant([]),
      site: fc.constant('core'),
      pins: fc.constant([]),
      obs: fc.constant([]),
    });

    const arbComp: fc.Arbitrary<DefComponent> = fc.record({
      name: fc.stringMatching(/^u_[a-z0-9]{1,6}$/),
      macroName: fc.constantFrom('INVX1', 'BUF', 'NAND2', 'MISSING_CELL'),
      placement: fc.option(
        fc.record({
          placementType: fc.constantFrom<'PLACED' | 'FIXED' | 'COVER' | 'UNPLACED'>(
            'PLACED',
            'FIXED',
            'COVER',
            'UNPLACED',
          ),
          x: fc.integer({ min: -50000, max: 50000 }),
          y: fc.integer({ min: -50000, max: 50000 }),
          orientation: arbOrient,
        }),
        { nil: undefined },
      ),
      properties: fc.constant([]),
    });

    const arbNet: fc.Arbitrary<DefNet> = fc.record({
      name: fc.stringMatching(/^n_[a-z0-9]{1,6}$/),
      connections: fc.constant([]),
      pinCount: fc.constant(0),
      useType: fc.constant('SIGNAL'),
      source: fc.constant(''),
      pattern: fc.constant(''),
      shielded: fc.constant(false),
      shieldNets: fc.constant([]),
      nonDefaultRule: fc.option(fc.constant('NDR_2W'), { nil: undefined }),
      properties: fc.constant([]),
      routes: fc.array(
        fc.record({
          layer: arbLayer,
          width: fc.integer({ min: 0, max: 2000 }),
          routingType: fc.constant('ROUTED'),
          points: fc.array(
            fc.record({
              x: fc.integer({ min: -20000, max: 20000 }),
              y: fc.integer({ min: -20000, max: 20000 }),
            }),
            { minLength: 1, maxLength: 4 },
          ),
          vias: fc.array(
            fc.record({
              viaName: fc.constantFrom('V1', 'V_DEF', 'MISSING_VIA'),
              x: fc.integer({ min: -20000, max: 20000 }),
              y: fc.integer({ min: -20000, max: 20000 }),
              orient: arbOrient,
              numX: fc.integer({ min: 1, max: 2 }),
              numY: fc.integer({ min: 1, max: 2 }),
              stepX: fc.integer({ min: 0, max: 500 }),
              stepY: fc.integer({ min: 0, max: 500 }),
            }),
            { maxLength: 2 },
          ),
          rects: fc.array(
            fc
              .tuple(
                fc.integer({ min: -10000, max: 10000 }),
                fc.integer({ min: -10000, max: 10000 }),
                fc.integer({ min: 10, max: 1000 }),
                fc.integer({ min: 10, max: 1000 }),
              )
              .map(([x, y, w, h]) => ({ xl: x, yl: y, xh: x + w, yh: y + h })),
            { maxLength: 2 },
          ),
        }),
        { maxLength: 3 },
      ),
    });

    const arbPin: fc.Arbitrary<DefPin> = fc.record({
      name: fc.stringMatching(/^p_[a-z0-9]{1,5}$/),
      net: fc.stringMatching(/^n_[a-z0-9]{1,5}$/),
      useType: fc.constant('SIGNAL'),
      status: fc.constantFrom('PLACED', 'FIXED', 'UNPLACED'),
      direction: fc.constant('INPUT'),
      orient: arbOrient,
      x: fc.integer({ min: -20000, max: 20000 }),
      y: fc.integer({ min: -20000, max: 20000 }),
      rects: fc.array(
        fc.record({
          layer: arbLayer,
          xl: fc.constant(-50),
          yl: fc.constant(-50),
          xh: fc.constant(50),
          yh: fc.constant(50),
        }),
        { maxLength: 2 },
      ),
      polygons: fc.array(
        fc.constant({
          layer: 'M1',
          points: [
            [-50, -50],
            [50, -50],
            [50, 50],
            [-50, 50],
          ] as Array<[number, number]>,
        }),
        { maxLength: 1 },
      ),
      ports: fc.constant([]),
    });

    const arbScenario = fc.record({
      dbu: arbDbu,
      macros: fc.array(arbMacro, { minLength: 0, maxLength: 4 }),
      dieKind: fc.constantFrom<'none' | 'rect' | 'lpoly'>('none', 'rect', 'lpoly'),
      dieMin: fc.integer({ min: -10000, max: 0 }),
      dieMax: fc.integer({ min: 1000, max: 20000 }),
      components: fc.array(arbComp, { maxLength: 10 }),
      pins: fc.array(arbPin, { maxLength: 6 }),
      nets: fc.array(arbNet, { maxLength: 8 }),
      mfgGrid: fc.option(fc.constantFrom(0, 0.005, 0.05), { nil: undefined }),
      useFallback: fc.boolean(),
      maxViolations: fc.constantFrom(0, 5, 50, 5000),
      m1MinW: fc.double({ min: 0.01, max: 2, noNaN: true, noDefaultInfinity: true }),
      m1Spacing: fc.double({ min: 0.01, max: 2, noNaN: true, noDefaultInfinity: true }),
      m1Area: fc.double({ min: 0, max: 1, noNaN: true, noDefaultInfinity: true }),
    });

    fc.assert(
      fc.property(arbScenario, (sc) => {
        const lef: LefData = {
          units: { databaseMicrons: sc.dbu },
          manufacturingGrid: sc.mfgGrid,
          sites: [],
          layers: [
            {
              name: 'M1',
              type: 'ROUTING',
              minWidth: sc.m1MinW,
              width: sc.m1MinW,
              spacing: sc.m1Spacing,
              area: sc.m1Area,
              spacingRules: [{ spacing: sc.m1Spacing }],
            },
            {
              name: 'VIA1',
              type: 'CUT',
              spacing: 0.1,
              cutSpacing: 0.1,
              spacingRules: [{ spacing: 0.1 }],
            },
          ],
          vias: [
            {
              name: 'V1',
              rects: [
                { layer: 'M1', xl: -0.1, yl: -0.1, xh: 0.1, yh: 0.1 },
                { layer: 'VIA1', xl: -0.05, yl: -0.05, xh: 0.05, yh: 0.05 },
                { layer: 'M2', xl: -0.1, yl: -0.1, xh: 0.1, yh: 0.1 },
              ],
              polygons: [
                {
                  layer: 'M1',
                  points: [
                    [-0.1, -0.1],
                    [0.1, -0.1],
                    [0.1, 0.1],
                    [-0.1, 0.1],
                  ],
                  isHole: false,
                },
              ],
            },
          ],
          viaRules: [],
          macros: sc.macros,
        };

        const defVia: DefVia = {
          name: 'V_DEF',
          layers: [
            {
              layerName: 'VIA1',
              rects: [{ layer: 'VIA1', xl: -50, yl: -50, xh: 50, yh: 50 }],
              polygons: [
                {
                  layer: 'VIA1',
                  points: [
                    [-40, -40],
                    [40, -40],
                    [40, 40],
                    [-40, 40],
                  ],
                },
              ],
            },
          ],
          pattern: '',
        };

        const snet: DefSpecialNet = {
          name: 'VDD',
          connections: [],
          routes: [],
          rects: [{ layer: 'M1', xl: 0, yl: 0, xh: 500, yh: 200 }],
          polygons: [
            {
              layer: 'M2',
              points: [
                [0, 0],
                [500, 0],
                [500, 200],
                [0, 200],
              ],
            },
          ],
          properties: [],
        };

        const mid = Math.floor((sc.dieMin + sc.dieMax) * 0.5);
        const dieAreaPoints: Array<[number, number]> =
          sc.dieKind === 'none'
            ? []
            : sc.dieKind === 'rect'
              ? [
                  [sc.dieMin, sc.dieMin],
                  [sc.dieMax, sc.dieMax],
                ]
              : [
                  [sc.dieMin, sc.dieMin],
                  [sc.dieMin, sc.dieMax],
                  [mid, sc.dieMax],
                  [mid, mid],
                  [sc.dieMax, mid],
                  [sc.dieMax, sc.dieMin],
                ];

        const def: DefData = {
          designName: 'fuzz_chip',
          dividerChar: '/',
          busBitChars: '[]',
          unitsPerMicron: sc.dbu,
          dieAreaPoints,
          rows: [],
          tracks: [],
          gCellGrids: [],
          vias: [defVia],
          nonDefaultRules: [
            {
              name: 'NDR_2W',
              layers: [{ name: 'M1', width: Math.max(10, Math.round(sc.m1MinW * 2 * sc.dbu)) }],
              vias: [],
            },
          ],
          regions: [],
          components: sc.components,
          pins: sc.pins,
          blockages: [],
          specialNets: [snet],
          nets: sc.nets,
          groups: [],
        };

        const tech: TechData = {
          name: 'fuzz_tech',
          dbuPerMicron: sc.dbu,
          layers: {},
          layerStyles: {},
          sites: [],
        };

        const ruleOverrides: Record<string, Partial<TechLayerRule>> = {
          M1: { minWidth: sc.m1MinW, spacing: sc.m1Spacing, area: sc.m1Area },
        };

        const v1 = runDrc({
          lefFiles: [lef],
          def,
          tech,
          ruleOverrides,
          useFallbackRules: sc.useFallback,
          maxViolations: sc.maxViolations,
        });
        const v2 = runDrc({
          lefFiles: [lef],
          def,
          tech,
          ruleOverrides,
          useFallbackRules: sc.useFallback,
          maxViolations: sc.maxViolations,
        });

        assertValidViolations(v1, sc.maxViolations);
        expect(v1).toEqual(v2);
      }),
      { seed: SEED, numRuns: 200 },
    );
  });

  it('deterministically detects injected MIN_WIDTH, MIN_SPACING, SHORT, MIN_AREA, OUT_OF_DIE, MISSING_MACRO, UNPLACED, OFF_GRID, and via cut spacing', () => {
    fc.assert(
      fc.property(
        fc.constantFrom(100, 1000, 2000),
        fc.integer({ min: -5000, max: 5000 }),
        fc.integer({ min: -5000, max: 5000 }),
        fc.double({ min: 0.2, max: 1.0, noNaN: true, noDefaultInfinity: true }),
        (dbu, ox, oy, minWidthUm) => {
          const minSpacingUm = minWidthUm;
          const cutSpacingUm = 0.2;
          const narrowDbu = Math.max(1, Math.floor(minWidthUm * 0.5 * dbu));
          const wideDbu = Math.ceil(minWidthUm * 2 * dbu);
          const shortGapDbu = Math.max(1, Math.floor(minSpacingUm * 0.4 * dbu));
          const mfgGrid = 0.5;

          const lef: LefData = {
            units: { databaseMicrons: dbu },
            manufacturingGrid: mfgGrid,
            sites: [],
            layers: [
              {
                name: 'M1',
                type: 'ROUTING',
                width: minWidthUm,
                minWidth: minWidthUm,
                spacing: minSpacingUm,
                area: minWidthUm * minWidthUm * 10,
                spacingRules: [{ spacing: minSpacingUm }],
              },
              {
                name: 'VIA1',
                type: 'CUT',
                spacing: cutSpacingUm,
                cutSpacing: cutSpacingUm,
                spacingRules: [{ spacing: cutSpacingUm }],
              },
            ],
            vias: [
              {
                name: 'V12',
                rects: [{ layer: 'VIA1', xl: -0.05, yl: -0.05, xh: 0.05, yh: 0.05 }],
                polygons: [],
              },
            ],
            viaRules: [],
            macros: [
              {
                name: 'CELL1',
                class: 'CORE',
                foreign: '',
                origin: [0, 0],
                sizeX: 2,
                sizeY: 2,
                symmetry: [],
                site: '',
                pins: [],
                obs: [],
              },
            ],
          };

          const def: DefData = {
            designName: 'inject',
            dividerChar: '/',
            busBitChars: '[]',
            unitsPerMicron: dbu,
            dieAreaPoints: [
              [ox, oy],
              [ox + 20 * dbu, oy + 20 * dbu],
            ],
            rows: [],
            tracks: [],
            gCellGrids: [],
            vias: [],
            nonDefaultRules: [],
            regions: [],
            components: [
              {
                name: 'U_MISSING',
                macroName: 'NO_SUCH_MACRO',
                placement: { placementType: 'PLACED', x: ox + dbu, y: oy + dbu, orientation: 'N' },
                properties: [],
              },
              {
                name: 'U_UNPLACED',
                macroName: 'CELL1',
                placement: { placementType: 'UNPLACED', x: 0, y: 0, orientation: 'N' },
                properties: [],
              },
              {
                name: 'U_OFFGRID',
                macroName: 'CELL1',
                placement: {
                  placementType: 'PLACED',
                  x: ox + Math.round(0.13 * dbu),
                  y: oy + Math.round(0.13 * dbu),
                  orientation: 'N',
                },
                properties: [],
              },
              {
                name: 'U_OOD',
                macroName: 'CELL1',
                placement: { placementType: 'PLACED', x: ox + 25 * dbu, y: oy + dbu, orientation: 'N' },
                properties: [],
              },
              {
                name: 'U_OV1',
                macroName: 'CELL1',
                placement: { placementType: 'PLACED', x: ox + 5 * dbu, y: oy + 5 * dbu, orientation: 'N' },
                properties: [],
              },
              {
                name: 'U_OV2',
                macroName: 'CELL1',
                placement: { placementType: 'PLACED', x: ox + 6 * dbu, y: oy + 5 * dbu, orientation: 'N' },
                properties: [],
              },
            ],
            pins: [
              {
                name: 'PIN_OOD',
                net: 'net_narrow',
                useType: 'SIGNAL',
                status: 'PLACED',
                direction: 'INPUT',
                orient: 'N',
                x: ox + 30 * dbu,
                y: oy + 30 * dbu,
                rects: [],
                polygons: [],
                ports: [],
              },
            ],
            blockages: [],
            specialNets: [],
            nets: [
              {
                name: 'net_narrow',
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
                    width: narrowDbu,
                    routingType: 'ROUTED',
                    points: [
                      { x: ox + 2 * dbu, y: oy + 2 * dbu },
                      { x: ox + 3 * dbu, y: oy + 2 * dbu },
                    ],
                    vias: [{ viaName: 'V12', x: ox + 2 * dbu, y: oy + 2 * dbu }],
                    rects: [],
                  },
                ],
              },
              {
                name: 'net_a',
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
                    width: wideDbu,
                    routingType: 'ROUTED',
                    points: [],
                    vias: [
                      {
                        viaName: 'V12',
                        x: ox + 2 * dbu + Math.floor(0.15 * dbu),
                        y: oy + 2 * dbu,
                      },
                    ],
                    rects: [
                      { xl: ox + 10 * dbu, yl: oy + 10 * dbu, xh: ox + 12 * dbu, yh: oy + 12 * dbu },
                    ],
                  },
                ],
              },
              {
                name: 'net_b',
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
                    width: wideDbu,
                    routingType: 'ROUTED',
                    points: [],
                    vias: [],
                    rects: [
                      {
                        xl: ox + 12 * dbu + shortGapDbu,
                        yl: oy + 10 * dbu,
                        xh: ox + 14 * dbu,
                        yh: oy + 12 * dbu,
                      },
                      {
                        xl: ox + 11 * dbu,
                        yl: oy + 11 * dbu,
                        xh: ox + 13 * dbu,
                        yh: oy + 13 * dbu,
                      },
                    ],
                  },
                ],
              },
            ],
            groups: [],
          };

          const violations = runDrc({ lefFiles: [lef], def });
          assertValidViolations(violations, 5000);

          const rules = new Set(violations.map((v) => v.rule));
          expect(rules.has('MISSING_MACRO')).toBe(true);
          expect(rules.has('UNPLACED_COMPONENT')).toBe(true);
          expect(rules.has('OFF_GRID')).toBe(true);
          expect(rules.has('OUT_OF_DIE')).toBe(true);
          expect(rules.has('COMPONENT_OVERLAP')).toBe(true);
          expect(rules.has('MIN_WIDTH')).toBe(true);
          expect(rules.has('MIN_SPACING')).toBe(true);
          expect(rules.has('SHORT')).toBe(true);
          expect(rules.has('MIN_AREA')).toBe(true);
          expect(violations.some((v) => v.rule === 'MIN_SPACING' && v.layer === 'VIA1')).toBe(true);
        },
      ),
      { seed: SEED + 1, numRuns: 150 },
    );
  });

  it('buildRuleDeck and resolveLayerRule respect case-insensitive overrides and fallback aliases', () => {
    fc.assert(
      fc.property(
        fc.constantFrom('M1', 'm1', 'M2', 'met1', 'MET3'),
        fc.double({ min: 0.05, max: 5, noNaN: true, noDefaultInfinity: true }),
        fc.double({ min: 0.05, max: 5, noNaN: true, noDefaultInfinity: true }),
        (layerName, lefSpacing, overrideSpacing) => {
          const lef: LefData = {
            units: { databaseMicrons: 1000 },
            sites: [],
            layers: [
              {
                name: layerName,
                type: 'ROUTING',
                spacing: lefSpacing,
                spacingRules: [{ spacing: lefSpacing }],
              },
            ],
            vias: [],
            viaRules: [],
            macros: [],
          };

          const deck = buildRuleDeck(
            [lef],
            null,
            { [layerName.toUpperCase()]: { spacing: overrideSpacing } },
            true,
          );
          const resolved = resolveLayerRule(deck, layerName.toLowerCase(), true);
          expect(resolved).toBeDefined();
          expect(resolved?.spacing).toBe(overrideSpacing);

          expect(resolveLayerRule({}, 'METAL1', true)?.name).toBe('M1');
          expect(resolveLayerRule({}, 'METAL1', false)).toBeUndefined();
        },
      ),
      { seed: SEED + 2, numRuns: 150 },
    );
  });
});

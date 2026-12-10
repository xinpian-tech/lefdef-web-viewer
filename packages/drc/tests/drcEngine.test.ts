// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import type { DefData, LefData, TechData } from '@lefdef/core';
import { DEFAULT_FALLBACK_LAYER_RULES, buildRuleDeck, runDrc } from '../src/index';

function makeBaseLef(overrides: Partial<LefData> = {}): LefData {
  return {
    units: { databaseMicrons: 1000 },
    sites: [],
    layers: [
      {
        name: 'M1',
        type: 'ROUTING',
        direction: 'HORIZONTAL',
        width: 0.1,
        minWidth: 0.1,
        spacing: 0.1,
        area: 0.04,
        spacingRules: [],
      },
      {
        name: 'M2',
        type: 'ROUTING',
        direction: 'VERTICAL',
        width: 0.12,
        spacing: 0.12,
        spacingRules: [],
      },
    ],
    vias: [
      {
        name: 'VIA12',
        rects: [
          { layer: 'M1', xl: -0.06, yl: -0.06, xh: 0.06, yh: 0.06 },
          { layer: 'M2', xl: -0.06, yl: -0.06, xh: 0.06, yh: 0.06 },
        ],
        polygons: [],
      },
    ],
    viaRules: [],
    macros: [
      {
        name: 'INVX1',
        class: 'CORE',
        foreign: '',
        origin: [0, 0],
        sizeX: 1.0,
        sizeY: 2.0,
        symmetry: ['X', 'Y'],
        site: 'core',
        pins: [],
        obs: [],
      },
    ],
    ...overrides,
  };
}

function makeBaseDef(overrides: Partial<DefData> = {}): DefData {
  return {
    designName: 'top',
    dividerChar: '/',
    busBitChars: '[]',
    unitsPerMicron: 1000,
    dieAreaPoints: [
      [0, 0],
      [20000, 20000],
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
    ...overrides,
  };
}

describe('@lefdef/drc ruleDeck', () => {
  it('merges tech layers, LEF layers, overrides, and exports fallback defaults', () => {
    expect(DEFAULT_FALLBACK_LAYER_RULES.M1.minWidth).toBe(0.07);
    expect(DEFAULT_FALLBACK_LAYER_RULES.met1.minWidth).toBe(0.14);

    const lef = makeBaseLef();
    const tech: TechData = {
      name: 'custom',
      dbuPerMicron: 1000,
      manufacturingGrid: 0.005,
      layers: {
        M1: {
          name: 'M1',
          type: 'ROUTING',
          spacing: 0.15,
          spacingRules: [],
        },
        M3: {
          name: 'M3',
          type: 'ROUTING',
          minWidth: 0.2,
          spacingRules: [],
        },
      },
      layerStyles: {},
      sites: [],
    };

    const deck = buildRuleDeck([lef], tech, { M1: { minWidth: 0.12 } });
    expect(deck.M1.spacing).toBe(0.1); // LEF merged over tech
    expect(deck.M1.minWidth).toBe(0.12); // override wins
    expect(deck.M3.minWidth).toBe(0.2);

    const fallbackDeck = buildRuleDeck([], null, undefined, true);
    expect(fallbackDeck.M8.minWidth).toBe(0.4);
    expect(fallbackDeck.met5.spacing).toBe(1.6);
  });
});

describe('@lefdef/drc runDrc rules', () => {
  it('flags MIN_WIDTH on routes, route rects, and pins (including width fallback)', () => {
    const lef = makeBaseLef();
    const def = makeBaseDef({
      nets: [
        {
          name: 'n1',
          connections: [],
          pinCount: 0,
          useType: 'SIGNAL',
          source: 'NETLIST',
          pattern: '',
          shielded: false,
          shieldNets: [],
          properties: [],
          routes: [
            {
              layer: 'M1',
              width: 60, // 0.06um < 0.10um minWidth
              routingType: 'ROUTED',
              points: [
                { x: 1000, y: 1000 },
                { x: 5000, y: 1000 },
              ],
              vias: [],
              rects: [{ xl: 5000, yl: 1000, xh: 5050, yh: 2000 }], // 0.05um wide
            },
            {
              layer: 'M2',
              width: 80, // 0.08um < 0.12um width (minWidth unset on M2)
              routingType: 'ROUTED',
              points: [
                { x: 2000, y: 2000 },
                { x: 2000, y: 6000 },
              ],
              vias: [],
              rects: [],
            },
          ],
        },
      ],
      pins: [
        {
          name: 'P1',
          net: 'n1',
          useType: 'SIGNAL',
          status: 'FIXED',
          direction: 'INPUT',
          orient: 'N',
          x: 10000,
          y: 10000,
          rects: [{ layer: 'M1', xl: -20, yl: -200, xh: 20, yh: 200 }], // 0.04um wide
          polygons: [],
          ports: [],
        },
      ],
    });

    const violations = runDrc({ lefFiles: [lef], def });
    const minWidthViolations = violations.filter((v) => v.rule === 'MIN_WIDTH');
    expect(minWidthViolations).toHaveLength(4);
    expect(minWidthViolations.some((v) => v.layer === 'M2')).toBe(true);
  });

  it('checks MIN_AREA while coalescing connected multi-segment same-net wires', () => {
    const lef = makeBaseLef();
    const def = makeBaseDef({
      nets: [
        {
          name: 'small_isolated',
          connections: [],
          pinCount: 0,
          useType: 'SIGNAL',
          source: 'NETLIST',
          pattern: '',
          shielded: false,
          shieldNets: [],
          properties: [],
          routes: [
            {
              layer: 'M1',
              width: 100, // 0.1um
              routingType: 'ROUTED',
              points: [
                { x: 1000, y: 1000 },
                { x: 1100, y: 1000 },
              ], // length = 0.1 + 0.1 (ext) = 0.2um, area = 0.02um^2 < 0.04um^2
              vias: [],
              rects: [],
            },
          ],
        },
        {
          name: 'connected_l_wire',
          connections: [],
          pinCount: 0,
          useType: 'SIGNAL',
          source: 'NETLIST',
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
                { x: 5000, y: 5000 },
                { x: 5200, y: 5000 }, // 0.3 x 0.1 = 0.03
                { x: 5200, y: 5200 }, // overlaps at corner, total union = 0.05 >= 0.04
              ],
              vias: [],
              rects: [],
            },
          ],
        },
      ],
    });

    const violations = runDrc({ lefFiles: [lef], def });
    const minArea = violations.filter((v) => v.rule === 'MIN_AREA');
    expect(minArea).toHaveLength(1);
    expect(minArea[0].objects).toContain('net:small_isolated');
  });

  it('detects MIN_SPACING and SHORT using spatial grid and ignores same-net geometry', () => {
    const lef = makeBaseLef();
    const def = makeBaseDef({
      nets: [
        {
          name: 'netA',
          connections: [],
          pinCount: 0,
          useType: 'SIGNAL',
          source: 'NETLIST',
          pattern: '',
          shielded: false,
          shieldNets: [],
          properties: [],
          routes: [
            {
              layer: 'M1',
              width: 200,
              routingType: 'ROUTED',
              points: [
                { x: 2000, y: 2000 },
                { x: 6000, y: 2000 },
              ], // Y: [1.9, 2.1]
              vias: [],
              rects: [],
            },
            {
              // Same-net touching/crossing segment should NOT trigger SHORT or MIN_SPACING
              layer: 'M1',
              width: 200,
              routingType: 'ROUTED',
              points: [
                { x: 4000, y: 2000 },
                { x: 4000, y: 5000 },
              ],
              vias: [],
              rects: [],
            },
          ],
        },
        {
          name: 'netB',
          connections: [],
          pinCount: 0,
          useType: 'SIGNAL',
          source: 'NETLIST',
          pattern: '',
          shielded: false,
          shieldNets: [],
          properties: [],
          routes: [
            {
              layer: 'M1',
              width: 200,
              routingType: 'ROUTED',
              points: [
                { x: 2000, y: 2250 }, // Y: [2.15, 2.35] -> gap = 0.05 < 0.10
                { x: 3500, y: 2250 },
              ],
              vias: [],
              rects: [],
            },
          ],
        },
        {
          name: 'netC',
          connections: [],
          pinCount: 0,
          useType: 'SIGNAL',
          source: 'NETLIST',
          pattern: '',
          shielded: false,
          shieldNets: [],
          properties: [],
          routes: [
            {
              layer: 'M2',
              width: 200,
              routingType: 'ROUTED',
              points: [
                { x: 4000, y: 5000 },
                { x: 4000, y: 7000 },
              ],
              vias: [{ viaName: 'VIA12', x: 4000, y: 5000 }], // M1 pad overlaps netA M1 at (4.0, 5.0)!
              rects: [],
            },
          ],
        },
      ],
    });

    const violations = runDrc({ lefFiles: [lef], def });
    const shorts = violations.filter((v) => v.rule === 'SHORT');
    const spacings = violations.filter((v) => v.rule === 'MIN_SPACING');

    expect(shorts).toHaveLength(1);
    expect(shorts[0].layer).toBe('M1');
    expect(spacings).toHaveLength(1);
    expect(spacings[0].measured).toBeCloseTo(0.05, 4);
    expect(spacings[0].required).toBe(0.1);
  });

  it('checks COMPONENT_OVERLAP, OUT_OF_DIE, MISSING_MACRO, UNPLACED_COMPONENT, and OFF_GRID', () => {
    const lef = makeBaseLef({ manufacturingGrid: 0.005 });
    const def = makeBaseDef({
      dieAreaPoints: [
        [0, 0],
        [0, 10000],
        [5000, 10000],
        [5000, 5000],
        [10000, 5000],
        [10000, 0],
      ], // L-shaped die 10x10 with cutout [5..10, 5..10]
      components: [
        {
          name: 'U1',
          macroName: 'INVX1',
          placement: { placementType: 'PLACED', x: 1000, y: 1000, orientation: 'N' }, // [1..2, 1..3]
          properties: [],
        },
        {
          name: 'U2',
          macroName: 'INVX1',
          placement: { placementType: 'PLACED', x: 1500, y: 1500, orientation: 'N' }, // overlaps U1
          properties: [],
        },
        {
          name: 'U_OFFGRID',
          macroName: 'INVX1',
          placement: { placementType: 'PLACED', x: 3001, y: 1000, orientation: 'N' }, // 3.001 not on 0.005 grid
          properties: [],
        },
        {
          name: 'U_OOD',
          macroName: 'INVX1',
          placement: { placementType: 'PLACED', x: 6000, y: 6000, orientation: 'N' }, // inside cutout -> OUT_OF_DIE
          properties: [],
        },
        {
          name: 'U_COVER',
          macroName: 'INVX1',
          placement: { placementType: 'COVER', x: 1000, y: 1000, orientation: 'N' }, // COVER ignored for overlap
          properties: [],
        },
        {
          name: 'U_UNPLACED',
          macroName: 'INVX1',
          placement: { placementType: 'UNPLACED', x: 0, y: 0, orientation: 'N' },
          properties: [],
        },
        {
          name: 'U_MISSING',
          macroName: 'UNKNOWN_CELL',
          placement: { placementType: 'PLACED', x: 3500, y: 3500, orientation: 'N' },
          properties: [],
        },
      ],
      pins: [
        {
          name: 'P_OOD',
          net: 'n_ood',
          useType: 'SIGNAL',
          status: 'FIXED',
          direction: 'OUTPUT',
          orient: 'N',
          x: 11000,
          y: 2000,
          rects: [{ layer: 'M1', xl: -100, yl: -100, xh: 100, yh: 100 }],
          polygons: [],
          ports: [],
        },
      ],
    });

    const violations = runDrc({ lefFiles: [lef], def });
    expect(violations.filter((v) => v.rule === 'COMPONENT_OVERLAP')).toHaveLength(1);
    expect(violations.filter((v) => v.rule === 'OFF_GRID')).toHaveLength(1);
    expect(violations.filter((v) => v.rule === 'OUT_OF_DIE')).toHaveLength(2); // U_OOD + P_OOD
    expect(violations.filter((v) => v.rule === 'MISSING_MACRO')).toHaveLength(1);
    expect(violations.filter((v) => v.rule === 'UNPLACED_COMPONENT')).toHaveLength(1);

    // Verify enabledRules and maxViolations cap
    const onlyOverlap = runDrc({
      lefFiles: [lef],
      def,
      enabledRules: {
        OFF_GRID: false,
        OUT_OF_DIE: false,
        MISSING_MACRO: false,
        UNPLACED_COMPONENT: false,
        MIN_AREA: false,
      },
    });
    expect(onlyOverlap.every((v) => v.rule === 'COMPONENT_OVERLAP')).toBe(true);

    const capped = runDrc({ lefFiles: [lef], def, maxViolations: 2 });
    expect(capped).toHaveLength(2);
  });

  it('scales cleanly with FlatSpatialGrid for 5000+ wire segments', () => {
    const lef = makeBaseLef();
    const nets = [];
    for (let i = 0; i < 5000; i++) {
      const col = i % 100;
      const row = Math.floor(i / 100);
      const x0 = col * 1000;
      const y0 = row * 1000;
      nets.push({
        name: `n_${i}`,
        connections: [],
        pinCount: 0,
        useType: 'SIGNAL',
        source: 'NETLIST',
        pattern: '',
        shielded: false,
        shieldNets: [],
        properties: [],
        routes: [
          {
            layer: 'M1',
            width: 200,
            routingType: 'ROUTED',
            points: [
              { x: x0, y: y0 },
              { x: x0 + 500, y: y0 },
            ],
            vias: [],
            rects: [],
          },
        ],
      });
    }
    const def = makeBaseDef({
      dieAreaPoints: [
        [0, 0],
        [200000, 200000],
      ],
      nets,
    });

    const t0 = performance.now();
    const violations = runDrc({ lefFiles: [lef], def });
    const elapsedMs = performance.now() - t0;

    expect(violations).toHaveLength(0);
    expect(elapsedMs).toBeLessThan(1000);
  });
});

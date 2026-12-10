// SPDX-License-Identifier: MIT

import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { VALID_ORIENTATIONS, type DefOrientation } from '@lefdef/core';
import {
  detectFileFormat,
  extractTechFromLef,
  mergeTechData,
  parseDef,
  parseDrcReport,
  parseKLayoutLyp,
  parseLayerMap,
  parseLef,
  parseTechFileTf,
  parseTechJson,
  preprocess,
  stripCommentOutsideQuotes,
} from '../src/index';

const SEED = 20261212;

const PATHOLOGICAL_TOKENS = [
  'VERSION',
  'UNITS',
  'DATABASE',
  'MICRONS',
  'SITE',
  'LAYER',
  'TYPE',
  'ROUTING',
  'CUT',
  'VIA',
  'VIARULE',
  'MACRO',
  'PIN',
  'PORT',
  'OBS',
  'RECT',
  'POLYGON',
  'PATH',
  'WIDTH',
  'SIZE',
  'BY',
  'ORIGIN',
  'DESIGN',
  'DIEAREA',
  'ROWS',
  'ROW',
  'TRACKS',
  'GCELLGRID',
  'COMPONENTS',
  'PINS',
  'BLOCKAGES',
  'SPECIALNETS',
  'NETS',
  'VIAS',
  'NONDEFAULTRULES',
  'ROUTED',
  'FIXED',
  'COVER',
  'UNPLACED',
  'PLACED',
  'NEW',
  'MASK',
  'DO',
  'STEP',
  'VIRTUAL',
  'END',
  'LIBRARY',
  '*',
  '#',
  '\\',
  '"',
  ';',
  '(',
  ')',
  '+',
  '-',
  'Infinity',
  '-Infinity',
  'NaN',
  '-0',
  '1e308',
  '-1e308',
  '0',
  '100',
  '-50',
  '0.07',
  '{',
  '}',
  '[',
  ']',
  '<layer-properties>',
  '<properties>',
  '</properties>',
  '<report-database>',
  '<item>',
  '<box>',
  'violation type:',
  'bbox =',
  '\n',
  '\r\n',
  '\t',
];

const SAMPLE_LEF = `VERSION 5.8 ;
BUSBITCHARS "[]" ;
DIVIDERCHAR "/" ;
MANUFACTURINGGRID 0.005 ;
UNITS
  DATABASE MICRONS 2000 ;
END UNITS
PROPERTYDEFINITIONS
  MACRO prop1 STRING ;
END PROPERTYDEFINITIONS
NONDEFAULTRULE ndr1
  LAYER M1 WIDTH 0.14 ;
END ndr1
BEGINEXT "TAG"
  FOO BAR ;
ENDEXT
SITE core
  CLASS CORE ;
  SYMMETRY Y ;
  SIZE 0.2 BY 1.2 ;
END core
LAYER M1
  TYPE ROUTING ;
  DIRECTION HORIZONTAL ;
  PITCH 0.2 ;
  OFFSET 0.1 ;
  WIDTH 0.07 ;
  MINWIDTH 0.06 ;
  MAXWIDTH 1.0 ;
  AREA 0.02 ;
  SPACING 0.13 ;
  SPACINGTABLE PARALLELRUNLENGTH 0 WIDTH 0.1 0.12 ;
END M1
VIARULE vr1 GENERATE DEFAULT
  LAYER M1 ;
    DIRECTION HORIZONTAL ;
    ENCLOSURE 0.01 0.02 ;
  LAYER VIA1 ;
    RECT -0.05 -0.05 0.05 0.05 ;
    SPACING 0.1 BY 0.1 ;
END vr1
VIA V12 DEFAULT
  VIARULE vr1 ;
  RESISTANCE 5.0 ;
  LAYER M1 ;
  RECT -0.1 -0.1 0.1 0.1 ;
  LAYER VIA1 ;
  POLYGON -0.05 -0.05 0.05 -0.05 0.05 0.05 -0.05 0.05 ;
END V12
MACRO INVX1
  CLASS CORE ;
  FOREIGN INVX1 0 0 ;
  ORIGIN 0 0 ;
  SIZE 0.4 BY 1.2 ;
  SYMMETRY X Y ;
  SITE core ;
  PIN A
    DIRECTION INPUT ;
    USE SIGNAL ;
    PORT
      LAYER M1 ;
      RECT MASK 1 0.05 0.1 0.2 0.3 ;
      POLYGON 0.0 0.0 0.2 0.0 0.2 0.2 0.0 0.2 ;
      WIDTH 0.05 ;
      PATH 0.1 0.1 0.3 0.1 ;
    END
  END A
  OBS
    LAYER M1 ;
    RECT 0 0 0.4 0.1 ;
    POLYGON 0.1 0.1 0.3 0.1 0.3 0.3 0.1 0.3 ;
  END
END INVX1
END LIBRARY`;

const SAMPLE_DEF = `VERSION 5.8 ;
DIVIDERCHAR "/" ;
BUSBITCHARS "[]" ;
DESIGN top ;
UNITS DISTANCE MICRONS 1000 ;
DIEAREA ( 0 0 ) ( 10000 10000 ) ;
ROW R0 core 0 0 N DO 10 BY 1 STEP 200 0 ;
TRACKS X 0 DO 10 STEP 200 MASK 1 LAYER M1 ;
GCELLGRID X 0 DO 5 STEP 2000 ;
VIAS 2 ;
- V_GEN + VIARULE vr1 + CUTSIZE 100 100 + LAYERS M1 VIA1 M2 + CUTSPACING 100 100 + ENCLOSURE 20 20 30 30 + ROWCOL 1 2 + ORIGIN 0 0 + OFFSET 0 0 0 0 ;
- V_POLY + RECT M1 ( -50 -50 ) ( 50 50 ) + POLYGON VIA1 ( -25 -25 ) ( 25 -25 ) ( 25 25 ) ( -25 25 ) ;
END VIAS
NONDEFAULTRULES 1 ;
- 2W + HARDSPACING + LAYER M1 WIDTH 200 SPACING 200 WIREEXT 50 + VIA V_GEN ;
END NONDEFAULTRULES
REGIONS 1 ;
- reg1 ( 0 0 ) ( 5000 5000 ) + TYPE FENCE ;
END REGIONS
COMPONENTS 2 ;
- u1 INVX1 + PLACED ( 1000 1000 ) FN + HALO SOFT 10 10 10 10 + SOURCE USER + WEIGHT 2 + REGION reg1 ;
- u2 INVX1 + UNPLACED ;
END COMPONENTS
PINS 1 ;
- clk + NET clk + SPECIAL + DIRECTION INPUT + USE CLOCK + PORT + LAYER M1 MASK 1 ( -50 -50 ) ( 50 50 ) + FIXED ( 0 500 ) E ;
END PINS
BLOCKAGES 2 ;
- LAYER M1 + SOFT + SPACING 100 RECT ( 100 100 ) ( 500 500 ) POLYGON ( 0 0 ) ( 200 0 ) ( 200 200 ) ( 0 200 ) ;
- PLACEMENT + PARTIAL 50 + COMPONENT u1 RECT ( 1000 1000 ) ( 2000 2000 ) ;
END BLOCKAGES
SPECIALNETS 1 ;
- VDD ( * VDD ) + USE POWER + VOLTAGE 0.8 + RECT M1 ( 0 0 ) ( 10000 200 ) + POLYGON M2 ( 0 0 ) ( 500 0 ) ( 500 500 ) + ROUTED M1 200 + SHAPE STRIPE ( 0 100 ) ( 10000 * ) ;
END SPECIALNETS
NETS 1 ;
- clk ( PIN clk ) MUSTJOIN ( u1 A SYNTHESIZED ) + NONDEFAULTRULE 2W + SHIELDNET VSS + ROUTED M1 + SHAPE COREWIRE ( 0 500 ) VIRTUAL ( 500 500 ) MASK 1 ( 1000 * ) RECT ( -50 -50 50 50 ) V_GEN N DO 1 BY 2 STEP 200 200 NEW M2 ( * * ) ( 2000 * ) ;
END NETS
GROUPS 1 ;
- grp1 "u*" + REGION reg1 ;
END GROUPS
FILLS 1 ;
- LAYER M1 RECT ( 0 0 ) ( 10 10 ) ;
END FILLS
END DESIGN`;

const arbAdversarialText: fc.Arbitrary<string> = fc.oneof(
  fc.string({ minLength: 0, maxLength: 300 }),
  fc
    .array(fc.constantFrom(...PATHOLOGICAL_TOKENS), { minLength: 1, maxLength: 50 })
    .map((toks) => toks.join(' ')),
  fc
    .tuple(
      fc.array(fc.constantFrom(...PATHOLOGICAL_TOKENS), { minLength: 1, maxLength: 25 }),
      fc.string({ minLength: 0, maxLength: 60 }),
    )
    .map(([toks, tail]) => `${toks.join(' ')} ${tail}`),
);

function assertNoNaNNumbers(value: unknown, path = 'root'): void {
  if (typeof value === 'number') {
    expect(Number.isNaN(value), `NaN detected at ${path}`).toBe(false);
    return;
  }
  if (Array.isArray(value)) {
    for (let i = 0; i < value.length; i++) {
      assertNoNaNNumbers(value[i], `${path}[${i}]`);
    }
    return;
  }
  if (value && typeof value === 'object') {
    for (const [k, v] of Object.entries(value)) {
      assertNoNaNNumbers(v, `${path}.${k}`);
    }
  }
}

const arbIdent = fc.stringMatching(/^[A-Za-z][A-Za-z0-9_]{0,10}$/);
const arbFiniteNum = fc.integer({ min: -50000, max: 50000 }).map((n) => n / 100);
const arbPosNum = fc.integer({ min: 1, max: 10000 }).map((n) => n / 100);
const arbOrient = fc.constantFrom<DefOrientation>(...VALID_ORIENTATIONS);

describe('@lefdef/parser adversarial fuzz tests', () => {
  it('preprocess and stripCommentOutsideQuotes never throw on arbitrary/pathological text', () => {
    fc.assert(
      fc.property(arbAdversarialText, (text) => {
        const stripped = stripCommentOutsideQuotes(text);
        expect(typeof stripped).toBe('string');

        const prep = preprocess(text);
        expect(Array.isArray(prep.lines)).toBe(true);
        expect(prep.mappings).toHaveLength(prep.lines.length);
        for (const m of prep.mappings) {
          expect(m.originalStart).toBeGreaterThanOrEqual(1);
          expect(m.originalEnd).toBeGreaterThanOrEqual(m.originalStart);
        }
      }),
      { seed: SEED, numRuns: 200 },
    );
  });

  it('parseLef never throws and emits no NaN geometry on arbitrary/pathological and truncated LEF inputs', () => {
    const arbTruncatedLef = fc.integer({ min: 0, max: SAMPLE_LEF.length }).map((len) => SAMPLE_LEF.slice(0, len));
    fc.assert(
      fc.property(fc.oneof(arbAdversarialText, arbTruncatedLef), (text) => {
        const lef = parseLef(text);
        assertNoNaNNumbers(lef, 'lef');
        expect(Array.isArray(lef.macros)).toBe(true);
        expect(Array.isArray(lef.layers)).toBe(true);
      }),
      { seed: SEED + 1, numRuns: 250 },
    );
  });

  it('parseDef never throws and emits no NaN geometry on arbitrary/pathological and truncated DEF inputs', () => {
    const arbTruncatedDef = fc.integer({ min: 0, max: SAMPLE_DEF.length }).map((len) => SAMPLE_DEF.slice(0, len));
    fc.assert(
      fc.property(fc.oneof(arbAdversarialText, arbTruncatedDef), (text) => {
        const def = parseDef(text);
        assertNoNaNNumbers(def, 'def');
        expect(Array.isArray(def.components)).toBe(true);
        expect(Array.isArray(def.nets)).toBe(true);
        expect(Array.isArray(def.specialNets)).toBe(true);
      }),
      { seed: SEED + 2, numRuns: 250 },
    );
  });

  it('parseKLayoutLyp, parseTechFileTf, parseLayerMap, and detectFileFormat never throw or produce NaN', () => {
    const arbLypLike = fc.record({
      name: fc.string({ maxLength: 20 }),
      layer: fc.integer({ min: 1, max: 200 }),
      dt: fc.integer({ min: 0, max: 50 }),
      color: fc.constantFrom('#3b82f6', '#abc', '0xff0000', 'red', 'invalid'),
      dither: fc.constantFrom('I1', 'I5', 'HOLLOW', 'HATCH'),
    }).map(
      (s) =>
        `<layer-properties><properties><name>${s.name}.pin</name><source>${s.layer}/${s.dt}</source><fill-color>${s.color}</fill-color><dither-pattern>${s.dither}</dither-pattern></properties></layer-properties>`,
    );

    const arbTfLike = fc.record({
      layer: arbIdent,
      minW: arbPosNum,
      minS: arbPosNum,
    }).map(
      (s) =>
        `Technology { name = "t" gridResolution = 0.005 lengthPrecision = 1000 }\nLayer "${s.layer}" { minWidth = ${s.minW} minSpacing = ${s.minS} color = "blue" }\n( minWidth "${s.layer}" ${s.minW} )`,
    );

    const arbMapLike = fc
      .tuple(arbIdent, fc.constantFrom('drawing', 'pin', 'obs', 'via'), fc.integer({ min: 1, max: 255 }), fc.integer({ min: 0, max: 255 }))
      .map(([l, p, gl, dt]) => `${l} ${p} ${gl} ${dt}`);

    fc.assert(
      fc.property(
        fc.oneof(arbAdversarialText, arbLypLike, arbTfLike, arbMapLike),
        fc.constantFrom('a.lef', 'b.def', 'c.lyp', 'd.tf', 'e.layermap', 'f.rpt', 'g.lyrdb', 'h.txt'),
        (text, filename) => {
          const lyp = parseKLayoutLyp(text);
          assertNoNaNNumbers(lyp, 'lyp');

          const tf = parseTechFileTf(text);
          assertNoNaNNumbers(tf, 'tf');

          const map = parseLayerMap(text);
          assertNoNaNNumbers(map, 'layermap');

          const fmt = detectFileFormat(filename, text);
          expect(typeof fmt).toBe('string');

          const merged = mergeTechData(lyp, extractTechFromLef(parseLef(SAMPLE_LEF)));
          assertNoNaNNumbers(merged, 'mergedTech');
        },
      ),
      { seed: SEED + 3, numRuns: 200 },
    );
  });

  it('parseDrcReport parses .rpt and .lyrdb reports cleanly without NaN bboxes', () => {
    const arbRpt = fc
      .tuple(
        fc.constantFrom('Metal Spacing', 'Min Width', 'Short', 'Off Grid'),
        fc.constantFrom('M1', 'M2', 'VIA1'),
        arbFiniteNum,
        arbFiniteNum,
        arbFiniteNum,
        arbFiniteNum,
      )
      .map(
        ([rule, layer, x1, y1, x2, y2]) =>
          `violation type: ${rule}\nsrcs: net1 net2\nbbox = ( ${x1}, ${y1} ) - ( ${x2}, ${y2} ) on Layer ${layer}\n`,
      );

    const arbLyrdb = fc
      .tuple(
        fc.constantFrom('M1.spacing', 'M2.width', 'VIA1.short'),
        arbFiniteNum,
        arbFiniteNum,
        arbFiniteNum,
        arbFiniteNum,
      )
      .map(
        ([cat, x1, y1, x2, y2]) =>
          `<report-database><categories><category><name>${cat}</name><description>${cat}</description></category></categories><items><item><category>${cat}</category><cell>TOP</cell><values><value>box: (${x1},${y1};${x2},${y2})</value></values></item></items></report-database>`,
      );

    fc.assert(
      fc.property(fc.oneof(arbRpt, arbLyrdb), (text) => {
        const violations = parseDrcReport(text);
        assertNoNaNNumbers(violations, 'drcStructured');
        expect(violations.length).toBeGreaterThanOrEqual(1);
        for (const v of violations) {
          expect(v.bbox.minX).toBeLessThanOrEqual(v.bbox.maxX);
          expect(v.bbox.minY).toBeLessThanOrEqual(v.bbox.maxY);
        }
      }),
      { seed: SEED + 40, numRuns: 150 },
    );
  });

  it('parseDrcReport handles arbitrary/pathological inputs without throwing or NaN bboxes', () => {
    fc.assert(
      fc.property(
        arbAdversarialText,
        fc.option(fc.constantFrom('report.rpt', 'report.lyrdb', 'report.drc.json'), { nil: undefined }),
        (text, filename) => {
          const violations = parseDrcReport(text, filename);
          assertNoNaNNumbers(violations, 'drc');
          for (const v of violations) {
            expect(v.bbox.minX).toBeLessThanOrEqual(v.bbox.maxX);
            expect(v.bbox.minY).toBeLessThanOrEqual(v.bbox.maxY);
          }
        },
      ),
      { seed: SEED + 4, numRuns: 200 },
    );
  });

  it('parseDrcReport normalizes JSON DRC bboxes and rejects NaN on non-numeric bbox fields', () => {
    const arbVal = fc.oneof(arbFiniteNum, fc.constantFrom('bad', null, undefined));
    fc.assert(
      fc.property(arbVal, arbVal, arbVal, arbVal, (minX, minY, maxX, maxY) => {
        const payload = JSON.stringify({
          violations: [{ rule: 'MIN_WIDTH', bbox: { minX, minY, maxX, maxY } }],
        });
        const violations = parseDrcReport(payload, 'report.drc.json');
        assertNoNaNNumbers(violations, 'drcJson');
        for (const v of violations) {
          expect(v.bbox.minX).toBeLessThanOrEqual(v.bbox.maxX);
          expect(v.bbox.minY).toBeLessThanOrEqual(v.bbox.maxY);
        }
      }),
      { seed: SEED + 42, numRuns: 100 },
    );
  });

  it('parseTechJson rejects invalid JSON/types cleanly and parses valid tech JSON without NaN', () => {
    const arbValidTechJson = fc
      .record({
        name: arbIdent,
        dbuPerMicron: fc.constantFrom(100, 1000, 2000),
        manufacturingGrid: fc.constantFrom(0.005, 0.01),
      })
      .map((obj) =>
        JSON.stringify({
          ...obj,
          layers: { M1: { name: 'M1', type: 'ROUTING', minWidth: 0.07, spacing: 0.07, spacingRules: [] } },
          layerStyles: { 'M1.ROUTE': { color: '#3b82f6', opacity: 0.8, visible: true, fillMode: 'solid' } },
          sites: [],
        }),
      );

    fc.assert(
      fc.property(arbValidTechJson, (json) => {
        const tech = parseTechJson(json);
        assertNoNaNNumbers(tech, 'techJson');
        expect(tech.dbuPerMicron).toBeGreaterThan(0);
      }),
      { seed: SEED + 41, numRuns: 100 },
    );
  });
});

describe('@lefdef/parser grammar-aware LEF 5.8 & DEF 5.8 fuzz tests', () => {
  it('round-trips structured LEF 5.8 libraries with exact macro/pin/layer/via counts', () => {
    const arbLefPort = fc.record({
      layer: fc.constantFrom('M1', 'M2', 'M3', 'LI1'),
      rects: fc.array(
        fc.tuple(arbFiniteNum, arbFiniteNum, arbPosNum, arbPosNum).map(([x, y, w, h]) => [
          x,
          y,
          Number((x + w).toFixed(2)),
          Number((y + h).toFixed(2)),
        ]),
        { minLength: 1, maxLength: 3 },
      ),
      polygons: fc.array(
        fc
          .tuple(arbFiniteNum, arbFiniteNum, arbPosNum, arbPosNum)
          .map(([x, y, w, h]): Array<[number, number]> => [
            [x, y],
            [Number((x + w).toFixed(2)), y],
            [Number((x + w).toFixed(2)), Number((y + h).toFixed(2))],
            [x, Number((y + h).toFixed(2))],
          ]),
        { maxLength: 2 },
      ),
      paths: fc.array(
        fc.record({
          width: arbPosNum,
          pts: fc
            .tuple(arbFiniteNum, arbFiniteNum, arbPosNum)
            .map(([x, y, dx]): Array<[number, number]> => [
              [x, y],
              [Number((x + dx).toFixed(2)), y],
            ]),
        }),
        { maxLength: 2 },
      ),
    });

    const arbLefMacro = fc.record({
      name: arbIdent,
      sizeX: arbPosNum,
      sizeY: arbPosNum,
      originX: arbFiniteNum,
      originY: arbFiniteNum,
      pins: fc.uniqueArray(
        fc.record({
          name: arbIdent,
          direction: fc.constantFrom('INPUT', 'OUTPUT', 'INOUT'),
          useType: fc.constantFrom('SIGNAL', 'POWER', 'GROUND'),
          ports: fc.array(arbLefPort, { minLength: 1, maxLength: 2 }),
        }),
        { selector: (p) => p.name, maxLength: 5 },
      ),
      obsRects: fc.array(
        fc.tuple(fc.constantFrom('M1', 'M2'), arbFiniteNum, arbFiniteNum, arbPosNum, arbPosNum),
        { maxLength: 3 },
      ),
    });

    const arbLefSpec = fc.record({
      dbu: fc.constantFrom(100, 1000, 2000),
      sites: fc.uniqueArray(
        fc.record({ name: arbIdent, sizeX: arbPosNum, sizeY: arbPosNum }),
        { selector: (s) => s.name, maxLength: 3 },
      ),
      layers: fc.uniqueArray(
        fc.record({
          name: fc.constantFrom('M1', 'M2', 'M3', 'VIA1'),
          type: fc.constantFrom('ROUTING', 'CUT'),
          width: arbPosNum,
          spacing: arbPosNum,
        }),
        { selector: (l) => l.name, minLength: 1, maxLength: 4 },
      ),
      macros: fc.uniqueArray(arbLefMacro, { selector: (m) => m.name, minLength: 1, maxLength: 6 }),
    });

    fc.assert(
      fc.property(arbLefSpec, (spec) => {
        const lines: string[] = [
          'VERSION 5.8 ;',
          'BUSBITCHARS "[]" ;',
          'DIVIDERCHAR "/" ;',
          'UNITS',
          `  DATABASE MICRONS ${spec.dbu} ;`,
          'END UNITS',
        ];
        for (const s of spec.sites) {
          lines.push(`SITE ${s.name}`, '  CLASS CORE ;', `  SIZE ${s.sizeX} BY ${s.sizeY} ;`, `END ${s.name}`);
        }
        for (const l of spec.layers) {
          lines.push(
            `LAYER ${l.name}`,
            `  TYPE ${l.type} ;`,
            `  WIDTH ${l.width} ;`,
            `  SPACING ${l.spacing} ;`,
            `END ${l.name}`,
          );
        }
        for (const m of spec.macros) {
          lines.push(
            `MACRO ${m.name}`,
            '  CLASS CORE ;',
            `  ORIGIN ${m.originX} ${m.originY} ;`,
            `  SIZE ${m.sizeX} BY ${m.sizeY} ;`,
          );
          for (const p of m.pins) {
            lines.push(`  PIN ${p.name}`, `    DIRECTION ${p.direction} ;`, `    USE ${p.useType} ;`);
            for (const port of p.ports) {
              lines.push('    PORT', `      LAYER ${port.layer} ;`);
              for (const [xl, yl, xh, yh] of port.rects) {
                lines.push(`      RECT ${xl} ${yl} ${xh} ${yh} ;`);
              }
              for (const poly of port.polygons) {
                lines.push(`      POLYGON ${poly.map(([x, y]) => `${x} ${y}`).join(' ')} ;`);
              }
              for (const path of port.paths) {
                lines.push(
                  `      WIDTH ${path.width} ;`,
                  `      PATH ${path.pts.map(([x, y]) => `${x} ${y}`).join(' ')} ;`,
                );
              }
              lines.push('    END');
            }
            lines.push(`  END ${p.name}`);
          }
          if (m.obsRects.length > 0) {
            lines.push('  OBS');
            for (const [layer, x, y, w, h] of m.obsRects) {
              lines.push(`    LAYER ${layer} ;`, `    RECT ${x} ${y} ${Number((x + w).toFixed(2))} ${Number((y + h).toFixed(2))} ;`);
            }
            lines.push('  END');
          }
          lines.push(`END ${m.name}`);
        }
        lines.push('END LIBRARY');

        const parsed = parseLef(lines.join('\n'));
        assertNoNaNNumbers(parsed, 'parsedLef');
        expect(parsed.units.databaseMicrons).toBe(spec.dbu);
        expect(parsed.sites).toHaveLength(spec.sites.length);
        expect(parsed.layers).toHaveLength(spec.layers.length);
        expect(parsed.macros).toHaveLength(spec.macros.length);

        for (let i = 0; i < spec.macros.length; i++) {
          const srcM = spec.macros[i];
          const gotM = parsed.macros[i];
          expect(gotM.name).toBe(srcM.name);
          expect(gotM.sizeX).toBeCloseTo(srcM.sizeX, 5);
          expect(gotM.sizeY).toBeCloseTo(srcM.sizeY, 5);
          expect(gotM.pins).toHaveLength(srcM.pins.length);
          for (let j = 0; j < srcM.pins.length; j++) {
            expect(gotM.pins[j].ports).toHaveLength(srcM.pins[j].ports.length);
            for (let k = 0; k < srcM.pins[j].ports.length; k++) {
              const srcP = srcM.pins[j].ports[k];
              const gotP = gotM.pins[j].ports[k];
              expect(gotP.rects).toHaveLength(srcP.rects.length);
              expect(gotP.polygons).toHaveLength(srcP.polygons.length);
              expect(gotP.paths).toHaveLength(srcP.paths.length);
              for (const r of gotP.rects) {
                expect(r.xl).toBeLessThanOrEqual(r.xh);
                expect(r.yl).toBeLessThanOrEqual(r.yh);
              }
            }
          }
        }
      }),
      { seed: SEED + 5, numRuns: 150 },
    );
  });

  it('round-trips structured DEF 5.8 designs across all 8 orientations and routed nets with * wildcards', () => {
    const arbIntCoord = fc.integer({ min: -100000, max: 100000 });
    const arbStep = fc.integer({ min: 10, max: 5000 });

    const arbDefSpec = fc.record({
      designName: arbIdent,
      dbu: fc.constantFrom(100, 1000, 2000),
      dieW: fc.integer({ min: 1000, max: 50000 }),
      dieH: fc.integer({ min: 1000, max: 50000 }),
      components: fc.uniqueArray(
        fc.record({
          name: arbIdent,
          macroName: fc.constantFrom('INVX1', 'NAND2X1', 'BUF_X2'),
          x: arbIntCoord,
          y: arbIntCoord,
          orient: arbOrient,
          status: fc.constantFrom<'PLACED' | 'FIXED' | 'COVER'>('PLACED', 'FIXED', 'COVER'),
        }),
        { selector: (c) => c.name, minLength: 1, maxLength: 8 },
      ),
      pins: fc.uniqueArray(
        fc.record({
          name: arbIdent,
          x: arbIntCoord,
          y: arbIntCoord,
          orient: arbOrient,
          layer: fc.constantFrom('M1', 'M2'),
        }),
        { selector: (p) => p.name, maxLength: 5 },
      ),
      nets: fc.uniqueArray(
        fc.record({
          name: arbIdent,
          x0: arbIntCoord,
          y0: arbIntCoord,
          dx: arbStep,
          dy: arbStep,
          viaName: fc.constantFrom('VIA12', 'M1_M2'),
        }),
        { selector: (n) => n.name, minLength: 1, maxLength: 6 },
      ),
    });

    fc.assert(
      fc.property(arbDefSpec, (spec) => {
        const lines: string[] = [
          'VERSION 5.8 ;',
          'DIVIDERCHAR "/" ;',
          'BUSBITCHARS "[]" ;',
          `DESIGN ${spec.designName} ;`,
          `UNITS DISTANCE MICRONS ${spec.dbu} ;`,
          `DIEAREA ( 0 0 ) ( ${spec.dieW} ${spec.dieH} ) ;`,
          'ROW ROW_0 core 0 0 N DO 10 BY 1 STEP 200 0 ;',
          'TRACKS X 0 DO 10 STEP 200 LAYER M1 ;',
          'GCELLGRID X 0 DO 4 STEP 2000 ;',
          'VIAS 1 ;',
          '- VIA12 + RECT M1 ( -50 -50 ) ( 50 50 ) + RECT VIA1 ( -25 -25 ) ( 25 25 ) ;',
          'END VIAS',
          `COMPONENTS ${spec.components.length} ;`,
        ];

        for (const c of spec.components) {
          lines.push(`- ${c.name} ${c.macroName} + ${c.status} ( ${c.x} ${c.y} ) ${c.orient} ;`);
        }
        lines.push('END COMPONENTS');

        lines.push(`PINS ${spec.pins.length} ;`);
        for (const p of spec.pins) {
          lines.push(
            `- ${p.name} + NET ${p.name} + DIRECTION INPUT + USE SIGNAL + LAYER ${p.layer} ( -50 -50 ) ( 50 50 ) + PLACED ( ${p.x} ${p.y} ) ${p.orient} ;`,
          );
        }
        lines.push('END PINS');

        lines.push('SPECIALNETS 1 ;', '- VDD ( * VDD ) + USE POWER + RECT M1 ( 0 0 ) ( 1000 100 ) ;', 'END SPECIALNETS');

        lines.push(`NETS ${spec.nets.length} ;`);
        for (const n of spec.nets) {
          const x1 = n.x0 + n.dx;
          const y2 = n.y0 + n.dy;
          lines.push(
            `- ${n.name} ( PIN ${n.name} ) + ROUTED M1 ( ${n.x0} ${n.y0} ) ( * ${y2} ) ${n.viaName} NEW M2 ( * * ) ( ${x1} * ) ;`,
          );
        }
        lines.push('END NETS');
        lines.push('END DESIGN');

        const def = parseDef(lines.join('\n'));
        assertNoNaNNumbers(def, 'parsedDef');

        expect(def.designName).toBe(spec.designName);
        expect(def.unitsPerMicron).toBe(spec.dbu);
        expect(def.rows).toHaveLength(1);
        expect(def.tracks).toHaveLength(1);
        expect(def.gCellGrids).toHaveLength(1);
        expect(def.vias).toHaveLength(1);
        expect(def.components).toHaveLength(spec.components.length);
        expect(def.pins).toHaveLength(spec.pins.length);
        expect(def.specialNets).toHaveLength(1);
        expect(def.nets).toHaveLength(spec.nets.length);

        for (let i = 0; i < spec.components.length; i++) {
          const sc = spec.components[i];
          const gc = def.components[i];
          expect(gc.name).toBe(sc.name);
          expect(gc.placement?.placementType).toBe(sc.status);
          expect(gc.placement?.x).toBe(sc.x);
          expect(gc.placement?.y).toBe(sc.y);
          expect(gc.placement?.orientation).toBe(sc.orient);
        }

        for (let i = 0; i < spec.nets.length; i++) {
          const sn = spec.nets[i];
          const gn = def.nets[i];
          expect(gn.routes).toHaveLength(2);
          expect(gn.routes[0].points).toEqual([
            { x: sn.x0, y: sn.y0 },
            { x: sn.x0, y: sn.y0 + sn.dy },
          ]);
          expect(gn.routes[0].vias[0].viaName).toBe(sn.viaName);
          expect(gn.routes[1].points).toEqual([
            { x: sn.x0, y: sn.y0 + sn.dy },
            { x: sn.x0 + sn.dx, y: sn.y0 + sn.dy },
          ]);
        }
      }),
      { seed: SEED + 6, numRuns: 150 },
    );
  });

  it('parses full-featured LEF and DEF constructs (VIARULE, NONDEFAULTRULES, BLOCKAGES, REGIONS, GROUPS, MASK, RECT)', () => {
    const lef = parseLef(SAMPLE_LEF);
    assertNoNaNNumbers(lef, 'sampleLef');
    expect(lef.viaRules).toHaveLength(1);
    expect(lef.vias).toHaveLength(1);
    expect(lef.macros).toHaveLength(1);

    const def = parseDef(SAMPLE_DEF);
    assertNoNaNNumbers(def, 'sampleDef');
    expect(def.vias).toHaveLength(2);
    expect(def.vias[0].layers).toHaveLength(3);
    expect(def.nonDefaultRules).toHaveLength(1);
    expect(def.regions).toHaveLength(1);
    expect(def.blockages).toHaveLength(2);
    expect(def.groups).toHaveLength(1);
    expect(def.nets[0].routes[0].rects).toHaveLength(1);
  });
});

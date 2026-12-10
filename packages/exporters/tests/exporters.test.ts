// SPDX-License-Identifier: MIT

import { describe, expect, it, vi } from 'vitest';
import {
  createDefaultLayerStyle,
  type DefData,
  type LefData,
  type LefMacro,
  type LefPin,
} from '@lefdef/core';
import {
  exportCanvasToPngBlob,
  exportCellPinlistToCsv,
  exportLefMacrosToCsv,
  exportLibertyStub,
  exportToSvg,
  exportVerilogStub,
  initializeVoltageConfig,
} from '../src/index';

function createTestPin(name: string, direction: string, useType: string): LefPin {
  return {
    name,
    direction,
    useType,
    shape: '',
    ports: [],
  };
}

function createTestMacro(name: string): LefMacro {
  return {
    name,
    class: 'CORE',
    foreign: '',
    origin: [0, 0],
    sizeX: 1.0,
    sizeY: 1.0,
    symmetry: [],
    site: '',
    pins: [],
    obs: [],
  };
}

function makeLef(macros: LefMacro[]): LefData {
  return {
    units: { databaseMicrons: 1000 },
    sites: [],
    layers: [],
    vias: [],
    viaRules: [],
    macros,
  };
}

describe('@lefdef/exporters Verilog (upstream export_tests.rs port)', () => {
  it('generates single pin module without trailing comma', () => {
    const macro = createTestMacro('TEST_CELL');
    macro.pins.push(createTestPin('A', 'INPUT', 'SIGNAL'));
    const content = exportVerilogStub(makeLef([macro]), 'test_single_pin');

    expect(content).toContain('`timescale 1ns / 1ps');
    expect(content).toContain('`ifndef DEF_TEST_SINGLE_PIN');
    expect(content).toContain('`ifndef SYNTHESIS');
    expect(content).toContain('`celldefine');
    expect(content).toContain('input A       /**< A */');
    expect(content).not.toContain('input A,');
    expect(content).toContain(');');
  });

  it('generates only signal pins with proper comma placement and no PG_EXIST', () => {
    const macro = createTestMacro('TEST_SIGNAL_ONLY');
    for (let i = 0; i < 8; i++) {
      macro.pins.push(createTestPin(`A1P0_IOUT[${i}]`, 'OUTPUT', 'SIGNAL'));
    }
    macro.pins.push(createTestPin('A1P0_IREF', 'INPUT', 'SIGNAL'));
    macro.pins.push(createTestPin('D1P0_EN', 'INPUT', 'SIGNAL'));

    const content = exportVerilogStub(makeLef([macro]), 'test_signal_only');
    expect(content).toContain('    input A1P0_IREF,       /**< A1P0_IREF */');
    expect(content).toContain('    input D1P0_EN,       /**< D1P0_EN */');
    expect(content).toContain('    output [7:0] A1P0_IOUT  /**< A1P0_IOUT[7:0] */');
    expect(content).not.toContain('A1P0_IOUT,');
    expect(content).not.toContain('`ifdef PG_EXIST');
    expect(content).not.toContain('`endif  /* PG_EXIST */');
  });

  it('generates bus pins with [msb:lsb] range', () => {
    const macro = createTestMacro('TEST_BUS');
    for (let i = 0; i < 4; i++) {
      macro.pins.push(createTestPin(`DATA[${i}]`, 'INPUT', 'SIGNAL'));
    }
    macro.pins.push(createTestPin('OUT', 'OUTPUT', 'SIGNAL'));

    const content = exportVerilogStub(makeLef([macro]), 'test_bus');
    expect(content).toContain('input [3:0] DATA');
    expect(content).toContain('output OUT,       /**< OUT */');
    expect(content).not.toContain('output OUT /**< OUT */,');
    expect(content).toContain(');');
  });

  it('generates power pins inside `ifdef PG_EXIST before signal pins and cleans !', () => {
    const macro = createTestMacro('TEST_POWER');
    macro.pins.push(createTestPin('VDD!', 'INOUT', 'POWER'));
    macro.pins.push(createTestPin('VSS!', 'INOUT', 'GROUND'));
    macro.pins.push(createTestPin('A', 'INPUT', 'SIGNAL'));

    const content = exportVerilogStub(makeLef([macro]), 'test_power');
    expect(content).toContain('`ifdef PG_EXIST');
    expect(content).toContain('    inout VDD,       /**< VDD */');
    expect(content).toContain('    inout VSS,       /**< VSS */');
    expect(content).toContain('`endif  /* PG_EXIST */');
    expect(content).toContain('    input A       /**< A */');
    expect(content).not.toContain('input A,');
    expect(content).not.toContain('VDD!');
  });

  it('generates mixed PG_EXIST and signal pins in deterministic order', () => {
    const macro = createTestMacro('TEST_PG_EXIST_MIXED');
    macro.pins.push(createTestPin('VDD', 'INOUT', 'POWER'));
    macro.pins.push(createTestPin('VSS', 'INOUT', 'GROUND'));
    macro.pins.push(createTestPin('CLK', 'INPUT', 'SIGNAL'));
    macro.pins.push(createTestPin('DATA', 'INPUT', 'SIGNAL'));
    macro.pins.push(createTestPin('Q', 'OUTPUT', 'SIGNAL'));

    const content = exportVerilogStub(makeLef([macro]), 'test_pg_exist_mixed');
    expect(content).toContain('input CLK,       /**< CLK */');
    expect(content).toContain('input DATA,       /**< DATA */');
    expect(content).toContain('output Q       /**< Q */');
    expect(content).toContain('`ifdef PG_EXIST');
    expect(content).toContain('    inout VDD,       /**< VDD */');
    expect(content).toContain('    inout VSS,       /**< VSS */');
    expect(content).toContain('`endif  /* PG_EXIST */');
    expect(content.indexOf('`ifdef PG_EXIST')).toBeLessThan(content.indexOf('input CLK'));
  });

  it('generates only-power-pins cell with no comma on last PG port', () => {
    const macro = createTestMacro('POWER_SWITCH');
    macro.pins.push(createTestPin('VDD', 'INOUT', 'POWER'));
    macro.pins.push(createTestPin('VSS', 'INOUT', 'GROUND'));
    macro.pins.push(createTestPin('VDDQ', 'INOUT', 'POWER'));

    const content = exportVerilogStub(makeLef([macro]), 'test_only_power');
    expect(content).toContain('`ifdef PG_EXIST');
    expect(content).toContain('    inout VDD,       /**< VDD */');
    expect(content).toContain('    inout VDDQ,       /**< VDDQ */');
    expect(content).toContain('    inout VSS       /**< VSS */');
    expect(content).not.toContain('VSS,');
    expect(content).toContain('`endif  /* PG_EXIST */');
  });
});

describe('@lefdef/exporters CSV', () => {
  it('exports LEF macros CSV with Micro header, RFC-4180 quoting, and compressed pinlist', () => {
    const macro = createTestMacro('INV_X1');
    macro.sizeX = 1.25;
    macro.sizeY = 2.0;
    macro.pins.push(createTestPin('A', 'INPUT', 'SIGNAL'));
    macro.pins.push(createTestPin('Y', 'OUTPUT', 'SIGNAL'));
    macro.pins.push(createTestPin('VSS', 'INOUT', 'GROUND'));
    macro.pins.push(createTestPin('VDD!', 'INOUT', 'POWER'));
    for (let i = 0; i < 4; i++) {
      macro.pins.push(createTestPin(`BUS[${i}]`, 'INPUT', 'SIGNAL'));
    }

    const csv = exportLefMacrosToCsv(makeLef([macro]));
    const lines = csv.trim().split('\n');
    expect(lines[0]).toBe('Micro,Class,Size,Pins,Area,Pinlist');
    expect(lines[1]).toBe(
      'INV_X1,CORE,1.250 x 2.000,8,2.5,"INOUT:VDD,INOUT:VSS,INPUT:A,OUTPUT:Y,INPUT:BUS[3:0]"',
    );
  });

  it('exports single cell pinlist CSV with compressed buses', () => {
    const macro = createTestMacro('BUF');
    macro.pins.push(createTestPin('VDD', 'INOUT', 'POWER'));
    for (let i = 0; i < 4; i++) {
      macro.pins.push(createTestPin(`D<${i}>`, 'INPUT', 'SIGNAL'));
    }

    const csv = exportCellPinlistToCsv(macro);
    const lines = csv.trim().split('\n');
    expect(lines[0]).toBe('Name,Direction,Type,Width');
    expect(lines[1]).toBe('VDD,INOUT,POWER,1');
    expect(lines[2]).toBe('D[3:0],INPUT,SIGNAL,4');
  });
});

describe('@lefdef/exporters Liberty', () => {
  it('initializes VoltageConfig with smart defaults and exports Liberty stub', () => {
    const cellA = createTestMacro('CELL_A');
    cellA.pins.push(createTestPin('VDD_IO', 'INOUT', 'POWER'));
    cellA.pins.push(createTestPin('VDD!', 'INOUT', 'POWER'));
    cellA.pins.push(createTestPin('VSS', 'INOUT', 'GROUND'));
    cellA.pins.push(createTestPin('IN_ANALOG', 'INPUT', 'SIGNAL'));
    for (let i = 0; i < 4; i++) {
      cellA.pins.push(createTestPin(`DATA[${i}]`, 'OUTPUT', 'SIGNAL'));
    }

    const cellOnlyPg = createTestMacro('DECAP');
    cellOnlyPg.pins.push(createTestPin('VDD', 'INOUT', 'POWER'));
    cellOnlyPg.pins.push(createTestPin('VSS', 'INOUT', 'GROUND'));

    const cellNoPg = createTestMacro('NO_PG');
    cellNoPg.pins.push(createTestPin('SIG', 'INPUT', 'SIGNAL'));

    const lef = makeLef([cellA, cellOnlyPg, cellNoPg]);
    const config = initializeVoltageConfig(lef, 'my_lib');

    expect(config.nomVoltage).toBe(0.8);
    expect(config.selectedRelatedPower).toBe('VDD');
    expect(config.selectedRelatedGround).toBe('VSS');
    expect(config.powerPins).toEqual({ VDD: 0.8, VDD_IO: 0.8 });
    expect(config.groundPins).toEqual({ VSS: 0 });
    expect(config.selectedPins).toContain('DATA[3:0]');

    config.pinIsAnalog['IN_ANALOG'] = true;
    config.pinIsPad['IN_ANALOG'] = true;

    const lib = exportLibertyStub(lef, config);
    expect(lib).toContain('library (my_lib)  {');
    expect(lib).toContain('nom_voltage     : 0.800;');
    expect(lib).toContain('operating_conditions("typical"){');
    expect(lib).toContain('type (DATA4B)  {');
    expect(lib).toContain('voltage_map(VDD, 0.8);');
    expect(lib).toContain('voltage_map(VSS, 0);');
    expect(lib).toContain('pad_cell        : true;');
    expect(lib).toContain('pg_pin(VDD)  {');
    expect(lib).toContain('pg_type : primary_power ;');
    // Unused PG pin VDD_IO becomes regular inout pin
    expect(lib).toContain('pin(VDD_IO)  {\n           direction : inout;');
    expect(lib).toContain('is_analog : true ;');
    expect(lib).toContain('is_pad : true ;');
    expect(lib).toContain('bus(DATA) {\n        bus_type       : "DATA4B";');
    expect(lib).toContain('pin (DATA[3]) {');

    // NO_PG cell should not reference missing VDD/VSS
    const noPgSection = lib.slice(lib.indexOf('cell (NO_PG)'), lib.indexOf('end of cell NO_PG'));
    expect(noPgSection).not.toContain('related_power_pin');
    expect(noPgSection).not.toContain('related_ground_pin');

    // DECAP (only PG pins) treats power pins as inout signal pins
    const decapSection = lib.slice(lib.indexOf('cell (DECAP)'), lib.indexOf('end of cell DECAP'));
    expect(decapSection).not.toContain('pg_pin(');
    expect(decapSection).toContain('direction : inout;');
  });
});

describe('@lefdef/exporters SVG & PNG', () => {
  it('renders LEF mode SVG with hatched patterns, evenodd polygon holes, and dashed OBS', () => {
    const macro = createTestMacro('MACRO_HOLE');
    macro.sizeX = 4;
    macro.sizeY = 4;
    macro.pins.push({
      name: 'P',
      direction: 'INPUT',
      useType: 'SIGNAL',
      shape: '',
      ports: [
        {
          rects: [{ layer: 'M1', xl: 0.2, yl: 0.2, xh: 1.0, yh: 1.0 }],
          polygons: [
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
          ],
          paths: [],
        },
      ],
    });
    macro.obs.push({
      rects: [{ layer: 'M1', xl: 0.1, yl: 3.0, xh: 3.9, yh: 3.8 }],
      polygons: [],
    });

    const m1Pin = createDefaultLayerStyle('M1.PIN');
    m1Pin.fillMode = 'hatched';
    const m1Obs = createDefaultLayerStyle('M1.OBS');
    m1Obs.visible = true;
    const m2Pin = createDefaultLayerStyle('M2.PIN');

    const svg = exportToSvg({
      lefFiles: [makeLef([macro])],
      mode: 'lef',
      layerStyles: {
        'M1.PIN': m1Pin,
        'M1.OBS': m1Obs,
        'M2.PIN': m2Pin,
      },
      selectedCells: ['MACRO_HOLE'],
      includeScaleBar: true,
    });

    expect(svg).toContain('<svg xmlns="http://www.w3.org/2000/svg"');
    expect(svg).toContain('<pattern id="hatch-1"');
    expect(svg).toContain('fill="url(#hatch-1)"');
    expect(svg).toContain('fill-rule="evenodd"');
    expect(svg).toContain('stroke-dasharray=');
    expect(svg).toContain('class="scale-bar"');
  });

  it('renders DEF mode SVG with dieArea, components, routes, vias, pins, measurements, and DRC overlays', () => {
    const macro = createTestMacro('INVX1');
    macro.sizeX = 1;
    macro.sizeY = 2;

    const def: DefData = {
      designName: 'chip',
      dividerChar: '/',
      busBitChars: '[]',
      unitsPerMicron: 1000,
      dieAreaPoints: [
        [0, 0],
        [10000, 10000],
      ],
      rows: [],
      tracks: [],
      gCellGrids: [],
      vias: [
        {
          name: 'VIA12',
          pattern: '',
          layers: [
            { layerName: 'M1', rects: [{ layer: 'M1', xl: -50, yl: -50, xh: 50, yh: 50 }], polygons: [] },
            { layerName: 'M2', rects: [{ layer: 'M2', xl: -50, yl: -50, xh: 50, yh: 50 }], polygons: [] },
          ],
        },
      ],
      nonDefaultRules: [],
      regions: [],
      components: [
        {
          name: 'U1',
          macroName: 'INVX1',
          placement: { placementType: 'PLACED', x: 2000, y: 2000, orientation: 'N' },
          properties: [],
        },
      ],
      pins: [
        {
          name: 'IN_LEFT',
          net: 'n1',
          useType: 'SIGNAL',
          status: 'FIXED',
          direction: 'INPUT',
          orient: 'N',
          x: 0,
          y: 5000,
          rects: [{ layer: 'M1', xl: 0, yl: -100, xh: 200, yh: 100 }],
          polygons: [],
          ports: [],
        },
      ],
      blockages: [],
      specialNets: [],
      nets: [
        {
          name: 'n1',
          connections: [],
          pinCount: 1,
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
                { x: 0, y: 5000 },
                { x: 3000, y: 5000 },
              ],
              vias: [{ viaName: 'VIA12', x: 3000, y: 5000 }],
              rects: [],
            },
          ],
        },
      ],
      groups: [],
    };

    const svg = exportToSvg({
      lefFiles: [makeLef([macro])],
      def,
      mode: 'def',
      layerStyles: {},
      showDieArea: true,
      showComponentText: true,
      showPinText: true,
      measurements: [
        { id: 'm1', kind: 'ruler', start: [1, 1], end: [4, 5], visible: true },
      ],
      drcViolations: [
        {
          id: 'v1',
          rule: 'MIN_SPACING',
          severity: 'error',
          layer: 'M1',
          message: 'Spacing violation',
          bbox: { minX: 2, minY: 4, maxX: 2.5, maxY: 4.5 },
          objects: ['n1'],
        },
      ],
    });

    expect(svg).toContain('U1');
    expect(svg).toContain('IN_LEFT');
    expect(svg).toContain('text-anchor="start"'); // left edge smart pin label
    expect(svg).toContain('stroke-linecap="round"');
    expect(svg).toContain('class="measurement-ruler"');
    expect(svg).toContain('class="drc-violation"');
    expect(svg).toContain('MIN_SPACING: Spacing violation');
  });

  it('exports PNG Blob via supersampled canvasFactory', async () => {
    const scaleSpy = vi.fn();
    const fillRectSpy = vi.fn();
    const drawSpy = vi.fn();
    const expectedBlob = new Blob(['png-bytes'], { type: 'image/png' });

    const blob = await exportCanvasToPngBlob({
      width: 400,
      height: 300,
      scale: 2,
      background: 'light',
      includeScaleBar: true,
      worldWidthMicrons: 50,
      draw: drawSpy,
      canvasFactory: (pw, ph) => {
        expect(pw).toBe(800);
        expect(ph).toBe(600);
        const mockCtx = {
          save: vi.fn(),
          restore: vi.fn(),
          scale: scaleSpy,
          fillRect: fillRectSpy,
          clearRect: vi.fn(),
          beginPath: vi.fn(),
          moveTo: vi.fn(),
          lineTo: vi.fn(),
          stroke: vi.fn(),
          fillText: vi.fn(),
          fillStyle: '',
          strokeStyle: '',
          lineWidth: 1,
          font: '',
          textAlign: 'left',
          textBaseline: 'alphabetic',
        };
        return {
          width: pw,
          height: ph,
          getContext: () => mockCtx as unknown as CanvasRenderingContext2D,
          convertToBlob: async () => expectedBlob,
        };
      },
    });

    expect(blob).toBe(expectedBlob);
    expect(scaleSpy).toHaveBeenCalledWith(2, 2);
    expect(fillRectSpy).toHaveBeenCalledWith(0, 0, 400, 300);
    expect(drawSpy).toHaveBeenCalledOnce();
  });
});

// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import type { LefData, LefMacro, LefPin } from '@lefdef/core';
import {
  exportCellPinlistToCsv,
  exportLefMacrosToCsv,
  exportLibertyStub,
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

describe('upstream export_tests.rs parity', () => {
  it('test_verilog_generation_single_pin', () => {
    const m = createTestMacro('TEST_CELL');
    m.pins.push(createTestPin('A', 'INPUT', 'SIGNAL'));

    const content = exportVerilogStub(makeLef([m]), 'test_single_pin');
    expect(content).toContain('input A       /**< A */');
    expect(content).not.toContain('input A,');
    expect(content).toContain(');');
  });

  it('test_verilog_generation_only_signal_pins', () => {
    const m = createTestMacro('TEST_SIGNAL_ONLY');
    for (let i = 0; i < 8; i++) {
      m.pins.push(createTestPin(`A1P0_IOUT[${i}]`, 'OUTPUT', 'SIGNAL'));
    }
    m.pins.push(createTestPin('A1P0_IREF', 'INPUT', 'SIGNAL'));
    m.pins.push(createTestPin('D1P0_EN', 'INPUT', 'SIGNAL'));

    const content = exportVerilogStub(makeLef([m]), 'test_signal_only');
    expect(content).toContain('    input A1P0_IREF,       /**< A1P0_IREF */');
    expect(content).toContain('    input D1P0_EN,       /**< D1P0_EN */');
    expect(content).toContain('    output [7:0] A1P0_IOUT  /**< A1P0_IOUT[7:0] */');
    expect(content).not.toContain('A1P0_IOUT,');
    expect(content).not.toContain('`ifdef PG_EXIST');
    expect(content).not.toContain('`endif  /* PG_EXIST */');
  });

  it('test_verilog_generation_bus_pins', () => {
    const m = createTestMacro('TEST_BUS');
    for (let i = 0; i < 4; i++) {
      m.pins.push(createTestPin(`DATA[${i}]`, 'INPUT', 'SIGNAL'));
    }
    m.pins.push(createTestPin('OUT', 'OUTPUT', 'SIGNAL'));

    const content = exportVerilogStub(makeLef([m]), 'test_bus');
    expect(content).toContain('input [3:0] DATA');
    expect(content).toContain('output OUT,       /**< OUT */');
    expect(content).not.toContain('output OUT /**< OUT */,');
    expect(content).toContain(');');
  });

  it('test_verilog_generation_power_pins', () => {
    const m = createTestMacro('TEST_POWER');
    m.pins.push(createTestPin('VDD', 'INOUT', 'POWER'));
    m.pins.push(createTestPin('VSS', 'INOUT', 'GROUND'));
    m.pins.push(createTestPin('A', 'INPUT', 'SIGNAL'));

    const content = exportVerilogStub(makeLef([m]), 'test_power');
    expect(content).toContain('`ifdef PG_EXIST');
    expect(content).toContain('    inout VDD,       /**< VDD */');
    expect(content).toContain('    inout VSS,       /**< VSS */');
    expect(content).toContain('`endif  /* PG_EXIST */');
    expect(content).toContain('    input A       /**< A */');
    expect(content).not.toContain('input A,');
    expect(content).toContain(');');
  });

  it('test_verilog_generation_pg_exist_mixed_pins', () => {
    const m = createTestMacro('TEST_PG_EXIST_MIXED');
    m.pins.push(createTestPin('VDD', 'INOUT', 'POWER'));
    m.pins.push(createTestPin('VSS', 'INOUT', 'GROUND'));
    m.pins.push(createTestPin('CLK', 'INPUT', 'SIGNAL'));
    m.pins.push(createTestPin('DATA', 'INPUT', 'SIGNAL'));
    m.pins.push(createTestPin('Q', 'OUTPUT', 'SIGNAL'));

    const content = exportVerilogStub(makeLef([m]), 'test_pg_exist_mixed');
    expect(content).toContain('input CLK,       /**< CLK */');
    expect(content).toContain('input DATA,       /**< DATA */');
    expect(content).toContain('output Q       /**< Q */');
    expect(content).toContain('`ifdef PG_EXIST');
    expect(content).toContain('    inout VDD,       /**< VDD */');
    expect(content).toContain('    inout VSS,       /**< VSS */');
    expect(content).toContain('`endif  /* PG_EXIST */');
  });

  it('test_verilog_generation_only_power_pins', () => {
    const m = createTestMacro('POWER_SWITCH');
    m.pins.push(createTestPin('VDD', 'INOUT', 'POWER'));
    m.pins.push(createTestPin('VSS', 'INOUT', 'GROUND'));
    m.pins.push(createTestPin('VDDQ', 'INOUT', 'POWER'));

    const content = exportVerilogStub(makeLef([m]), 'test_only_power');
    expect(content).toContain('`ifdef PG_EXIST');
    expect(content).toContain('    inout VDD,       /**< VDD */');
    expect(content).toContain('    inout VDDQ,       /**< VDDQ */');
    expect(content).toContain('    inout VSS       /**< VSS */');
    expect(content).not.toContain('VSS,');
    expect(content).toContain('`endif  /* PG_EXIST */');
  });

  it('test_verilog_generation_pg_and_signal_pins', () => {
    const m = createTestMacro('current_source_1to8');
    for (let i = 0; i < 8; i++) {
      m.pins.push(createTestPin(`A1P0_IOUT[${i}]`, 'OUTPUT', 'SIGNAL'));
    }
    m.pins.push(createTestPin('AVDD1P0', 'INOUT', 'POWER'));
    m.pins.push(createTestPin('AVSS', 'INOUT', 'GROUND'));
    m.pins.push(createTestPin('A1P0_IREF', 'INPUT', 'SIGNAL'));
    m.pins.push(createTestPin('D1P0_EN', 'INPUT', 'SIGNAL'));

    const content = exportVerilogStub(makeLef([m]), 'test_pg_and_signal');
    expect(content).toContain('`ifdef PG_EXIST');
    expect(content).toContain('    inout AVDD1P0,       /**< AVDD1P0 */');
    expect(content).toContain('    inout AVSS,       /**< AVSS */');
    expect(content).toContain('`endif  /* PG_EXIST */');
    expect(content).toContain('    input A1P0_IREF,       /**< A1P0_IREF */');
    expect(content).toContain('    input D1P0_EN,       /**< D1P0_EN */');
    expect(content).toContain('    output [7:0] A1P0_IOUT  /**< A1P0_IOUT[7:0] */');
    expect(content).not.toContain('A1P0_IOUT,');
  });

  it('validates syntax structure for SYNTAX_TEST (iverilog scenario)', () => {
    const m = createTestMacro('SYNTAX_TEST');
    m.pins.push(createTestPin('VDD', 'INOUT', 'POWER'));
    m.pins.push(createTestPin('VSS', 'INOUT', 'GROUND'));
    m.pins.push(createTestPin('A', 'INPUT', 'SIGNAL'));
    for (let i = 0; i < 4; i++) {
      m.pins.push(createTestPin(`DATA[${i}]`, 'INPUT', 'SIGNAL'));
    }
    m.pins.push(createTestPin('Y', 'OUTPUT', 'SIGNAL'));

    const content = exportVerilogStub(makeLef([m]), 'test_iverilog_syntax');
    expect(content).toContain('`ifndef DEF_TEST_IVERILOG_SYNTAX');
    expect(content).toContain('`define DEF_TEST_IVERILOG_SYNTAX');
    expect(content).toContain('module SYNTAX_TEST (');
    expect(content).toContain('    inout VDD,       /**< VDD */');
    expect(content).toContain('    inout VSS,       /**< VSS */');
    expect(content).toContain('    input A,       /**< A */');
    expect(content).toContain('    output Y,       /**< Y */');
    expect(content).toContain('    input [3:0] DATA  /**< DATA[3:0] */');
    expect(content).not.toContain('input [3:0] DATA,');
    expect(content).toContain('`endif  /* DEF_TEST_IVERILOG_SYNTAX */');
  });
});

describe('upstream voltage_dialog.rs & export.rs Liberty/CSV parity', () => {
  it('test_initialize_config_single_pin', () => {
    const m = createTestMacro('TEST_MACRO');
    m.pins.push({
      name: 'VDD',
      useType: 'POWER',
      direction: 'INOUT',
      shape: 'ABUTMENT',
      ports: [],
    });
    m.pins.push({
      name: 'VSS',
      useType: 'GROUND',
      direction: 'INOUT',
      shape: 'ABUTMENT',
      ports: [],
    });

    const config = initializeVoltageConfig(makeLef([m]));
    expect(config.selectedRelatedPower).toBe('VDD');
    expect(config.selectedRelatedGround).toBe('VSS');
    expect(config.powerPins).toEqual({ VDD: 0.8 });
    expect(config.groundPins).toEqual({ VSS: 0.0 });
    expect(config.nomVoltage).toBe(0.8);
    expect(config.libName).toBe('lef_cells');
  });

  it('matches upstream CSV and Liberty formatting on empty-pin and multi-pin macros', () => {
    const emptyMacro = createTestMacro('EMPTY_CELL');
    emptyMacro.sizeX = 2.0;
    emptyMacro.sizeY = 3.0;

    const lef = makeLef([emptyMacro]);
    const csv = exportLefMacrosToCsv(lef);
    expect(csv).toBe('Micro,Class,Size,Pins,Area,Pinlist\nEMPTY_CELL,CORE,2.000 x 3.000,0,6,\n');

    const pinCsv = exportCellPinlistToCsv(emptyMacro);
    expect(pinCsv).toBe('Name,Direction,Type,Width\n');

    const cfg = initializeVoltageConfig(lef);
    const lib = exportLibertyStub(lef, cfg);
    expect(lib).toContain('   map_only        : true;\n\n}  /* end of cell EMPTY_CELL */');
  });
});

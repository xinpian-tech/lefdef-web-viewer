// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import {
  generateLargeDesignBenchmark,
  SAMPLE_SUITES,
} from './sampleDesigns';

describe('SAMPLE_SUITES', () => {
  it('defines all three built-in sample suites with valid metadata and files', () => {
    expect(SAMPLE_SUITES).toHaveLength(3);
    const ids = SAMPLE_SUITES.map((s) => s.id);
    expect(ids).toEqual(['gcd_stdcell', 'mixed_signal_soc', 'drc_showcase']);

    for (const suite of SAMPLE_SUITES) {
      expect(suite.name.length).toBeGreaterThan(0);
      expect(suite.description.length).toBeGreaterThan(0);
      expect(suite.tags.length).toBeGreaterThan(0);
      expect(suite.files.length).toBeGreaterThanOrEqual(2);
      for (const file of suite.files) {
        expect(file.name.length).toBeGreaterThan(0);
        expect(file.content.length).toBeGreaterThan(100);
      }
    }
  });

  it('includes complete Tech LEF and routed DEF features in gcd_stdcell', () => {
    const suite = SAMPLE_SUITES.find((s) => s.id === 'gcd_stdcell');
    expect(suite).toBeDefined();
    const lef = suite!.files.find((f) => f.name === 'tech_and_cells.lef')?.content ?? '';
    const def = suite!.files.find((f) => f.name === 'alu_core.def')?.content ?? '';

    expect(lef).toContain('DATABASE MICRONS 2000');
    expect(lef).toContain('MANUFACTURINGGRID 0.005');
    expect(lef).toContain('SITE core');
    for (const layer of ['M1', 'M2', 'M3', 'M4']) {
      expect(lef).toContain(`LAYER ${layer}`);
    }
    expect(lef).toContain('VIARULE');
    for (const macro of ['INVX1', 'NAND2X1', 'NOR2X1', 'BUFX1', 'DFFX1', 'MUX2X1']) {
      expect(lef).toContain(`MACRO ${macro}`);
    }
    expect(lef).toContain('POLYGON');
    expect(lef).toContain('VDD!');
    expect(lef).toContain('VSS!');
    expect(lef).toContain('OBS');

    expect(def).toContain('UNITS DISTANCE MICRONS 2000');
    expect(def).toContain('DIEAREA ( 0 0 ) ( 120000 80000 )');
    expect(def).toContain('COMPONENTS 24 ;');
    expect(def).toContain('PINS 14 ;');
    expect(def).toContain('SPECIALNETS 2 ;');
    expect(def).toContain('FOLLOWPIN');
    expect(def).toContain('STRIPE');
    expect(def).toContain(' * ');
    expect(def).toContain('NEW M');
  });

  it('exercises polygon die, macros, all 8 DEF orientations, and .lyp in mixed_signal_soc', () => {
    const suite = SAMPLE_SUITES.find((s) => s.id === 'mixed_signal_soc');
    expect(suite).toBeDefined();
    const lef = suite!.files.find((f) => f.name === 'soc_macros.lef')?.content ?? '';
    const def = suite!.files.find((f) => f.name === 'soc_top.def')?.content ?? '';
    const lyp = suite!.files.find((f) => f.name === 'soc_layers.lyp')?.content ?? '';

    expect(lef).toContain('MACRO SRAM_64x32');
    expect(lef).toContain('CLASS BLOCK');
    expect(lef).toContain('MACRO PLL_ANALOG');
    expect(lef).toContain('MACRO IO_PAD');
    expect(lef).toContain('DIN[7]');
    expect(lef).toContain('DOUT[7]');
    expect(lef).toContain('ADDR[5]');

    // 6-vertex L-shaped DIEAREA
    const dieLine = def.split('\n').find((l) => l.startsWith('DIEAREA'));
    expect(dieLine).toBeDefined();
    const vertices = dieLine!.match(/\(\s*-?\d+\s+-?\d+\s*\)/g) ?? [];
    expect(vertices).toHaveLength(6);

    expect(def).toContain('REGIONS 2 ;');
    expect(def).toContain('BLOCKAGES 2 ;');

    const compSection = def.slice(
      def.indexOf('COMPONENTS'),
      def.indexOf('END COMPONENTS'),
    );
    const compLines = compSection.split('\n').filter((l) => l.startsWith('- '));
    expect(compLines.length).toBeGreaterThanOrEqual(70);

    for (const orient of ['N', 'S', 'E', 'W', 'FN', 'FS', 'FE', 'FW']) {
      const hasOrient = compLines.some((l) => l.endsWith(` ${orient} ;`));
      expect(hasOrient, `Expected orientation ${orient}`).toBe(true);
    }

    expect(lyp).toContain('<layer-properties>');
    for (const layerName of ['POLY', 'M1', 'M2', 'M3', 'M4', 'M5', 'VIA1', 'VIA2', 'VIA3', 'VIA4', 'OBS']) {
      expect(lyp).toContain(`<name>${layerName}</name>`);
    }
  });

  it('includes all 7 intentional DRC showcase cases in drc_showcase', () => {
    const suite = SAMPLE_SUITES.find((s) => s.id === 'drc_showcase');
    expect(suite).toBeDefined();
    const lef = suite!.files.find((f) => f.name === 'drc_rules.lef')?.content ?? '';
    const def = suite!.files.find((f) => f.name === 'drc_test.def')?.content ?? '';

    expect(lef).toContain('MANUFACTURINGGRID 0.005');
    expect(lef).toContain('MINWIDTH 0.140');
    expect(lef).toContain('SPACING 0.160');

    expect(def).toContain('ROUTED M1 80');
    expect(def).toContain('n_space_a');
    expect(def).toContain('n_space_b');
    expect(def).toContain('sig_a');
    expect(def).toContain('sig_b');
    expect(def).toContain('u_ovlp_1');
    expect(def).toContain('u_ovlp_2');
    expect(def).toContain('u_out_of_die');
    expect(def).toContain('UNKNOWN_CELL_X9');
    expect(def).toContain('+ UNPLACED');
  });
});

describe('generateLargeDesignBenchmark', () => {
  it('deterministically generates 25,000 components, rows, specialnets, and ~2,500 routed nets quickly', () => {
    const t0 = performance.now();
    const filesA = generateLargeDesignBenchmark(25000);
    const elapsedMs = performance.now() - t0;
    const filesB = generateLargeDesignBenchmark(25000);

    expect(elapsedMs).toBeLessThan(300);
    expect(filesA).toHaveLength(2);
    expect(filesA[0].name).toBe('bench_cells.lef');
    expect(filesA[1].name).toBe('bench_25k.def');

    // Deterministic output
    expect(filesA[0].content).toBe(filesB[0].content);
    expect(filesA[1].content).toBe(filesB[1].content);

    const lef = filesA[0].content;
    for (const macro of ['INV_X1', 'NAND2_X1', 'BUF_X2', 'DFF_X1']) {
      expect(lef).toContain(`MACRO ${macro}`);
    }

    const def = filesA[1].content;
    expect(def).toContain('COMPONENTS 25000 ;');
    expect(def).toContain('- u_0 ');
    expect(def).toContain('- u_24999 ');
    expect(def).toContain('SPECIALNETS 2 ;');
    expect(def).toContain('FOLLOWPIN');
    expect(def).toContain('STRIPE');
    expect(def).toContain('NETS 2500 ;');

    const compSection = def.slice(
      def.indexOf('COMPONENTS 25000 ;'),
      def.indexOf('END COMPONENTS'),
    );
    const compLines = compSection.split('\n').filter((l) => l.startsWith('- u_'));
    expect(compLines).toHaveLength(25000);
  });
});

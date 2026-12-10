// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { parseDef } from '../src/defParser';

describe('defParser', () => {
  it('parses basic DEF design, components, pins, and nets', () => {
    const defContent = `
VERSION 5.8 ;
NAMESCASESENSITIVE ON ;
DIVIDERCHAR "/" ;
BUSBITCHARS "[]" ;

DESIGN simple_design ;
UNITS DISTANCE MICRONS 2000 ;

DIEAREA ( 0 0 ) ( 100000 100000 ) ;

COMPONENTS 3 ;
    - INV1 INVX1 + PLACED ( 10000 20000 ) N ;
    - NAND1 NAND2X1 + PLACED ( 30000 20000 ) N ;
    - BUF1 BUFX1 + PLACED ( 50000 20000 ) N ;
END COMPONENTS

PINS 3 ;
    - IN1 + NET IN1 + DIRECTION INPUT + FIXED ( 5000 50000 ) N + LAYER M1 ( 0 0 ) ( 200 200 ) ;
    - IN2 + NET IN2 + DIRECTION INPUT + FIXED ( 5000 60000 ) N + LAYER M1 ( 0 0 ) ( 200 200 ) ;
    - OUT1 + NET OUT1 + DIRECTION OUTPUT + FIXED ( 95000 50000 ) N + LAYER M1 ( 0 0 ) ( 200 200 ) ;
END PINS

NETS 4 ;
    - IN1 ( PIN IN1 ) ( INV1 A ) ;
    - IN2 ( PIN IN2 ) ( NAND1 A ) ;
    - net1 ( INV1 Y ) ( NAND1 B ) ;
    - OUT1 ( PIN OUT1 ) ( NAND1 Y ) ( BUF1 A ) ;
END NETS

VIAS 1 ;
    - VIA12 + RECT M1 ( 0 0 ) ( 200 200 ) + RECT M2 ( 0 0 ) ( 200 200 ) ;
END VIAS

END DESIGN
`;

    const def = parseDef(defContent);
    expect(def.version).toBe('5.8');
    expect(def.designName).toBe('simple_design');
    expect(def.dividerChar).toBe('/');
    expect(def.busBitChars).toBe('[]');
    expect(def.unitsPerMicron).toBe(2000);
    expect(def.dieAreaPoints).toEqual([
      [0, 0],
      [100000, 100000],
    ]);
    expect(def.components).toHaveLength(3);
    expect(def.components[0].placement).toEqual({
      placementType: 'PLACED',
      x: 10000,
      y: 20000,
      orientation: 'N',
    });
    expect(def.pins).toHaveLength(3);
    expect(def.pins[0].rects[0]).toEqual({
      layer: 'M1',
      xl: 0,
      yl: 0,
      xh: 200,
      yh: 200,
    });
    expect(def.nets).toHaveLength(4);
    expect(def.nets[0].connections).toEqual([
      { instance: 'PIN', pin: 'IN1', isPin: true },
      { instance: 'INV1', pin: 'A', isPin: false },
    ]);
    expect(def.vias).toHaveLength(1);
    expect(def.vias[0].layers).toHaveLength(2);
  });

  it('parses complex DEF with ROWS, TRACKS, GCELLGRID, HALO, ROUTINGHALO, UNPLACED, and properties', () => {
    const defContent = `
VERSION 5.8 ;
DESIGN complex_design ;
UNITS DISTANCE MICRONS 2000 ;
DIEAREA ( 0 0 ) ( 0 1000 ) ( 500 1000 ) ( 500 500 ) ( 1000 500 ) ( 1000 0 ) ;

ROW TOP_ROW core 0 4000 FS DO 50 BY 1 STEP 2000 0 ;

ROWS 2 ;
    - ROW1 core 0 0 N DO 100 BY 1 STEP 2000 2000 ;
    - ROW2 core 0 2000 N DO 100 BY 1 STEP 2000 2000 ;
END ROWS

GCELLGRID X 0 DO 10 STEP 20000 ;
GCELLGRID Y 0 DO 10 STEP 20000 ;

TRACKS X 0 DO 200 STEP 1000 MASK 1 LAYER M1 M3 ;
TRACKS Y 0 DO 200 STEP 1000 LAYER M2 ;

COMPONENTS 5 ;
    - INV1 INVX1
      + SOURCE USER
      + WEIGHT 1.5
      + PLACED ( 10000 20000 ) N ;
    - DFF1 DFFX1
      + ROUTINGHALO 200 200 200 200
      + HALO SOFT 10 20 30 40
      + PLACED ( 70000 20000 ) FW ;
    - MUX1 MUX2X1
      + ROUTINGHALO 500 M1 M3
      + PROPERTY DP_SIZE 2
      + PROPERTY POWER_DOMAIN "PD1"
      + FIXED ( 90000 20000 ) FE ;
    - UNPL1 INVX1 + UNPLACED ;
    - net#comp MACRO1 + SOURCE DIST + COVER ( 100 200 ) S ;
END COMPONENTS

REGIONS 1 ;
    - reg1 ( 0 0 ) ( 50000 50000 ) + TYPE FENCE ;
END REGIONS

GROUPS 1 ;
    - grp1 INV* DFF* + REGION reg1 ;
END GROUPS

BLOCKAGES 2 ;
    - LAYER M1 + SPACING 200 RECT ( 1000 1000 ) ( 5000 5000 ) ;
    - PLACEMENT + SOFT RECT ( 10000 10000 ) ( 20000 20000 ) ;
END BLOCKAGES

END DESIGN
`;

    const def = parseDef(defContent);
    expect(def.dieAreaPoints).toHaveLength(6);
    expect(def.rows).toHaveLength(3);
    expect(def.rows[0].name).toBe('TOP_ROW');
    expect(def.rows[0].orient).toBe('FS');
    expect(def.rows[1].name).toBe('ROW1');

    expect(def.gCellGrids).toHaveLength(2);
    expect(def.tracks).toHaveLength(2);
    expect(def.tracks[0]).toEqual({
      direction: 'X',
      offset: 0,
      num: 200,
      step: 1000,
      mask: 1,
      layers: ['M1', 'M3'],
    });

    expect(def.components).toHaveLength(5);
    const dff1 = def.components[1];
    expect(dff1.routingHalo).toEqual([200, 200, 200, 200]);
    expect(dff1.halo).toEqual({ left: 10, bottom: 20, right: 30, top: 40, soft: true });

    const mux1 = def.components[2];
    expect(mux1.routingHaloRule).toEqual({ haloDist: 500, minLayer: 'M1', maxLayer: 'M3' });
    expect(mux1.properties).toEqual([
      ['DP_SIZE', '2'],
      ['POWER_DOMAIN', 'PD1'],
    ]);

    expect(def.components[3].placement).toEqual({
      placementType: 'UNPLACED',
      x: 0,
      y: 0,
      orientation: 'N',
    });
    expect(def.components[4].name).toBe('net#comp');

    expect(def.regions).toEqual([
      { name: 'reg1', regionType: 'FENCE', rects: [[0, 0, 50000, 50000]] },
    ]);
    expect(def.groups).toEqual([{ name: 'grp1', patterns: ['INV*', 'DFF*'], region: 'reg1' }]);
    expect(def.blockages).toHaveLength(2);
    expect(def.blockages[0].kind).toBe('LAYER');
    expect(def.blockages[0].layer).toBe('M1');
    expect(def.blockages[0].spacing).toBe(200);
    expect(def.blockages[1].kind).toBe('PLACEMENT');
    expect(def.blockages[1].soft).toBe(true);
  });

  it('synthesizes renderable layers for VIARULE-generated DEF vias and parses multi-port PINS', () => {
    const defContent = `
VERSION 5.8 ;
DESIGN via_pin_test ;

VIAS 1 ;
    - VIA12_2x1
      + VIARULE M1_M2
      + CUTSIZE 100 100
      + LAYERS M1 VIA1 M2
      + CUTSPACING 100 100
      + ENCLOSURE 50 20 20 50
      + ROWCOL 1 2 ;
END VIAS

PINS 1 ;
    - multi_pin + NET multi_pin + DIRECTION INOUT + USE SIGNAL
      + PORT
        + LAYER M1 ( -50 -50 ) ( 50 50 )
        + PLACED ( 1000 2000 ) N
      + PORT
        + LAYER M2 MASK 1 ( -60 -60 ) ( 60 60 )
        + FIXED ( 3000 4000 ) S ;
END PINS

END DESIGN
`;

    const def = parseDef(defContent);
    expect(def.vias).toHaveLength(1);
    const via = def.vias[0];
    expect(via.viaRule).toBe('M1_M2');
    expect(via.layers).toHaveLength(3);
    // 1x2 cut array: total width = 2*100 + 1*100 = 300 -> [-150, 150], height = 100 -> [-50, 50]
    expect(via.layers[0].layerName).toBe('M1');
    expect(via.layers[0].rects[0]).toEqual({
      layer: 'M1',
      xl: -200,
      yl: -70,
      xh: 200,
      yh: 70,
    });
    expect(via.layers[1].layerName).toBe('VIA1');
    expect(via.layers[1].rects).toHaveLength(2);
    expect(via.layers[2].layerName).toBe('M2');
    expect(via.layers[2].rects[0]).toEqual({
      layer: 'M2',
      xl: -170,
      yl: -100,
      xh: 170,
      yh: 100,
    });

    expect(def.pins).toHaveLength(1);
    const pin = def.pins[0];
    expect(pin.ports).toHaveLength(2);
    expect(pin.rects).toHaveLength(2);
    expect(pin.ports[1].rects[0].mask).toBe(1);
    expect(pin.ports[1].placement).toEqual({
      placementType: 'FIXED',
      x: 3000,
      y: 4000,
      orientation: 'S',
    });
  });
});

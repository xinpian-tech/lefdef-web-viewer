// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { parseLef } from '../src/lefParser';

describe('lefParser', () => {
  it('parses basic macro, units, and routing layer', () => {
    const lefContent = `
VERSION 5.8 ;
NAMESCASESENSITIVE ON ;
BUSBITCHARS "[]" ;
DIVIDERCHAR "/" ;
MANUFACTURINGGRID 0.005 ;

UNITS
   DATABASE MICRONS 2000 ;
   CAPACITANCE PICOFARADS 1 ;
   RESISTANCE OHMS 1000 ;
END UNITS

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
   SPACING 0.15 ENDOFLINE 0.2 WITHIN 0.05 ;
   RESISTANCE RPERSQ 0.12 ;
   CAPACITANCE CPERSQDIST 0.0002 ;
   EDGECAPACITANCE 0.0001 ;
   THICKNESS 0.3 ;
   HEIGHT 0.5 ;
END M1

MACRO INVERTER
   CLASS CORE ;
   FOREIGN INVERTER_G 0.0 0.0 ;
   ORIGIN 0 0 ;
   SIZE 1.0 BY 1.2 ;
   SYMMETRY X Y ;
   SITE core ;
   EEQ INV_EQ ;

   PIN A
      DIRECTION INPUT ;
      USE SIGNAL ;
      PORT
         LAYER M1 ;
         RECT 0.1 0.4 0.3 0.6 ;
      END
   END A

   PIN Y
      DIRECTION OUTPUT ;
      USE SIGNAL ;
      PORT
         LAYER M1 ;
         RECT 1.1 0.4 1.3 0.6 ;
      END
   END Y

   OBS
      LAYER M1 ;
      RECT 0.0 0.0 1.0 0.2 ;
   END
END INVERTER

END LIBRARY
`;

    const lef = parseLef(lefContent);
    expect(lef.version).toBe('5.8');
    expect(lef.namesCaseSensitive).toBe(true);
    expect(lef.busBitChars).toBe('[]');
    expect(lef.dividerChar).toBe('/');
    expect(lef.manufacturingGrid).toBe(0.005);
    expect(lef.units.databaseMicrons).toBe(2000);
    expect(lef.units.capacitancePicofarads).toBe(1);
    expect(lef.units.resistanceOhms).toBe(1000);

    expect(lef.sites).toHaveLength(1);
    expect(lef.sites[0]).toEqual({
      name: 'core',
      siteClass: 'CORE',
      symmetry: ['Y'],
      sizeX: 0.2,
      sizeY: 1.2,
    });

    expect(lef.layers).toHaveLength(1);
    const m1 = lef.layers[0];
    expect(m1.name).toBe('M1');
    expect(m1.type).toBe('ROUTING');
    expect(m1.direction).toBe('HORIZONTAL');
    expect(m1.pitchX).toBe(0.2);
    expect(m1.pitchY).toBe(0.2);
    expect(m1.offsetX).toBe(0.1);
    expect(m1.width).toBe(0.07);
    expect(m1.minWidth).toBe(0.06);
    expect(m1.maxWidth).toBe(1.0);
    expect(m1.area).toBe(0.02);
    expect(m1.spacing).toBe(0.13);
    expect(m1.spacingRules).toHaveLength(2);
    expect(m1.spacingRules[1]).toEqual({ spacing: 0.15, endOfLine: 0.2, within: 0.05 });
    expect(m1.resistancePerSq).toBe(0.12);
    expect(m1.capacitancePerSq).toBe(0.0002);
    expect(m1.edgeCapacitance).toBe(0.0001);
    expect(m1.thickness).toBe(0.3);
    expect(m1.height).toBe(0.5);

    expect(lef.macros).toHaveLength(1);
    const inv = lef.macros[0];
    expect(inv.name).toBe('INVERTER');
    expect(inv.class).toBe('CORE');
    expect(inv.foreign).toBe('INVERTER_G');
    expect(inv.foreignOrigin).toEqual([0, 0]);
    expect(inv.sizeX).toBe(1.0);
    expect(inv.sizeY).toBe(1.2);
    expect(inv.symmetry).toEqual(['X', 'Y']);
    expect(inv.site).toBe('core');
    expect(inv.eeq).toBe('INV_EQ');
    expect(inv.pins).toHaveLength(2);
    expect(inv.pins[0].ports[0].rects[0]).toEqual({
      layer: 'M1',
      xl: 0.1,
      yl: 0.4,
      xh: 0.3,
      yh: 0.6,
    });
    expect(inv.obs).toHaveLength(1);
    expect(inv.obs[0].rects[0]).toEqual({
      layer: 'M1',
      xl: 0,
      yl: 0,
      xh: 1.0,
      yh: 0.2,
    });
  });

  it('parses multi-line polygons, MASK, multiple PORTs, and shoelace winding isHole', () => {
    const lefContent = `
MACRO COMPLEX_CELL
   CLASS CORE ;
   ORIGIN 0 0 ;
   SIZE 3.0 BY 3.0 ;

   PIN POWER
      DIRECTION INOUT ;
      USE POWER ;
      PORT
         LAYER M1 ;
         RECT 0.0 0.0 3.0 0.5 ;
         RECT 0.0 2.5 3.0 3.0 ;
      END
      PORT
         LAYER M2 ;
         RECT MASK 2 0.0 0.0 0.5 3.0 ;
         RECT 2.5 0.0 3.0 3.0 ;
      END
   END POWER

   PIN SIGNAL
      DIRECTION INPUT ;
      USE SIGNAL ;
      PORT
         LAYER M1 ;
         POLYGON 0.5 0.5
                 1.0 0.5
                 1.0 1.0
                 0.8 1.2
                 0.6 1.0
                 0.5 0.8 ;
         POLYGON MASK 1
                 0.0 0.0
                 0.0 1.0
                 1.0 1.0
                 1.0 0.0 ;
         PATH 1.0 1.0 2.0 1.0 2.0 2.0 ;
      END
   END SIGNAL
END COMPLEX_CELL
`;

    const lef = parseLef(lefContent);
    expect(lef.macros).toHaveLength(1);
    const cell = lef.macros[0];
    expect(cell.pins[0].ports).toHaveLength(2);
    expect(cell.pins[0].ports[1].rects[0].mask).toBe(2);

    const sigPort = cell.pins[1].ports[0];
    expect(sigPort.polygons).toHaveLength(2);
    expect(sigPort.polygons[0].points).toHaveLength(6);
    expect(sigPort.polygons[0].isHole).toBe(false);
    expect(sigPort.polygons[1].mask).toBe(1);
    expect(sigPort.polygons[1].isHole).toBe(true);
    expect(sigPort.paths).toHaveLength(1);
    expect(sigPort.paths[0].points).toEqual([
      [1, 1],
      [2, 1],
      [2, 2],
    ]);
  });

  it('parses VIA, VIARULE GENERATE, and case-insensitive keywords while preserving names', () => {
    const lefContent = `
layer Metal1
   type routing ;
   pitch 0.2 0.4 ;
end Metal1

layer Via1
   type cut ;
   spacing 0.1 ;
end Via1

via VIA12 default
   resistance 2.5 ;
   layer Metal1 ;
      rect -0.1 -0.1 0.1 0.1 ;
   layer Via1 ;
      rect -0.05 -0.05 0.05 0.05 ;
end VIA12

viarule M1_M2_RULE generate
   layer Metal1 ;
      direction horizontal ;
      enclosure 0.02 0.05 ;
      width 0.05 to 2.0 ;
   layer Metal2 ;
      direction vertical ;
      enclosure 0.05 0.02 ;
   layer Via1 ;
      rect -0.05 -0.05 0.05 0.05 ;
      spacing 0.2 by 0.2 ;
end M1_M2_RULE

end library
`;

    const lef = parseLef(lefContent);
    expect(lef.layers).toHaveLength(2);
    expect(lef.layers[0].name).toBe('Metal1');
    expect(lef.layers[0].pitchX).toBe(0.2);
    expect(lef.layers[0].pitchY).toBe(0.4);
    expect(lef.layers[1].type).toBe('CUT');
    expect(lef.layers[1].cutSpacing).toBe(0.1);

    expect(lef.vias).toHaveLength(1);
    expect(lef.vias[0].name).toBe('VIA12');
    expect(lef.vias[0].isDefault).toBe(true);
    expect(lef.vias[0].resistance).toBe(2.5);
    expect(lef.vias[0].rects).toHaveLength(2);

    expect(lef.viaRules).toHaveLength(1);
    expect(lef.viaRules[0].name).toBe('M1_M2_RULE');
    expect(lef.viaRules[0].isGenerate).toBe(true);
    expect(lef.viaRules[0].layers).toHaveLength(3);
    expect(lef.viaRules[0].layers[0].enclosure).toEqual([0.02, 0.05]);
    expect(lef.viaRules[0].layers[0].widthRange).toEqual([0.05, 2.0]);
    expect(lef.viaRules[0].layers[2].spacing).toEqual([0.2, 0.2]);
  });
});

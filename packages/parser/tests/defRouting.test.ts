// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { parseDef } from '../src/defParser';

describe('defParser routing', () => {
  it('parses SPECIALNETS with ROUTED, NEW, SHAPE, VOLTAGE, and USE', () => {
    const defContent = `
VERSION 5.8 ;
DESIGN test ;

SPECIALNETS 2 ;
- VDD ( * VDD )
  + USE POWER
  + VOLTAGE 1.8
  + ROUTED metal1 170 + SHAPE FOLLOWPIN ( 0 0 ) ( 22800 0 )
    NEW metal1 170 + SHAPE FOLLOWPIN ( 0 2800 ) ( 22800 2800 )
    NEW metal8 1000 + SHAPE STRIPE ( 2300 0 ) ( 2300 21000 ) ;
- VSS ( * VSS )
  + USE GROUND
  + RECT metal1 ( 0 1300 ) ( 1000 1500 )
  + ROUTED metal1 170 ( 0 1400 ) ( 1000 1400 )
    NEW metal3 250 ( 1000 1400 ) ( 2000 1400 ) ;
END SPECIALNETS

END DESIGN
`;

    const def = parseDef(defContent);
    expect(def.specialNets).toHaveLength(2);

    const vdd = def.specialNets[0];
    expect(vdd.name).toBe('VDD');
    expect(vdd.useType).toBe('POWER');
    expect(vdd.voltage).toBe(1.8);
    expect(vdd.connections).toEqual([['*', 'VDD']]);
    expect(vdd.routes).toHaveLength(3);
    expect(vdd.routes[0].layer).toBe('metal1');
    expect(vdd.routes[0].width).toBe(170);
    expect(vdd.routes[0].shape).toBe('FOLLOWPIN');
    expect(vdd.routes[0].points).toEqual([
      { x: 0, y: 0 },
      { x: 22800, y: 0 },
    ]);
    expect(vdd.routes[2].layer).toBe('metal8');
    expect(vdd.routes[2].width).toBe(1000);
    expect(vdd.routes[2].shape).toBe('STRIPE');

    const vss = def.specialNets[1];
    expect(vss.rects).toHaveLength(1);
    expect(vss.routes).toHaveLength(2);
  });

  it('parses NETS with * wildcard inheritance across points and NEW segments', () => {
    const defContent = `
VERSION 5.8 ;
DESIGN test_wildcard ;
UNITS DISTANCE MICRONS 1000 ;

NETS 2 ;
- net1 ( INST1 A ) ( INST2 B )
  + USE SIGNAL
  + ROUTED metal2 ( 1000 2000 ) ( * 3000 ) ( 1500 * ) ;
- net2 ( INST3 C ) ( INST4 D )
  + ROUTED metal3 ( 500 1000 ) ( * 2000 )
    NEW metal4 ( 1000 * ) ( 1500 2500 ) ;
END NETS

END DESIGN
`;

    const def = parseDef(defContent);
    expect(def.nets).toHaveLength(2);

    const net1 = def.nets[0];
    expect(net1.routes).toHaveLength(1);
    expect(net1.routes[0].points).toEqual([
      { x: 1000, y: 2000 },
      { x: 1000, y: 3000 },
      { x: 1500, y: 3000 },
    ]);

    const net2 = def.nets[1];
    expect(net2.routes).toHaveLength(2);
    expect(net2.routes[0].routingType).toBe('ROUTED');
    expect(net2.routes[0].points).toEqual([
      { x: 500, y: 1000 },
      { x: 500, y: 2000 },
    ]);
    expect(net2.routes[1].routingType).toBe('NEW');
    expect(net2.routes[1].points).toEqual([
      { x: 1000, y: 2000 },
      { x: 1500, y: 2500 },
    ]);
  });

  it('parses TAPER, TAPERRULE, RECT patches, MASK, and DO..BY..STEP vias in NETS', () => {
    const defContent = `
VERSION 5.8 ;
DESIGN test_advanced_routing ;

NETS 2 ;
- net_taper ( PIN CLK ) ( FF1 CK + SYNTHESIZED )
  + USE CLOCK
  + NONDEFAULTRULE 2W2S
  + ROUTED metal2 TAPER ( 100 200 ) ( 500 200 ) RECT MASK 2 ( -20 -20 20 20 ) MASK 1 via23 N DO 2 BY 2 STEP 100 100
    NEW metal3 TAPERRULE ndr_clk STYLE 1 ( 500 200 ) ( 500 800 50 ) ;
- net#123 ( U1 Y ) ( U2 A )
  + SHIELDNET VSS
  + SHIELD VSS metal2 ( 0 0 ) ( 100 0 ) ;
END NETS

END DESIGN
`;

    const def = parseDef(defContent);
    expect(def.nets).toHaveLength(2);

    const n1 = def.nets[0];
    expect(n1.useType).toBe('CLOCK');
    expect(n1.nonDefaultRule).toBe('2W2S');
    expect(n1.connections[1].synthesized).toBe(true);
    expect(n1.routes).toHaveLength(2);

    const r0 = n1.routes[0];
    expect(r0.taper).toBe(true);
    expect(r0.rects).toEqual([{ xl: 480, yl: 180, xh: 520, yh: 220, mask: 2 }]);
    expect(r0.vias).toEqual([
      {
        viaName: 'via23',
        x: 500,
        y: 200,
        orient: 'N',
        mask: 1,
        numX: 2,
        numY: 2,
        stepX: 100,
        stepY: 100,
      },
    ]);

    const r1 = n1.routes[1];
    expect(r1.taperRule).toBe('ndr_clk');
    expect(r1.style).toBe(1);
    expect(r1.points[1]).toEqual({ x: 500, y: 800, ext: 50 });

    const n2 = def.nets[1];
    expect(n2.name).toBe('net#123');
    expect(n2.shielded).toBe(true);
    expect(n2.shieldNets).toEqual(['VSS']);
    expect(n2.routes[0].routingType).toBe('SHIELD');
  });
});

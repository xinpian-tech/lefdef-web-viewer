// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { detectFileFormat } from '../src/detect';
import { parseDrcReport } from '../src/drcParser';
import { parseLef } from '../src/lefParser';
import {
  extractTechFromLef,
  mergeTechData,
  parseKLayoutLyp,
  parseLayerMap,
  parseTechFileTf,
  parseTechJson,
} from '../src/techParser';

describe('techParser & drcParser & detectFileFormat', () => {
  it('parses KLayout .lyp XML without DOMParser', () => {
    const lyp = `<?xml version="1.0" encoding="utf-8"?>
<layer-properties>
  <properties>
    <frame-color>#3b82f6</frame-color>
    <fill-color>#3b82f6</fill-color>
    <dither-pattern>I0</dither-pattern>
    <visible>true</visible>
    <transparent>false</transparent>
    <name>met1.drawing - 68/20</name>
    <source>68/20@1</source>
  </properties>
  <properties>
    <name>Group</name>
    <group-members>
      <properties>
        <frame-color>#ec4899</frame-color>
        <fill-color>#ec4899</fill-color>
        <dither-pattern>I5</dither-pattern>
        <visible>false</visible>
        <name>met2.pin</name>
        <source>69/16@1</source>
      </properties>
    </group-members>
  </properties>
</layer-properties>`;

    const tech = parseKLayoutLyp(lyp);
    expect(tech.layers.met1).toBeDefined();
    expect(tech.layerStyles['met1.ROUTE'].color).toBe('#3b82f6');
    expect(tech.layerStyles['met1.ROUTE'].gdsLayer).toBe(68);
    expect(tech.layerStyles['met1.ROUTE'].gdsDatatype).toBe(20);
    expect(tech.layerStyles.met1.color).toBe('#3b82f6');

    expect(tech.layerStyles['met2.PIN'].fillMode).toBe('hatched');
    expect(tech.layerStyles['met2.PIN'].visible).toBe(false);
    expect(tech.layerStyles['met2.PIN'].gdsLayer).toBe(69);
    expect(tech.layerStyles['met2.PIN'].gdsDatatype).toBe(16);
  });

  it('parses Milkyway .tf, .layermap, tech JSON, and merges with LEF tech', () => {
    const tf = `
Technology {
  name = "demo_tech"
  gridResolution = 0.005
}
Layer "M1" {
  layerNumber = 11
  maskName = "metal1"
  pitch = 0.2
  defaultWidth = 0.07
  minWidth = 0.06
  minSpacing = 0.1
  color = "blue"
}
Layer "VIA1" {
  layerNumber = 12
  minSpacing = 0.12
  color = "#facc15"
}
`;
    const tfTech = parseTechFileTf(tf);
    expect(tfTech.name).toBe('demo_tech');
    expect(tfTech.manufacturingGrid).toBe(0.005);
    expect(tfTech.layers.M1.minWidth).toBe(0.06);
    expect(tfTech.layers.M1.spacing).toBe(0.1);
    expect(tfTech.layerStyles.M1.color).toBe('#3b82f6');
    expect(tfTech.layerStyles.M1.gdsLayer).toBe(11);
    expect(tfTech.layers.VIA1.type).toBe('CUT');

    const map = `
# layer purpose gds datatype
M1 drawing 11 0
M1 pin 11 2
VIA1 drawing 12 0
`;
    const mapTech = parseLayerMap(map);
    expect(mapTech.layerStyles['M1.PIN'].gdsLayer).toBe(11);
    expect(mapTech.layerStyles['M1.PIN'].gdsDatatype).toBe(2);

    const lef = parseLef(`
UNITS DATABASE MICRONS 2000 ; END UNITS
LAYER M1 TYPE ROUTING ; WIDTH 0.08 ; END M1
END LIBRARY
`);
    const lefTech = extractTechFromLef(lef, 'lef_tech');
    const merged = mergeTechData(lefTech, tfTech);
    expect(merged.dbuPerMicron).toBe(1000);
    expect(merged.layers.M1.minWidth).toBe(0.06);

    const jsonTech = parseTechJson(JSON.stringify({ name: 'json_tech', dbuPerMicron: 2000 }));
    expect(jsonTech.name).toBe('json_tech');
    expect(jsonTech.dbuPerMicron).toBe(2000);
  });

  it('parses OpenROAD .rpt, KLayout .lyrdb, and .drc.json reports', () => {
    const rpt = `
violation type: Short
  srcs: net1 net2
  bbox = ( 10.5000, 20.1000 ) - ( 11.2000, 20.5000 ) on Layer met1
violation type: Min Width
  srcs: inst1/A
  bbox = ( 1.0, 2.0 ) - ( 1.05, 2.5 ) on Layer met2
`;
    const rptViolations = parseDrcReport(rpt, 'route.rpt');
    expect(rptViolations).toHaveLength(2);
    expect(rptViolations[0]).toMatchObject({
      rule: 'SHORT',
      layer: 'met1',
      objects: ['net1', 'net2'],
      bbox: { minX: 10.5, minY: 20.1, maxX: 11.2, maxY: 20.5 },
    });
    expect(rptViolations[1].rule).toBe('MIN_WIDTH');

    const lyrdb = `<?xml version="1.0"?>
<report-database>
  <categories>
    <category><name>M1.width</name><description>Min width 0.07</description></category>
  </categories>
  <items>
    <item>
      <category>M1.width</category>
      <cell>TOP</cell>
      <values>
        <value>box: (1.0,2.0;3.0,4.0)</value>
      </values>
    </item>
  </items>
</report-database>`;
    const lyrViolations = parseDrcReport(lyrdb, 'drc.lyrdb');
    expect(lyrViolations).toHaveLength(1);
    expect(lyrViolations[0]).toMatchObject({
      rule: 'MIN_WIDTH',
      layer: 'M1',
      bbox: { minX: 1.0, minY: 2.0, maxX: 3.0, maxY: 4.0 },
      objects: ['TOP'],
    });

    const jsonDrc = parseDrcReport(
      JSON.stringify([{ rule: 'MIN_SPACING', layer: 'M2', bbox: { minX: 0, minY: 0, maxX: 1, maxY: 1 }, objects: ['n1'] }]),
      'out.drc.json',
    );
    expect(jsonDrc).toHaveLength(1);
    expect(jsonDrc[0].rule).toBe('MIN_SPACING');
  });

  it('detects all file formats by extension and content', () => {
    expect(detectFileFormat('cells.lef', '')).toBe('lef');
    expect(detectFileFormat('top.def', '')).toBe('def');
    expect(detectFileFormat('sky130.lyp', '')).toBe('lyp');
    expect(detectFileFormat('tech.tf', '')).toBe('tf');
    expect(detectFileFormat('gds.layermap', '')).toBe('layermap');
    expect(detectFileFormat('drc.rpt', '')).toBe('drc-rpt');
    expect(detectFileFormat('drc.lyrdb', '')).toBe('drc-lyrdb');
    expect(detectFileFormat('report.drc.json', '')).toBe('drc-json');

    // Content sniffing when extension is unknown
    expect(detectFileFormat('file.txt', 'VERSION 5.8 ;\nDESIGN top ;\nEND DESIGN')).toBe('def');
    expect(detectFileFormat('file.txt', 'MACRO INV\nSIZE 1.0 BY 2.0 ;\nEND LIBRARY')).toBe('lef');
    expect(detectFileFormat('file.xml', '<layer-properties></layer-properties>')).toBe('lyp');
    expect(detectFileFormat('file.xml', '<report-database></report-database>')).toBe('drc-lyrdb');
    expect(detectFileFormat('file.json', JSON.stringify({ layers: {}, dbuPerMicron: 1000 }))).toBe(
      'tech-json',
    );
    expect(detectFileFormat('file.json', JSON.stringify({ violations: [] }))).toBe('drc-json');
  });
});

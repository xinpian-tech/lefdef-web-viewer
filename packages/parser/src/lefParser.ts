// SPDX-License-Identifier: MIT

import type {
  LayerDirection,
  LefData,
  LefMacro,
  LefObstruction,
  LefPath,
  LefPin,
  LefPolygon,
  LefPort,
  LefRect,
  LefSite,
  LefViaDef,
  LefViaRule,
  LefViaRuleLayer,
  TechLayerRule,
  TechLayerType,
  TechSpacingRule,
} from '@lefdef/core';
import { preprocess } from './preprocessor';
import {
  computeSignedPolygonArea,
  parseNum,
  stripTrailingSemicolon,
  tokenizeStatement,
  unquote,
} from './tokens';

type LefBlockState =
  | { kind: 'top' }
  | { kind: 'units' }
  | { kind: 'site'; site: LefSite }
  | { kind: 'layer'; layer: TechLayerRule }
  | { kind: 'via'; via: LefViaDef; currentLayer: string }
  | { kind: 'viarule'; rule: LefViaRule; currentLayer?: LefViaRuleLayer }
  | { kind: 'macro'; macro: LefMacro }
  | { kind: 'pin'; macro: LefMacro; pin: LefPin }
  | { kind: 'port'; macro: LefMacro; pin: LefPin; port: LefPort; currentLayer: string; width: number }
  | { kind: 'obs'; macro: LefMacro; obs: LefObstruction; currentLayer: string }
  | { kind: 'density'; macro: LefMacro }
  | { kind: 'skip'; endKeyword: string; endName?: string };

function normalizeLayerType(raw: string): TechLayerType {
  const up = raw.toUpperCase();
  if (
    up === 'ROUTING' ||
    up === 'CUT' ||
    up === 'MASTERSLICE' ||
    up === 'OVERLAP' ||
    up === 'IMPLANT'
  ) {
    return up;
  }
  return 'UNKNOWN';
}

function normalizeDirection(raw: string): LayerDirection | undefined {
  const up = raw.toUpperCase();
  if (up === 'HORIZONTAL' || up === 'VERTICAL' || up === 'DIAG45' || up === 'DIAG135') {
    return up;
  }
  return undefined;
}

function parseRectArgs(
  tokens: readonly string[],
  startIdx: number,
  layer: string,
): LefRect | null {
  let idx = startIdx;
  let mask: number | undefined;
  if (tokens[idx]?.toUpperCase() === 'MASK') {
    const m = parseNum(tokens[idx + 1]);
    if (m !== undefined) {
      mask = m;
      idx += 2;
    }
  }
  const x1 = parseNum(tokens[idx]);
  const y1 = parseNum(tokens[idx + 1]);
  const x2 = parseNum(tokens[idx + 2]);
  const y2 = parseNum(tokens[idx + 3]);
  if (x1 === undefined || y1 === undefined || x2 === undefined || y2 === undefined) {
    return null;
  }
  const rect: LefRect = {
    layer,
    xl: Math.min(x1, x2),
    yl: Math.min(y1, y2),
    xh: Math.max(x1, x2),
    yh: Math.max(y1, y2),
  };
  if (mask !== undefined) rect.mask = mask;
  return rect;
}

function parsePolygonArgs(
  tokens: readonly string[],
  startIdx: number,
  layer: string,
): LefPolygon | null {
  let idx = startIdx;
  let mask: number | undefined;
  if (tokens[idx]?.toUpperCase() === 'MASK') {
    const m = parseNum(tokens[idx + 1]);
    if (m !== undefined) {
      mask = m;
      idx += 2;
    }
  }
  const points: Array<[number, number]> = [];
  while (idx + 1 < tokens.length) {
    const x = parseNum(tokens[idx]);
    const y = parseNum(tokens[idx + 1]);
    if (x === undefined || y === undefined) break;
    points.push([x, y]);
    idx += 2;
  }
  if (points.length < 3) return null;

  const signedArea = computeSignedPolygonArea(points);
  const poly: LefPolygon = {
    layer,
    points,
    isHole: signedArea < 0,
  };
  if (mask !== undefined) poly.mask = mask;
  return poly;
}

function parsePathArgs(
  tokens: readonly string[],
  startIdx: number,
  layer: string,
  width: number,
): LefPath | null {
  let idx = startIdx;
  let mask: number | undefined;
  if (tokens[idx]?.toUpperCase() === 'MASK') {
    const m = parseNum(tokens[idx + 1]);
    if (m !== undefined) {
      mask = m;
      idx += 2;
    }
  }
  const points: Array<[number, number]> = [];
  while (idx + 1 < tokens.length) {
    const x = parseNum(tokens[idx]);
    const y = parseNum(tokens[idx + 1]);
    if (x === undefined || y === undefined) break;
    points.push([x, y]);
    idx += 2;
  }
  if (points.length < 2) return null;
  const path: LefPath = { layer, width, points };
  if (mask !== undefined) path.mask = mask;
  return path;
}

function parseLayerSpacing(layer: TechLayerRule, tokens: readonly string[]): void {
  const spacingVal = parseNum(tokens[1]);
  if (spacingVal === undefined) return;

  const rule: TechSpacingRule = { spacing: spacingVal };
  for (let i = 2; i < tokens.length; i++) {
    const kw = tokens[i].toUpperCase();
    if (kw === 'RANGE') {
      const rMin = parseNum(tokens[i + 1]);
      const rMax = parseNum(tokens[i + 2]);
      if (rMin !== undefined && rMax !== undefined) {
        rule.rangeMin = rMin;
        rule.rangeMax = rMax;
        i += 2;
      }
    } else if (kw === 'ENDOFLINE') {
      const eol = parseNum(tokens[i + 1]);
      if (eol !== undefined) {
        rule.endOfLine = eol;
        i += 1;
      }
    } else if (kw === 'WITHIN') {
      const w = parseNum(tokens[i + 1]);
      if (w !== undefined) {
        rule.within = w;
        i += 1;
      }
    } else if (kw === 'SAMENET') {
      rule.sameNet = true;
    }
  }

  layer.spacingRules.push(rule);
  if (layer.spacing === undefined && !rule.sameNet && rule.endOfLine === undefined) {
    layer.spacing = spacingVal;
  }
  if (layer.type === 'CUT' && layer.cutSpacing === undefined) {
    layer.cutSpacing = spacingVal;
  }
}

/**
 * Parse a LEF 5.8 / tech-LEF string into a structured `LefData` object.
 */
export function parseLef(content: string): LefData {
  const { lines } = preprocess(content);

  const data: LefData = {
    units: { databaseMicrons: 1000 },
    sites: [],
    layers: [],
    vias: [],
    viaRules: [],
    macros: [],
  };

  let state: LefBlockState = { kind: 'top' };

  for (const rawLine of lines) {
    const tokens = stripTrailingSemicolon(tokenizeStatement(rawLine));
    if (tokens.length === 0) continue;
    const kw = tokens[0].toUpperCase();

    switch (state.kind) {
      case 'skip': {
        if (kw === 'ENDEXT' && state.endKeyword === 'ENDEXT') {
          state = { kind: 'top' };
          break;
        }
        if (kw === 'END') {
          const endArg = tokens[1]?.toUpperCase();
          if (
            state.endName
              ? endArg === state.endName.toUpperCase()
              : !endArg || endArg === state.endKeyword
          ) {
            state = { kind: 'top' };
          }
        }
        break;
      }

      case 'units': {
        if (kw === 'END') {
          state = { kind: 'top' };
          break;
        }
        if (kw === 'DATABASE' && tokens[1]?.toUpperCase() === 'MICRONS') {
          const v = parseNum(tokens[2]);
          if (v !== undefined) data.units.databaseMicrons = v;
        } else if (kw === 'CAPACITANCE' && tokens[1]?.toUpperCase() === 'PICOFARADS') {
          const v = parseNum(tokens[2]);
          if (v !== undefined) data.units.capacitancePicofarads = v;
        } else if (kw === 'RESISTANCE' && tokens[1]?.toUpperCase() === 'OHMS') {
          const v = parseNum(tokens[2]);
          if (v !== undefined) data.units.resistanceOhms = v;
        } else if (kw === 'TIME' && tokens[1]?.toUpperCase() === 'NANOSECONDS') {
          const v = parseNum(tokens[2]);
          if (v !== undefined) data.units.timeNanoseconds = v;
        } else if (kw === 'POWER' && tokens[1]?.toUpperCase() === 'MILLIWATTS') {
          const v = parseNum(tokens[2]);
          if (v !== undefined) data.units.powerMilliwatts = v;
        } else if (kw === 'CURRENT' && tokens[1]?.toUpperCase() === 'MILLIAMPS') {
          const v = parseNum(tokens[2]);
          if (v !== undefined) data.units.currentMilliamps = v;
        } else if (kw === 'VOLTAGE' && tokens[1]?.toUpperCase() === 'VOLTS') {
          const v = parseNum(tokens[2]);
          if (v !== undefined) data.units.voltageVolts = v;
        }
        break;
      }

      case 'site': {
        if (kw === 'END') {
          data.sites.push(state.site);
          state = { kind: 'top' };
          break;
        }
        if (kw === 'CLASS' && tokens[1]) {
          state.site.siteClass = tokens.slice(1).join(' ').toUpperCase();
        } else if (kw === 'SYMMETRY') {
          state.site.symmetry = tokens.slice(1).map((t) => t.toUpperCase());
        } else if (kw === 'SIZE' && tokens[2]?.toUpperCase() === 'BY') {
          const sx = parseNum(tokens[1]);
          const sy = parseNum(tokens[3]);
          if (sx !== undefined) state.site.sizeX = sx;
          if (sy !== undefined) state.site.sizeY = sy;
        }
        break;
      }

      case 'layer': {
        const { layer } = state;
        if (kw === 'END' && (!tokens[1] || tokens[1].toUpperCase() === layer.name.toUpperCase())) {
          if (layer.spacing === undefined && layer.spacingRules.length > 0) {
            layer.spacing = layer.spacingRules[0].spacing;
          }
          data.layers.push(layer);
          state = { kind: 'top' };
          break;
        }
        if (kw === 'TYPE' && tokens[1]) {
          layer.type = normalizeLayerType(tokens[1]);
          if (layer.type === 'CUT' && layer.cutSpacing === undefined && layer.spacing !== undefined) {
            layer.cutSpacing = layer.spacing;
          }
        } else if (kw === 'DIRECTION' && tokens[1]) {
          layer.direction = normalizeDirection(tokens[1]);
        } else if (kw === 'PITCH') {
          const p1 = parseNum(tokens[1]);
          const p2 = parseNum(tokens[2]);
          if (p1 !== undefined && p2 !== undefined) {
            layer.pitchX = p1;
            layer.pitchY = p2;
          } else if (p1 !== undefined) {
            layer.pitchX = p1;
            layer.pitchY = p1;
          }
        } else if (kw === 'OFFSET') {
          const o1 = parseNum(tokens[1]);
          const o2 = parseNum(tokens[2]);
          if (o1 !== undefined && o2 !== undefined) {
            layer.offsetX = o1;
            layer.offsetY = o2;
          } else if (o1 !== undefined) {
            layer.offsetX = o1;
            layer.offsetY = o1;
          }
        } else if (kw === 'WIDTH') {
          const v = parseNum(tokens[1]);
          if (v !== undefined) layer.width = v;
        } else if (kw === 'MINWIDTH') {
          const v = parseNum(tokens[1]);
          if (v !== undefined) layer.minWidth = v;
        } else if (kw === 'MAXWIDTH') {
          const v = parseNum(tokens[1]);
          if (v !== undefined) layer.maxWidth = v;
        } else if (kw === 'AREA') {
          const v = parseNum(tokens[1]);
          if (v !== undefined) layer.area = v;
        } else if (kw === 'SPACING') {
          parseLayerSpacing(layer, tokens);
        } else if (kw === 'SPACINGTABLE') {
          // Extract baseline spacing from WIDTH rows if SPACING wasn't given
          const widthIdx = tokens.findIndex((t) => t.toUpperCase() === 'WIDTH');
          if (widthIdx !== -1 && layer.spacing === undefined) {
            const firstSpacing = parseNum(tokens[widthIdx + 2]);
            if (firstSpacing !== undefined && firstSpacing > 0) {
              layer.spacing = firstSpacing;
            }
          }
        } else if (kw === 'RESISTANCE') {
          const v =
            tokens[1]?.toUpperCase() === 'RPERSQ' ? parseNum(tokens[2]) : parseNum(tokens[1]);
          if (v !== undefined) layer.resistancePerSq = v;
        } else if (kw === 'CAPACITANCE') {
          const v =
            tokens[1]?.toUpperCase() === 'CPERSQDIST'
              ? parseNum(tokens[2])
              : parseNum(tokens[1]);
          if (v !== undefined) layer.capacitancePerSq = v;
        } else if (kw === 'EDGECAPACITANCE') {
          const v = parseNum(tokens[1]);
          if (v !== undefined) layer.edgeCapacitance = v;
        } else if (kw === 'THICKNESS') {
          const v = parseNum(tokens[1]);
          if (v !== undefined) layer.thickness = v;
        } else if (kw === 'HEIGHT') {
          const v = parseNum(tokens[1]);
          if (v !== undefined) layer.height = v;
        }
        break;
      }

      case 'via': {
        const { via } = state;
        if (kw === 'END' && (!tokens[1] || tokens[1].toUpperCase() === via.name.toUpperCase())) {
          data.vias.push(via);
          state = { kind: 'top' };
          break;
        }
        if (kw === 'VIARULE' && tokens[1]) {
          via.viaRule = tokens[1];
        } else if (kw === 'RESISTANCE') {
          const v = parseNum(tokens[1]);
          if (v !== undefined) via.resistance = v;
        } else if (kw === 'LAYER' && tokens[1]) {
          state.currentLayer = tokens[1];
        } else if (kw === 'RECT' && state.currentLayer) {
          const r = parseRectArgs(tokens, 1, state.currentLayer);
          if (r) via.rects.push(r);
        } else if (kw === 'POLYGON' && state.currentLayer) {
          const p = parsePolygonArgs(tokens, 1, state.currentLayer);
          if (p) via.polygons.push(p);
        }
        break;
      }

      case 'viarule': {
        const { rule } = state;
        if (kw === 'END' && (!tokens[1] || tokens[1].toUpperCase() === rule.name.toUpperCase())) {
          if (state.currentLayer) {
            rule.layers.push(state.currentLayer);
          }
          data.viaRules.push(rule);
          state = { kind: 'top' };
          break;
        }
        if (kw === 'LAYER' && tokens[1]) {
          if (state.currentLayer) {
            rule.layers.push(state.currentLayer);
          }
          state.currentLayer = { name: tokens[1] };
        } else if (state.currentLayer) {
          const cur = state.currentLayer;
          if (kw === 'DIRECTION' && tokens[1]) {
            cur.direction = normalizeDirection(tokens[1]);
          } else if (kw === 'ENCLOSURE') {
            const e1 = parseNum(tokens[1]);
            const e2 = parseNum(tokens[2]);
            if (e1 !== undefined && e2 !== undefined) cur.enclosure = [e1, e2];
          } else if (kw === 'OVERHANG') {
            const v = parseNum(tokens[1]);
            if (v !== undefined) cur.overhang = v;
          } else if (kw === 'METALOVERHANG') {
            const v = parseNum(tokens[1]);
            if (v !== undefined) cur.metalOverhang = v;
          } else if (kw === 'WIDTH' && tokens[2]?.toUpperCase() === 'TO') {
            const w1 = parseNum(tokens[1]);
            const w2 = parseNum(tokens[3]);
            if (w1 !== undefined && w2 !== undefined) cur.widthRange = [w1, w2];
          } else if (kw === 'RECT') {
            const r = parseRectArgs(tokens, 1, cur.name);
            if (r) cur.rect = [r.xl, r.yl, r.xh, r.yh];
          } else if (kw === 'SPACING' && tokens[2]?.toUpperCase() === 'BY') {
            const s1 = parseNum(tokens[1]);
            const s2 = parseNum(tokens[3]);
            if (s1 !== undefined && s2 !== undefined) cur.spacing = [s1, s2];
          }
        }
        break;
      }

      case 'macro': {
        const macro: LefMacro = state.macro;
        if (kw === 'END' && (!tokens[1] || tokens[1].toUpperCase() === macro.name.toUpperCase())) {
          data.macros.push(macro);
          state = { kind: 'top' };
          break;
        }
        if (kw === 'CLASS' && tokens[1]) {
          macro.class = tokens.slice(1).join(' ').toUpperCase();
        } else if (kw === 'FOREIGN' && tokens[1]) {
          macro.foreign = tokens[1];
          const fx = parseNum(tokens[2]);
          const fy = parseNum(tokens[3]);
          if (fx !== undefined && fy !== undefined) {
            macro.foreignOrigin = [fx, fy];
          }
        } else if (kw === 'ORIGIN') {
          const ox = parseNum(tokens[1]);
          const oy = parseNum(tokens[2]);
          if (ox !== undefined && oy !== undefined) {
            macro.origin = [ox, oy];
          }
        } else if (kw === 'SIZE' && tokens[2]?.toUpperCase() === 'BY') {
          const sx = parseNum(tokens[1]);
          const sy = parseNum(tokens[3]);
          if (sx !== undefined) macro.sizeX = sx;
          if (sy !== undefined) macro.sizeY = sy;
        } else if (kw === 'SYMMETRY') {
          macro.symmetry = tokens.slice(1).map((t) => t.toUpperCase());
        } else if (kw === 'SITE' && tokens[1]) {
          macro.site = tokens[1];
        } else if (kw === 'EEQ' && tokens[1]) {
          macro.eeq = tokens[1];
        } else if (kw === 'PIN' && tokens[1]) {
          const pin: LefPin = {
            name: tokens[1],
            direction: '',
            useType: '',
            shape: '',
            ports: [],
          };
          state = { kind: 'pin', macro, pin };
          // Support inline attributes on the PIN header line (e.g. `PIN A DIRECTION INPUT ;`)
          for (let j = 2; j < tokens.length; j++) {
            const sub = tokens[j].toUpperCase();
            if (sub === 'DIRECTION' && tokens[j + 1]) {
              pin.direction = tokens[j + 1].toUpperCase();
              j += 1;
            } else if (sub === 'USE' && tokens[j + 1]) {
              pin.useType = tokens[j + 1].toUpperCase();
              j += 1;
            } else if (sub === 'SHAPE' && tokens[j + 1]) {
              pin.shape = tokens[j + 1].toUpperCase();
              j += 1;
            } else if (sub === 'PORT') {
              const port: LefPort = { rects: [], polygons: [], paths: [] };
              state = { kind: 'port', macro, pin, port, currentLayer: '', width: 0 };
              for (let k = j + 1; k < tokens.length; k++) {
                const pkw = tokens[k].toUpperCase();
                if (pkw === 'CLASS' && tokens[k + 1]) {
                  port.classType = tokens[k + 1].toUpperCase();
                  k += 1;
                } else if (pkw === 'LAYER' && tokens[k + 1]) {
                  state.currentLayer = tokens[k + 1];
                  k += 1;
                }
              }
              break;
            }
          }
        } else if (kw === 'OBS') {
          const obs: LefObstruction = { rects: [], polygons: [] };
          let currentLayer = '';
          for (let j = 1; j < tokens.length; j++) {
            const sub = tokens[j].toUpperCase();
            if (sub === 'LAYER' && tokens[j + 1]) {
              currentLayer = tokens[j + 1];
              j += 1;
            } else if (sub === 'RECT' && currentLayer) {
              const r = parseRectArgs(tokens, j + 1, currentLayer);
              if (r) obs.rects.push(r);
              break;
            } else if (sub === 'POLYGON' && currentLayer) {
              const p = parsePolygonArgs(tokens, j + 1, currentLayer);
              if (p) obs.polygons.push(p);
              break;
            }
          }
          state = { kind: 'obs', macro, obs, currentLayer };
        } else if (kw === 'DENSITY') {
          state = { kind: 'density', macro };
        }
        break;
      }

      case 'density': {
        if (kw === 'END') {
          if (tokens[1] && tokens[1].toUpperCase() === state.macro.name.toUpperCase()) {
            data.macros.push(state.macro);
            state = { kind: 'top' };
          } else {
            state = { kind: 'macro', macro: state.macro };
          }
        }
        break;
      }

      case 'pin': {
        const macro: LefMacro = state.macro;
        const pin: LefPin = state.pin;
        if (kw === 'END' && (!tokens[1] || tokens[1].toUpperCase() === pin.name.toUpperCase())) {
          macro.pins.push(pin);
          state = { kind: 'macro', macro };
          break;
        }
        if (kw === 'DIRECTION' && tokens[1]) {
          pin.direction = tokens[1].toUpperCase();
        } else if (kw === 'USE' && tokens[1]) {
          pin.useType = tokens[1].toUpperCase();
        } else if (kw === 'SHAPE' && tokens[1]) {
          pin.shape = tokens[1].toUpperCase();
        } else if (kw === 'PORT') {
          const port: LefPort = { rects: [], polygons: [], paths: [] };
          let currentLayer = '';
          let width = 0;
          for (let j = 1; j < tokens.length; j++) {
            const sub = tokens[j].toUpperCase();
            if (sub === 'CLASS' && tokens[j + 1]) {
              port.classType = tokens[j + 1].toUpperCase();
              j += 1;
            } else if (sub === 'LAYER' && tokens[j + 1]) {
              currentLayer = tokens[j + 1];
              j += 1;
            } else if (sub === 'WIDTH') {
              const w = parseNum(tokens[j + 1]);
              if (w !== undefined) {
                width = w;
                j += 1;
              }
            } else if (sub === 'RECT' && currentLayer) {
              const r = parseRectArgs(tokens, j + 1, currentLayer);
              if (r) port.rects.push(r);
              break;
            } else if (sub === 'POLYGON' && currentLayer) {
              const p = parsePolygonArgs(tokens, j + 1, currentLayer);
              if (p) port.polygons.push(p);
              break;
            } else if (sub === 'PATH' && currentLayer) {
              const path = parsePathArgs(tokens, j + 1, currentLayer, width);
              if (path) port.paths.push(path);
              break;
            }
          }
          state = { kind: 'port', macro, pin, port, currentLayer, width };
        }
        break;
      }

      case 'port': {
        const macro: LefMacro = state.macro;
        const pin: LefPin = state.pin;
        const port: LefPort = state.port;
        if (kw === 'END') {
          pin.ports.push(port);
          if (tokens[1] && tokens[1].toUpperCase() === pin.name.toUpperCase()) {
            macro.pins.push(pin);
            state = { kind: 'macro', macro };
          } else {
            state = { kind: 'pin', macro, pin };
          }
          break;
        }
        if (kw === 'CLASS' && tokens[1]) {
          port.classType = tokens[1].toUpperCase();
        } else if (kw === 'LAYER' && tokens[1]) {
          state.currentLayer = tokens[1];
        } else if (kw === 'WIDTH') {
          const w = parseNum(tokens[1]);
          if (w !== undefined) state.width = w;
        } else if (kw === 'RECT' && state.currentLayer) {
          const r = parseRectArgs(tokens, 1, state.currentLayer);
          if (r) port.rects.push(r);
        } else if (kw === 'POLYGON' && state.currentLayer) {
          const p = parsePolygonArgs(tokens, 1, state.currentLayer);
          if (p) port.polygons.push(p);
        } else if (kw === 'PATH' && state.currentLayer) {
          const path = parsePathArgs(tokens, 1, state.currentLayer, state.width);
          if (path) port.paths.push(path);
        }
        break;
      }

      case 'obs': {
        const macro: LefMacro = state.macro;
        const obs: LefObstruction = state.obs;
        if (kw === 'END') {
          macro.obs.push(obs);
          if (tokens[1] && tokens[1].toUpperCase() === macro.name.toUpperCase()) {
            data.macros.push(macro);
            state = { kind: 'top' };
          } else {
            state = { kind: 'macro', macro };
          }
          break;
        }
        if (kw === 'LAYER' && tokens[1]) {
          state.currentLayer = tokens[1];
        } else if (kw === 'RECT' && state.currentLayer) {
          const r = parseRectArgs(tokens, 1, state.currentLayer);
          if (r) obs.rects.push(r);
        } else if (kw === 'POLYGON' && state.currentLayer) {
          const p = parsePolygonArgs(tokens, 1, state.currentLayer);
          if (p) obs.polygons.push(p);
        }
        break;
      }

      case 'top': {
        if (kw === 'VERSION' && tokens[1]) {
          data.version = tokens[1];
        } else if (kw === 'NAMESCASESENSITIVE' && tokens[1]) {
          data.namesCaseSensitive = tokens[1].toUpperCase() === 'ON';
        } else if (kw === 'BUSBITCHARS' && tokens[1]) {
          data.busBitChars = unquote(tokens[1]);
        } else if (kw === 'DIVIDERCHAR' && tokens[1]) {
          data.dividerChar = unquote(tokens[1]);
        } else if (kw === 'MANUFACTURINGGRID') {
          const v = parseNum(tokens[1]);
          if (v !== undefined) data.manufacturingGrid = v;
        } else if (kw === 'UNITS') {
          state = { kind: 'units' };
        } else if (kw === 'SITE' && tokens[1]) {
          state = {
            kind: 'site',
            site: {
              name: tokens[1],
              siteClass: '',
              symmetry: [],
              sizeX: 0,
              sizeY: 0,
            },
          };
        } else if (kw === 'LAYER' && tokens[1]) {
          state = {
            kind: 'layer',
            layer: {
              name: tokens[1],
              type: 'UNKNOWN',
              spacingRules: [],
            },
          };
        } else if (kw === 'VIA' && tokens[1]) {
          const isDefault = tokens.slice(2).some((t) => t.toUpperCase() === 'DEFAULT');
          state = {
            kind: 'via',
            via: {
              name: tokens[1],
              ...(isDefault ? { isDefault: true } : {}),
              rects: [],
              polygons: [],
            },
            currentLayer: '',
          };
        } else if (kw === 'VIARULE' && tokens[1]) {
          const isGenerate = tokens.slice(2).some((t) => t.toUpperCase() === 'GENERATE');
          const isDefault = tokens.slice(2).some((t) => t.toUpperCase() === 'DEFAULT');
          state = {
            kind: 'viarule',
            rule: {
              name: tokens[1],
              isGenerate,
              ...(isDefault ? { isDefault: true } : {}),
              layers: [],
            },
          };
        } else if (kw === 'MACRO' && tokens[1]) {
          state = {
            kind: 'macro',
            macro: {
              name: tokens[1],
              class: '',
              foreign: '',
              origin: [0, 0],
              sizeX: 0,
              sizeY: 0,
              symmetry: [],
              site: '',
              pins: [],
              obs: [],
            },
          };
        } else if (kw === 'PROPERTYDEFINITIONS') {
          state = { kind: 'skip', endKeyword: 'PROPERTYDEFINITIONS' };
        } else if (kw === 'NONDEFAULTRULE' && tokens[1]) {
          state = { kind: 'skip', endKeyword: 'NONDEFAULTRULE', endName: tokens[1] };
        } else if (kw === 'BEGINEXT') {
          // BEGINEXT ends with ENDEXT (not END)
          state = { kind: 'skip', endKeyword: 'ENDEXT' };
        }
        break;
      }
    }
  }

  return data;
}

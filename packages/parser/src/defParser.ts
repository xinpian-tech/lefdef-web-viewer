// SPDX-License-Identifier: MIT

import type {
  DefBlockage,
  DefComponent,
  DefData,
  DefGroup,
  DefNet,
  DefNetConnection,
  DefNonDefaultRule,
  DefOrientation,
  DefPin,
  DefPinPort,
  DefPlacement,
  DefPlacementType,
  DefPolygon,
  DefRect,
  DefRegion,
  DefRoute,
  DefRouteRect,
  DefRouteVia,
  DefRow,
  DefSpecialNet,
  DefVia,
  DefViaLayer,
} from '@lefdef/core';
import { normalizeOrientation } from '@lefdef/core';
import { preprocess } from './preprocessor';
import {
  parseNum,
  readParenPoint,
  stripTrailingSemicolon,
  tokenizeStatement,
  unquote,
} from './tokens';

const ORIENT_SET = new Set(['N', 'S', 'E', 'W', 'FN', 'FS', 'FE', 'FW']);

function isOrientationToken(tok: string | undefined): tok is DefOrientation {
  return tok !== undefined && ORIENT_SET.has(tok.toUpperCase());
}

function readPlacement(
  tokens: readonly string[],
  idx: number,
  placementType: DefPlacementType,
): { placement: DefPlacement; nextIdx: number } {
  const pt = readParenPoint(tokens, idx);
  if (!pt) {
    return {
      placement: { placementType, x: 0, y: 0, orientation: 'N' },
      nextIdx: idx,
    };
  }
  let nextIdx = pt.nextIdx;
  let orientation: DefOrientation = 'N';
  if (isOrientationToken(tokens[nextIdx])) {
    orientation = normalizeOrientation(tokens[nextIdx]);
    nextIdx += 1;
  }
  return {
    placement: { placementType, x: pt.x, y: pt.y, orientation },
    nextIdx,
  };
}

function readRectParens(
  tokens: readonly string[],
  idx: number,
): { xl: number; yl: number; xh: number; yh: number; nextIdx: number } | null {
  const p1 = readParenPoint(tokens, idx);
  if (!p1) return null;
  const p2 = readParenPoint(tokens, p1.nextIdx);
  if (!p2) return null;
  return {
    xl: Math.min(p1.x, p2.x),
    yl: Math.min(p1.y, p2.y),
    xh: Math.max(p1.x, p2.x),
    yh: Math.max(p1.y, p2.y),
    nextIdx: p2.nextIdx,
  };
}

function readPolygonParens(
  tokens: readonly string[],
  idx: number,
): { points: Array<[number, number]>; nextIdx: number } {
  const points: Array<[number, number]> = [];
  let cur = idx;
  while (cur < tokens.length && tokens[cur] === '(') {
    const pt = readParenPoint(tokens, cur);
    if (!pt) break;
    points.push([pt.x, pt.y]);
    cur = pt.nextIdx;
  }
  return { points, nextIdx: cur };
}

function synthesizeViaRuleLayers(via: DefVia): DefViaLayer[] {
  if (!via.viaRule || !via.cutSize || !via.layerNames) {
    return [];
  }
  const [botName, cutName, topName] = via.layerNames;
  const [cw, ch] = via.cutSize;
  const [rows, cols] = via.rowCol ?? [1, 1];
  const [sx, sy] = via.cutSpacing ?? [cw, ch];
  const [ox, oy] = via.origin ?? [0, 0];
  const [bx, by, tx, ty] = via.enclosure ?? [0, 0, 0, 0];
  const [obx, oby, otx, oty] = via.offset ?? [0, 0, 0, 0];

  const arrayW = cols * cw + Math.max(0, cols - 1) * sx;
  const arrayH = rows * ch + Math.max(0, rows - 1) * sy;
  const startX = ox - arrayW * 0.5;
  const startY = oy - arrayH * 0.5;

  const botRect: DefRect = {
    layer: botName,
    xl: startX - bx + obx,
    yl: startY - by + oby,
    xh: startX + arrayW + bx + obx,
    yh: startY + arrayH + by + oby,
  };

  const cutRects: DefRect[] = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const xl = startX + c * (cw + sx);
      const yl = startY + r * (ch + sy);
      cutRects.push({
        layer: cutName,
        xl,
        yl,
        xh: xl + cw,
        yh: yl + ch,
      });
    }
  }

  const topRect: DefRect = {
    layer: topName,
    xl: startX - tx + otx,
    yl: startY - ty + oty,
    xh: startX + arrayW + tx + otx,
    yh: startY + arrayH + ty + oty,
  };

  return [
    { layerName: botName, rects: [botRect], polygons: [] },
    { layerName: cutName, rects: cutRects, polygons: [] },
    { layerName: topName, rects: [topRect], polygons: [] },
  ];
}

function parseViaEntry(tokens: readonly string[]): DefVia | null {
  if (tokens[0] !== '-' || !tokens[1]) return null;
  const via: DefVia = {
    name: tokens[1],
    layers: [],
    pattern: '',
  };
  const layerMap = new Map<string, DefViaLayer>();
  const getOrCreateLayer = (layerName: string, mask?: number): DefViaLayer => {
    const key = mask !== undefined ? `${layerName}#${mask}` : layerName;
    let entry = layerMap.get(key);
    if (!entry) {
      entry = {
        layerName,
        ...(mask !== undefined ? { mask } : {}),
        rects: [],
        polygons: [],
      };
      layerMap.set(key, entry);
      via.layers.push(entry);
    }
    return entry;
  };

  let i = 2;
  while (i < tokens.length) {
    if (tokens[i] !== '+') {
      i++;
      continue;
    }
    const kw = tokens[i + 1]?.toUpperCase();
    i += 2;

    if (kw === 'RECT') {
      let mask: number | undefined;
      if (tokens[i]?.toUpperCase() === 'MASK') {
        mask = parseNum(tokens[i + 1]);
        i += 2;
      }
      const layerName = tokens[i];
      i += 1;
      // DEF 5.8 standard syntax: + RECT layerName [+ MASK maskNum | MASK maskNum] ( xl yl ) ( xh yh )
      if (tokens[i] === '+' && tokens[i + 1]?.toUpperCase() === 'MASK') {
        mask = parseNum(tokens[i + 2]);
        i += 3;
      } else if (tokens[i]?.toUpperCase() === 'MASK') {
        mask = parseNum(tokens[i + 1]);
        i += 2;
      }
      const rect = readRectParens(tokens, i);
      if (layerName && rect) {
        const layerObj = getOrCreateLayer(layerName, mask);
        layerObj.rects.push({
          layer: layerName,
          xl: rect.xl,
          yl: rect.yl,
          xh: rect.xh,
          yh: rect.yh,
          ...(mask !== undefined ? { mask } : {}),
        });
        i = rect.nextIdx;
      }
    } else if (kw === 'POLYGON') {
      let mask: number | undefined;
      if (tokens[i]?.toUpperCase() === 'MASK') {
        mask = parseNum(tokens[i + 1]);
        i += 2;
      }
      const layerName = tokens[i];
      i += 1;
      // DEF 5.8 standard syntax: + POLYGON layerName [+ MASK maskNum | MASK maskNum] ( x1 y1 ) ...
      if (tokens[i] === '+' && tokens[i + 1]?.toUpperCase() === 'MASK') {
        mask = parseNum(tokens[i + 2]);
        i += 3;
      } else if (tokens[i]?.toUpperCase() === 'MASK') {
        mask = parseNum(tokens[i + 1]);
        i += 2;
      }
      const poly = readPolygonParens(tokens, i);
      if (layerName && poly.points.length >= 3) {
        const layerObj = getOrCreateLayer(layerName, mask);
        layerObj.polygons.push({
          layer: layerName,
          points: poly.points,
          ...(mask !== undefined ? { mask } : {}),
        });
      }
      i = poly.nextIdx;
    } else if ((kw === 'PATTERN' || kw === 'PATTERNNAME') && tokens[i]) {
      via.pattern = tokens[i];
      i += 1;
    } else if (kw === 'VIARULE' && tokens[i]) {
      via.viaRule = tokens[i];
      i += 1;
    } else if (kw === 'CUTSIZE') {
      const w = parseNum(tokens[i]);
      const h = parseNum(tokens[i + 1]);
      if (w !== undefined && h !== undefined) {
        via.cutSize = [w, h];
        i += 2;
      }
    } else if (kw === 'LAYERS' && tokens[i] && tokens[i + 1] && tokens[i + 2]) {
      via.layerNames = [tokens[i], tokens[i + 1], tokens[i + 2]];
      i += 3;
    } else if (kw === 'CUTSPACING') {
      const sx = parseNum(tokens[i]);
      const sy = parseNum(tokens[i + 1]);
      if (sx !== undefined && sy !== undefined) {
        via.cutSpacing = [sx, sy];
        i += 2;
      }
    } else if (kw === 'ENCLOSURE') {
      const bx = parseNum(tokens[i]);
      const by = parseNum(tokens[i + 1]);
      const tx = parseNum(tokens[i + 2]);
      const ty = parseNum(tokens[i + 3]);
      if (bx !== undefined && by !== undefined && tx !== undefined && ty !== undefined) {
        via.enclosure = [bx, by, tx, ty];
        i += 4;
      }
    } else if (kw === 'ROWCOL') {
      const r = parseNum(tokens[i]);
      const c = parseNum(tokens[i + 1]);
      if (r !== undefined && c !== undefined) {
        via.rowCol = [r, c];
        i += 2;
      }
    } else if (kw === 'ORIGIN') {
      const ox = parseNum(tokens[i]);
      const oy = parseNum(tokens[i + 1]);
      if (ox !== undefined && oy !== undefined) {
        via.origin = [ox, oy];
        i += 2;
      }
    } else if (kw === 'OFFSET') {
      const obx = parseNum(tokens[i]);
      const oby = parseNum(tokens[i + 1]);
      const otx = parseNum(tokens[i + 2]);
      const oty = parseNum(tokens[i + 3]);
      if (obx !== undefined && oby !== undefined && otx !== undefined && oty !== undefined) {
        via.offset = [obx, oby, otx, oty];
        i += 4;
      }
    }
  }

  if (via.layers.length === 0 && via.viaRule && via.cutSize && via.layerNames) {
    via.layers = synthesizeViaRuleLayers(via);
  }
  return via;
}

function parseRowTokens(tokens: readonly string[], startIdx: number): DefRow | null {
  const name = tokens[startIdx];
  const siteName = tokens[startIdx + 1];
  const x = parseNum(tokens[startIdx + 2]);
  const y = parseNum(tokens[startIdx + 3]);
  const orientTok = tokens[startIdx + 4];
  if (!name || !siteName || x === undefined || y === undefined || !orientTok) {
    return null;
  }

  const row: DefRow = {
    name,
    siteName,
    x,
    y,
    orient: normalizeOrientation(orientTok),
    numX: 1,
    numY: 1,
    stepX: 0,
    stepY: 0,
  };

  let idx = startIdx + 5;
  if (tokens[idx]?.toUpperCase() === 'DO') {
    const nx = parseNum(tokens[idx + 1]);
    if (nx !== undefined && tokens[idx + 2]?.toUpperCase() === 'BY') {
      const ny = parseNum(tokens[idx + 3]);
      if (ny !== undefined) {
        row.numX = nx;
        row.numY = ny;
        idx += 4;
        if (tokens[idx]?.toUpperCase() === 'STEP') {
          const sx = parseNum(tokens[idx + 1]);
          const sy = parseNum(tokens[idx + 2]);
          if (sx !== undefined) row.stepX = sx;
          if (sy !== undefined) row.stepY = sy;
        }
      }
    }
  }

  return row;
}

function parseComponentEntry(tokens: readonly string[]): DefComponent | null {
  if (tokens[0] !== '-' || !tokens[1] || !tokens[2]) return null;

  const comp: DefComponent = {
    name: tokens[1],
    macroName: tokens[2],
    properties: [],
  };

  let i = 3;
  while (i < tokens.length) {
    if (tokens[i] !== '+') {
      i++;
      continue;
    }
    const kw = tokens[i + 1]?.toUpperCase();
    i += 2;

    if (kw === 'PLACED' || kw === 'FIXED' || kw === 'COVER') {
      const { placement, nextIdx } = readPlacement(tokens, i, kw);
      comp.placement = placement;
      i = nextIdx;
    } else if (kw === 'UNPLACED') {
      if (tokens[i] === '(') {
        const { placement, nextIdx } = readPlacement(tokens, i, 'UNPLACED');
        comp.placement = placement;
        i = nextIdx;
      } else {
        comp.placement = { placementType: 'UNPLACED', x: 0, y: 0, orientation: 'N' };
      }
    } else if (kw === 'HALO') {
      let soft = false;
      if (tokens[i]?.toUpperCase() === 'SOFT') {
        soft = true;
        i += 1;
      }
      const l = parseNum(tokens[i]);
      const b = parseNum(tokens[i + 1]);
      const r = parseNum(tokens[i + 2]);
      const t = parseNum(tokens[i + 3]);
      if (l !== undefined && b !== undefined && r !== undefined && t !== undefined) {
        comp.halo = { left: l, bottom: b, right: r, top: t, ...(soft ? { soft: true } : {}) };
        i += 4;
      }
    } else if (kw === 'ROUTINGHALO') {
      const n1 = parseNum(tokens[i]);
      const n2 = parseNum(tokens[i + 1]);
      const n3 = parseNum(tokens[i + 2]);
      const n4 = parseNum(tokens[i + 3]);
      if (n1 !== undefined && n2 !== undefined && n3 !== undefined && n4 !== undefined) {
        comp.routingHalo = [n1, n2, n3, n4];
        i += 4;
      } else if (n1 !== undefined && tokens[i + 1] && tokens[i + 2]) {
        comp.routingHaloRule = {
          haloDist: n1,
          minLayer: tokens[i + 1],
          maxLayer: tokens[i + 2],
        };
        i += 3;
      }
    } else if (kw === 'SOURCE' && tokens[i]) {
      comp.source = tokens[i];
      i += 1;
    } else if (kw === 'WEIGHT') {
      const w = parseNum(tokens[i]);
      if (w !== undefined) {
        comp.weight = w;
        i += 1;
      }
    } else if ((kw === 'EEQMASTER' || kw === 'EEQ') && tokens[i]) {
      comp.eeq = tokens[i];
      i += 1;
    } else if (kw === 'REGION' && tokens[i]) {
      comp.region = tokens[i];
      i += 1;
    } else if (kw === 'GENERATE' && tokens[i]) {
      comp.generate = tokens[i];
      i += 1;
    } else if (kw === 'FOREIGN' && tokens[i]) {
      const fname = tokens[i];
      i += 1;
      const pt = readParenPoint(tokens, i);
      if (pt) {
        i = pt.nextIdx;
        let orient: DefOrientation = 'N';
        if (isOrientationToken(tokens[i])) {
          orient = normalizeOrientation(tokens[i]);
          i += 1;
        }
        comp.foreign = { name: fname, x: pt.x, y: pt.y, orient };
      } else {
        comp.foreign = { name: fname, x: 0, y: 0, orient: 'N' };
      }
    } else if (kw === 'MASKSHIFT') {
      const shifts: number[] = [];
      while (i < tokens.length && tokens[i] !== '+') {
        const m = parseNum(tokens[i]);
        if (m === undefined) break;
        shifts.push(m);
        i += 1;
      }
      if (shifts.length > 0) comp.maskShift = shifts;
    } else if (kw === 'POWER') {
      const p = parseNum(tokens[i]);
      if (p !== undefined) {
        comp.power = p;
        i += 1;
      }
    } else if (kw === 'GROUND' && tokens[i]) {
      comp.ground = tokens[i];
      i += 1;
    } else if (kw === 'PROPERTY') {
      while (i + 1 < tokens.length && tokens[i] !== '+') {
        comp.properties.push([tokens[i], unquote(tokens[i + 1])]);
        i += 2;
      }
    }
  }

  return comp;
}

function parsePinEntry(tokens: readonly string[]): DefPin | null {
  if (tokens[0] !== '-' || !tokens[1]) return null;

  const pin: DefPin = {
    name: tokens[1],
    net: tokens[1],
    useType: '',
    status: '',
    direction: '',
    orient: 'N',
    x: 0,
    y: 0,
    rects: [],
    polygons: [],
    ports: [],
  };

  let currentPort: DefPinPort | null = null;
  let hasPrimaryPlacement = false;

  const ensurePort = (): DefPinPort => {
    if (!currentPort) {
      currentPort = { rects: [], polygons: [] };
      pin.ports.push(currentPort);
    }
    return currentPort;
  };

  let i = 2;
  while (i < tokens.length) {
    if (tokens[i] !== '+') {
      i++;
      continue;
    }
    const kw = tokens[i + 1]?.toUpperCase();
    i += 2;

    if (kw === 'NET' && tokens[i]) {
      pin.net = tokens[i];
      i += 1;
    } else if (kw === 'SPECIAL') {
      pin.special = true;
    } else if (kw === 'DIRECTION' && tokens[i]) {
      pin.direction = tokens[i].toUpperCase();
      i += 1;
    } else if (kw === 'USE' && tokens[i]) {
      pin.useType = tokens[i].toUpperCase();
      i += 1;
    } else if (kw === 'PORT') {
      currentPort = { rects: [], polygons: [] };
      pin.ports.push(currentPort);
    } else if (kw === 'LAYER' && tokens[i]) {
      const layerName = tokens[i];
      i += 1;
      let mask: number | undefined;
      while (i < tokens.length && tokens[i] !== '(' && tokens[i] !== '+') {
        const sub = tokens[i].toUpperCase();
        if (sub === 'MASK') {
          mask = parseNum(tokens[i + 1]);
          i += 2;
        } else if (sub === 'SPACING' || sub === 'DESIGNRULEWIDTH') {
          i += 2;
        } else {
          i += 1;
        }
      }
      const rect = readRectParens(tokens, i);
      if (rect) {
        const defRect: DefRect = {
          layer: layerName,
          xl: rect.xl,
          yl: rect.yl,
          xh: rect.xh,
          yh: rect.yh,
          ...(mask !== undefined ? { mask } : {}),
        };
        pin.rects.push(defRect);
        ensurePort().rects.push(defRect);
        i = rect.nextIdx;
      }
    } else if (kw === 'POLYGON' && tokens[i]) {
      const layerName = tokens[i];
      i += 1;
      let mask: number | undefined;
      while (i < tokens.length && tokens[i] !== '(' && tokens[i] !== '+') {
        const sub = tokens[i].toUpperCase();
        if (sub === 'MASK') {
          mask = parseNum(tokens[i + 1]);
          i += 2;
        } else if (sub === 'SPACING' || sub === 'DESIGNRULEWIDTH') {
          i += 2;
        } else {
          i += 1;
        }
      }
      const poly = readPolygonParens(tokens, i);
      if (poly.points.length >= 3) {
        const defPoly: DefPolygon = {
          layer: layerName,
          points: poly.points,
          ...(mask !== undefined ? { mask } : {}),
        };
        pin.polygons.push(defPoly);
        ensurePort().polygons.push(defPoly);
      }
      i = poly.nextIdx;
    } else if (kw === 'PLACED' || kw === 'FIXED' || kw === 'COVER') {
      const { placement, nextIdx } = readPlacement(tokens, i, kw);
      ensurePort().placement = placement;
      if (!hasPrimaryPlacement) {
        pin.status = placement.placementType;
        pin.x = placement.x;
        pin.y = placement.y;
        pin.orient = placement.orientation;
        hasPrimaryPlacement = true;
      }
      i = nextIdx;
    } else if (kw === 'UNPLACED') {
      const placement: DefPlacement = {
        placementType: 'UNPLACED',
        x: 0,
        y: 0,
        orientation: 'N',
      };
      ensurePort().placement = placement;
      if (!hasPrimaryPlacement) {
        pin.status = 'UNPLACED';
        hasPrimaryPlacement = true;
      }
    }
  }

  return pin;
}

/**
 * Parse a DEF routing section starting at `ROUTED`/`FIXED`/`COVER`/`SHIELD`/`NOSHIELD`
 * (including any chained `NEW` segments) until the next top-level `+` clause or end of statement.
 */
function parseRoutingSection(
  tokens: readonly string[],
  startIdx: number,
  initialRoutingType: string,
): { routes: DefRoute[]; nextIdx: number } {
  const routes: DefRoute[] = [];
  let i = startIdx;
  let currentRoutingType = initialRoutingType;
  let lastX: number | undefined;
  let lastY: number | undefined;

  // If initialRoutingType is SHIELD, consume shieldNetName
  if (initialRoutingType === 'SHIELD' && tokens[i] && tokens[i] !== '(' && tokens[i] !== '+') {
    i += 1;
  }

  while (i < tokens.length) {
    if (tokens[i] === '+') {
      break;
    }
    const layer = tokens[i];
    if (!layer) break;
    i += 1;

    let width = 0;
    const maybeWidth = parseNum(tokens[i]);
    if (maybeWidth !== undefined) {
      width = maybeWidth;
      i += 1;
    }

    const route: DefRoute = {
      layer,
      width,
      routingType: currentRoutingType,
      points: [],
      vias: [],
      rects: [],
    };

    // Parse segment modifiers before points: + SHAPE <s >, TAPER, TAPERRULE <r>, STYLE <n>, MASK <m>
    while (i < tokens.length) {
      const tok = tokens[i];
      const up = tok.toUpperCase();
      if (tok === '+' && tokens[i + 1]?.toUpperCase() === 'SHAPE' && tokens[i + 2]) {
        route.shape = tokens[i + 2].toUpperCase();
        i += 3;
      } else if (up === 'TAPER') {
        route.taper = true;
        i += 1;
      } else if (up === 'TAPERRULE' && tokens[i + 1]) {
        route.taperRule = tokens[i + 1];
        i += 2;
      } else if (up === 'STYLE') {
        const s = parseNum(tokens[i + 1]);
        if (s !== undefined) route.style = s;
        i += 2;
      } else if (up === 'MASK' && tokens[i + 2] === '(') {
        const m = parseNum(tokens[i + 1]);
        if (m !== undefined) route.mask = m;
        i += 2;
      } else {
        break;
      }
    }

    // Parse points, vias, RECTs, VIRTUALs until NEW, top-level +, or end
    while (i < tokens.length) {
      const tok = tokens[i];
      if (tok === '+') {
        break;
      }
      const up = tok.toUpperCase();
      if (up === 'NEW') {
        i += 1;
        currentRoutingType = 'NEW';
        break;
      }

      if (tok === '(') {
        // ( x y [ext] ) with * wildcard inheritance
        let closeIdx = i + 1;
        while (closeIdx < tokens.length && tokens[closeIdx] !== ')') {
          closeIdx++;
        }
        if (closeIdx < tokens.length && closeIdx - i >= 3) {
          const xTok = tokens[i + 1];
          const yTok = tokens[i + 2];
          const extTok = closeIdx - i >= 4 ? tokens[i + 3] : undefined;
          const x = xTok === '*' ? (lastX ?? 0) : (parseNum(xTok) ?? 0);
          const y = yTok === '*' ? (lastY ?? 0) : (parseNum(yTok) ?? 0);
          const ext = parseNum(extTok);
          lastX = x;
          lastY = y;
          route.points.push(ext !== undefined ? { x, y, ext } : { x, y });
          i = closeIdx + 1;
        } else {
          i += 1;
        }
        continue;
      }

      if (up === 'VIRTUAL' && tokens[i + 1] === '(') {
        const pt = readParenPoint(tokens, i + 1);
        if (pt) {
          lastX = pt.x;
          lastY = pt.y;
          i = pt.nextIdx;
        } else {
          i += 1;
        }
        continue;
      }

      let itemMask: number | undefined;
      if (up === 'MASK') {
        itemMask = parseNum(tokens[i + 1]);
        i += 2;
        if (i >= tokens.length) break;
      }

      const curTok = tokens[i];
      const curUp = curTok.toUpperCase();

      if (curTok === '(') {
        // MASK followed by wire point
        if (itemMask !== undefined && route.mask === undefined) {
          route.mask = itemMask;
        }
        continue;
      }

      if (curUp === 'RECT') {
        i += 1;
        if (tokens[i]?.toUpperCase() === 'MASK') {
          itemMask = parseNum(tokens[i + 1]);
          i += 2;
        }
        if (tokens[i] === '(') {
          let closeIdx = i + 1;
          while (closeIdx < tokens.length && tokens[closeIdx] !== ')') {
            closeIdx++;
          }
          const innerCount = closeIdx - i - 1;
          if (innerCount === 4) {
            const dx1 = parseNum(tokens[i + 1]) ?? 0;
            const dy1 = parseNum(tokens[i + 2]) ?? 0;
            const dx2 = parseNum(tokens[i + 3]) ?? 0;
            const dy2 = parseNum(tokens[i + 4]) ?? 0;
            const bx = lastX ?? 0;
            const by = lastY ?? 0;
            const x1 = bx + dx1;
            const y1 = by + dy1;
            const x2 = bx + dx2;
            const y2 = by + dy2;
            const rr: DefRouteRect = {
              xl: Math.min(x1, x2),
              yl: Math.min(y1, y2),
              xh: Math.max(x1, x2),
              yh: Math.max(y1, y2),
              ...(itemMask !== undefined ? { mask: itemMask } : {}),
            };
            route.rects.push(rr);
            i = closeIdx + 1;
            continue;
          } else if (innerCount === 2) {
            const r = readRectParens(tokens, i);
            if (r) {
              route.rects.push({
                xl: r.xl,
                yl: r.yl,
                xh: r.xh,
                yh: r.yh,
                ...(itemMask !== undefined ? { mask: itemMask } : {}),
              });
              i = r.nextIdx;
              continue;
            }
          }
        }
        continue;
      }

      // Otherwise treat token as viaName [orient] [DO nx BY ny STEP sx sy]
      const viaName = curTok;
      i += 1;
      let orient: DefOrientation | undefined;
      if (isOrientationToken(tokens[i])) {
        orient = normalizeOrientation(tokens[i]);
        i += 1;
      }
      let numX: number | undefined;
      let numY: number | undefined;
      let stepX: number | undefined;
      let stepY: number | undefined;
      if (tokens[i]?.toUpperCase() === 'DO') {
        const nx = parseNum(tokens[i + 1]);
        if (nx !== undefined && tokens[i + 2]?.toUpperCase() === 'BY') {
          const ny = parseNum(tokens[i + 3]);
          if (ny !== undefined) {
            numX = nx;
            numY = ny;
            i += 4;
            if (tokens[i]?.toUpperCase() === 'STEP') {
              const sx = parseNum(tokens[i + 1]);
              const sy = parseNum(tokens[i + 2]);
              if (sx !== undefined && sy !== undefined) {
                stepX = sx;
                stepY = sy;
                i += 3;
              }
            }
          }
        }
      }

      const viaObj: DefRouteVia = {
        viaName,
        x: lastX ?? 0,
        y: lastY ?? 0,
        ...(orient !== undefined ? { orient } : {}),
        ...(itemMask !== undefined ? { mask: itemMask } : {}),
        ...(numX !== undefined ? { numX } : {}),
        ...(numY !== undefined ? { numY } : {}),
        ...(stepX !== undefined ? { stepX } : {}),
        ...(stepY !== undefined ? { stepY } : {}),
      };
      route.vias.push(viaObj);
    }

    routes.push(route);
    if (i < tokens.length && tokens[i] === '+') {
      break;
    }
  }

  return { routes, nextIdx: i };
}

function parseNetEntry(tokens: readonly string[]): DefNet | null {
  if (tokens[0] !== '-' || !tokens[1]) return null;

  const net: DefNet = {
    name: tokens[1],
    connections: [],
    pinCount: 0,
    useType: '',
    source: '',
    pattern: '',
    shielded: false,
    shieldNets: [],
    properties: [],
    routes: [],
  };

  let i = 2;
  // Parse connections before first '+'
  while (i < tokens.length && tokens[i] !== '+') {
    const up = tokens[i].toUpperCase();
    let mustJoin = false;
    if (up === 'MUSTJOIN') {
      mustJoin = true;
      i += 1;
    }
    if (tokens[i] === '(') {
      let closeIdx = i + 1;
      while (closeIdx < tokens.length && tokens[closeIdx] !== ')') {
        closeIdx++;
      }
      const inst = tokens[i + 1];
      const pin = tokens[i + 2];
      if (inst && pin && closeIdx < tokens.length) {
        const isPin = inst.toUpperCase() === 'PIN';
        let synthesized = false;
        for (let k = i + 3; k < closeIdx; k++) {
          if (tokens[k].toUpperCase() === 'SYNTHESIZED') {
            synthesized = true;
          }
        }
        const conn: DefNetConnection = {
          instance: inst,
          pin,
          isPin,
          ...(synthesized ? { synthesized: true } : {}),
          ...(mustJoin ? { mustJoin: true } : {}),
        };
        net.connections.push(conn);
      }
      i = closeIdx + 1;
    } else {
      i += 1;
    }
  }
  net.pinCount = net.connections.length;

  // Parse '+' clauses
  while (i < tokens.length) {
    if (tokens[i] !== '+') {
      i++;
      continue;
    }
    const kw = tokens[i + 1]?.toUpperCase();
    i += 2;

    if (kw === 'USE' && tokens[i]) {
      net.useType = tokens[i].toUpperCase();
      i += 1;
    } else if (kw === 'WEIGHT') {
      const w = parseNum(tokens[i]);
      if (w !== undefined) {
        net.weight = w;
        i += 1;
      }
    } else if (kw === 'SOURCE' && tokens[i]) {
      net.source = tokens[i];
      i += 1;
    } else if (kw === 'PATTERN' && tokens[i]) {
      net.pattern = tokens[i];
      i += 1;
    } else if (kw === 'ORIGINAL' && tokens[i]) {
      net.originalNet = tokens[i];
      i += 1;
    } else if (kw === 'SHIELDNET' && tokens[i]) {
      net.shieldNets.push(tokens[i]);
      net.shielded = true;
      i += 1;
    } else if (kw === 'NONDEFAULTRULE' && tokens[i]) {
      net.nonDefaultRule = tokens[i];
      i += 1;
    } else if (kw === 'XTALK') {
      const v = parseNum(tokens[i]);
      if (v !== undefined) {
        net.xtalk = v;
        i += 1;
      }
    } else if (kw === 'FREQUENCY') {
      const v = parseNum(tokens[i]);
      if (v !== undefined) {
        net.frequency = v;
        i += 1;
      }
    } else if (kw === 'FIXEDBUMP') {
      net.fixedBump = true;
    } else if (kw === 'ESTCAP') {
      const v = parseNum(tokens[i]);
      if (v !== undefined) {
        net.estCap = v;
        i += 1;
      }
    } else if (kw === 'PROPERTY') {
      while (i + 1 < tokens.length && tokens[i] !== '+') {
        net.properties.push([tokens[i], unquote(tokens[i + 1])]);
        i += 2;
      }
    } else if (
      kw === 'ROUTED' ||
      kw === 'FIXED' ||
      kw === 'COVER' ||
      kw === 'SHIELD' ||
      kw === 'NOSHIELD'
    ) {
      if (kw === 'SHIELD') {
        net.shielded = true;
        if (tokens[i] && tokens[i] !== '(' && tokens[i] !== '+') {
          if (!net.shieldNets.includes(tokens[i])) {
            net.shieldNets.push(tokens[i]);
          }
        }
      }
      const { routes, nextIdx } = parseRoutingSection(tokens, i, kw);
      net.routes.push(...routes);
      i = nextIdx;
    }
  }

  return net;
}

function parseSpecialNetEntry(tokens: readonly string[]): DefSpecialNet | null {
  if (tokens[0] !== '-' || !tokens[1]) return null;

  const snet: DefSpecialNet = {
    name: tokens[1],
    connections: [],
    routes: [],
    rects: [],
    polygons: [],
    properties: [],
  };

  let i = 2;
  while (i < tokens.length && tokens[i] !== '+') {
    if (tokens[i] === '(') {
      let closeIdx = i + 1;
      while (closeIdx < tokens.length && tokens[closeIdx] !== ')') {
        closeIdx++;
      }
      if (tokens[i + 1] && tokens[i + 2] && closeIdx < tokens.length) {
        snet.connections.push([tokens[i + 1], tokens[i + 2]]);
      }
      i = closeIdx + 1;
    } else {
      i += 1;
    }
  }

  while (i < tokens.length) {
    if (tokens[i] !== '+') {
      i++;
      continue;
    }
    const kw = tokens[i + 1]?.toUpperCase();
    i += 2;

    if (kw === 'USE' && tokens[i]) {
      snet.useType = tokens[i].toUpperCase();
      i += 1;
    } else if (kw === 'WEIGHT') {
      const w = parseNum(tokens[i]);
      if (w !== undefined) {
        snet.weight = w;
        i += 1;
      }
    } else if (kw === 'VOLTAGE') {
      const v = parseNum(tokens[i]);
      if (v !== undefined) {
        snet.voltage = v;
        i += 1;
      }
    } else if (kw === 'ORIGINAL' && tokens[i]) {
      snet.originalNet = tokens[i];
      i += 1;
    } else if (kw === 'SOURCE' && tokens[i]) {
      snet.source = tokens[i];
      i += 1;
    } else if (kw === 'PATTERN' && tokens[i]) {
      snet.pattern = tokens[i];
      i += 1;
    } else if (kw === 'FIXEDBUMP') {
      snet.fixedBump = true;
    } else if (kw === 'PROPERTY') {
      while (i + 1 < tokens.length && tokens[i] !== '+') {
        snet.properties.push([tokens[i], unquote(tokens[i + 1])]);
        i += 2;
      }
    } else if (kw === 'RECT' && tokens[i]) {
      const layerName = tokens[i];
      i += 1;
      let mask: number | undefined;
      if (tokens[i] === '+' && tokens[i + 1]?.toUpperCase() === 'MASK') {
        mask = parseNum(tokens[i + 2]);
        i += 3;
      } else if (tokens[i]?.toUpperCase() === 'MASK') {
        mask = parseNum(tokens[i + 1]);
        i += 2;
      }
      const rect = readRectParens(tokens, i);
      if (rect) {
        snet.rects.push({
          layer: layerName,
          xl: rect.xl,
          yl: rect.yl,
          xh: rect.xh,
          yh: rect.yh,
          ...(mask !== undefined ? { mask } : {}),
        });
        i = rect.nextIdx;
      }
    } else if (kw === 'POLYGON' && tokens[i]) {
      const layerName = tokens[i];
      i += 1;
      let mask: number | undefined;
      if (tokens[i] === '+' && tokens[i + 1]?.toUpperCase() === 'MASK') {
        mask = parseNum(tokens[i + 2]);
        i += 3;
      } else if (tokens[i]?.toUpperCase() === 'MASK') {
        mask = parseNum(tokens[i + 1]);
        i += 2;
      }
      const poly = readPolygonParens(tokens, i);
      if (poly.points.length >= 3) {
        snet.polygons.push({
          layer: layerName,
          points: poly.points,
          ...(mask !== undefined ? { mask } : {}),
        });
      }
      i = poly.nextIdx;
    } else if (
      kw === 'ROUTED' ||
      kw === 'FIXED' ||
      kw === 'COVER' ||
      kw === 'SHIELD' ||
      kw === 'NOSHIELD'
    ) {
      const { routes, nextIdx } = parseRoutingSection(tokens, i, kw);
      snet.routes.push(...routes);
      i = nextIdx;
    }
  }

  return snet;
}

function parseBlockageEntry(tokens: readonly string[]): DefBlockage | null {
  if (tokens[0] !== '-' || !tokens[1]) return null;
  const kindTok = tokens[1].toUpperCase();

  const blockage: DefBlockage = {
    kind: kindTok === 'PLACEMENT' ? 'PLACEMENT' : 'LAYER',
    rects: [],
    polygons: [],
  };

  let i = 2;
  if (blockage.kind === 'LAYER' && tokens[i]) {
    blockage.layer = tokens[i];
    i += 1;
  }

  while (i < tokens.length) {
    const tok = tokens[i];
    const up = tok.toUpperCase();

    if (tok === '+') {
      const kw = tokens[i + 1]?.toUpperCase();
      i += 2;
      if (kw === 'SOFT') {
        blockage.soft = true;
      } else if (kw === 'PARTIAL') {
        const p = parseNum(tokens[i]);
        if (p !== undefined) {
          blockage.partial = p;
          i += 1;
        }
      } else if (kw === 'SPACING') {
        const s = parseNum(tokens[i]);
        if (s !== undefined) {
          blockage.spacing = s;
          i += 1;
        }
      } else if (kw === 'DESIGNRULEWIDTH') {
        const w = parseNum(tokens[i]);
        if (w !== undefined) {
          blockage.designRuleWidth = w;
          i += 1;
        }
      } else if (kw === 'COMPONENT' && tokens[i]) {
        blockage.component = tokens[i];
        i += 1;
      }
    } else if (up === 'RECT') {
      i += 1;
      const rect = readRectParens(tokens, i);
      if (rect) {
        blockage.rects.push([rect.xl, rect.yl, rect.xh, rect.yh]);
        i = rect.nextIdx;
      }
    } else if (up === 'POLYGON') {
      i += 1;
      const poly = readPolygonParens(tokens, i);
      if (poly.points.length >= 3) {
        blockage.polygons.push(poly.points);
      }
      i = poly.nextIdx;
    } else {
      i += 1;
    }
  }

  return blockage;
}

function parseRegionEntry(tokens: readonly string[]): DefRegion | null {
  if (tokens[0] !== '-' || !tokens[1]) return null;
  const region: DefRegion = {
    name: tokens[1],
    regionType: 'FENCE',
    rects: [],
  };

  let i = 2;
  while (i < tokens.length) {
    if (tokens[i] === '(') {
      const rect = readRectParens(tokens, i);
      if (rect) {
        region.rects.push([rect.xl, rect.yl, rect.xh, rect.yh]);
        i = rect.nextIdx;
      } else {
        i += 1;
      }
    } else if (tokens[i] === '+' && tokens[i + 1]?.toUpperCase() === 'TYPE' && tokens[i + 2]) {
      const rt = tokens[i + 2].toUpperCase();
      if (rt === 'FENCE' || rt === 'GUIDE') {
        region.regionType = rt;
      }
      i += 3;
    } else {
      i += 1;
    }
  }

  return region;
}

function parseGroupEntry(tokens: readonly string[]): DefGroup | null {
  if (tokens[0] !== '-' || !tokens[1]) return null;
  const group: DefGroup = {
    name: tokens[1],
    patterns: [],
  };

  let i = 2;
  while (i < tokens.length && tokens[i] !== '+') {
    group.patterns.push(unquote(tokens[i]));
    i += 1;
  }
  while (i < tokens.length) {
    if (tokens[i] === '+' && tokens[i + 1]?.toUpperCase() === 'REGION' && tokens[i + 2]) {
      group.region = tokens[i + 2];
      i += 3;
    } else {
      i += 1;
    }
  }
  return group;
}

function parseNonDefaultRuleEntry(tokens: readonly string[]): DefNonDefaultRule | null {
  if (tokens[0] !== '-' || !tokens[1]) return null;
  const rule: DefNonDefaultRule = {
    name: tokens[1],
    layers: [],
    vias: [],
  };

  let i = 2;
  while (i < tokens.length) {
    if (tokens[i] !== '+') {
      i++;
      continue;
    }
    const kw = tokens[i + 1]?.toUpperCase();
    i += 2;

    if (kw === 'HARDSPACING') {
      rule.hardSpacing = true;
    } else if (kw === 'VIA' && tokens[i]) {
      rule.vias.push(tokens[i]);
      i += 1;
    } else if (kw === 'LAYER' && tokens[i]) {
      const layerName = tokens[i];
      i += 1;
      let width = 0;
      let spacing: number | undefined;
      let wireExt: number | undefined;
      while (i < tokens.length && tokens[i] !== '+') {
        const sub = tokens[i].toUpperCase();
        if (sub === 'WIDTH') {
          width = parseNum(tokens[i + 1]) ?? width;
          i += 2;
        } else if (sub === 'SPACING') {
          spacing = parseNum(tokens[i + 1]);
          i += 2;
        } else if (sub === 'WIREEXT') {
          wireExt = parseNum(tokens[i + 1]);
          i += 2;
        } else {
          i += 1;
        }
      }
      rule.layers.push({
        name: layerName,
        width,
        ...(spacing !== undefined ? { spacing } : {}),
        ...(wireExt !== undefined ? { wireExt } : {}),
      });
    }
  }

  return rule;
}

type DefSection =
  | 'TOP'
  | 'VIAS'
  | 'ROWS'
  | 'NONDEFAULTRULES'
  | 'REGIONS'
  | 'COMPONENTS'
  | 'PINS'
  | 'BLOCKAGES'
  | 'SPECIALNETS'
  | 'NETS'
  | 'GROUPS'
  | 'PROPERTYDEFINITIONS'
  | 'SKIP';

/**
 * Parse a DEF 5.8 file string into a structured `DefData` object.
 */
export function parseDef(content: string): DefData {
  const { lines } = preprocess(content);

  const data: DefData = {
    designName: '',
    dividerChar: '/',
    busBitChars: '[]',
    unitsPerMicron: 1000,
    dieAreaPoints: [],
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
  };

  let section: DefSection = 'TOP';
  let skipEndSection = '';

  for (const rawLine of lines) {
    const tokens = stripTrailingSemicolon(tokenizeStatement(rawLine));
    if (tokens.length === 0) continue;

    const kw = tokens[0].toUpperCase();

    if (section !== 'TOP') {
      if (kw === 'END') {
        const endSec = tokens[1]?.toUpperCase() ?? '';
        if (section === 'SKIP') {
          if (!endSec || endSec === skipEndSection) {
            section = 'TOP';
          }
        } else if (!endSec || endSec === section) {
          section = 'TOP';
        }
        continue;
      }

      switch (section) {
        case 'VIAS': {
          const via = parseViaEntry(tokens);
          if (via) data.vias.push(via);
          break;
        }
        case 'ROWS': {
          const startIdx = tokens[0] === '-' ? 1 : 0;
          const row = parseRowTokens(tokens, startIdx);
          if (row) data.rows.push(row);
          break;
        }
        case 'NONDEFAULTRULES': {
          const ndr = parseNonDefaultRuleEntry(tokens);
          if (ndr) data.nonDefaultRules.push(ndr);
          break;
        }
        case 'REGIONS': {
          const reg = parseRegionEntry(tokens);
          if (reg) data.regions.push(reg);
          break;
        }
        case 'COMPONENTS': {
          const comp = parseComponentEntry(tokens);
          if (comp) data.components.push(comp);
          break;
        }
        case 'PINS': {
          const pin = parsePinEntry(tokens);
          if (pin) data.pins.push(pin);
          break;
        }
        case 'BLOCKAGES': {
          const blk = parseBlockageEntry(tokens);
          if (blk) data.blockages.push(blk);
          break;
        }
        case 'SPECIALNETS': {
          const snet = parseSpecialNetEntry(tokens);
          if (snet) data.specialNets.push(snet);
          break;
        }
        case 'NETS': {
          const net = parseNetEntry(tokens);
          if (net) data.nets.push(net);
          break;
        }
        case 'GROUPS': {
          const grp = parseGroupEntry(tokens);
          if (grp) data.groups.push(grp);
          break;
        }
        case 'PROPERTYDEFINITIONS':
        case 'SKIP':
          break;
      }
      continue;
    }

    // Top-level DEF statements
    if (kw === 'VERSION' && tokens[1]) {
      data.version = tokens[1];
    } else if (kw === 'DESIGN' && tokens[1]) {
      data.designName = tokens[1];
    } else if (kw === 'DIVIDERCHAR' && tokens[1]) {
      data.dividerChar = unquote(tokens[1]);
    } else if (kw === 'BUSBITCHARS' && tokens[1]) {
      data.busBitChars = unquote(tokens[1]);
    } else if (
      kw === 'UNITS' &&
      tokens[1]?.toUpperCase() === 'DISTANCE' &&
      tokens[2]?.toUpperCase() === 'MICRONS'
    ) {
      const dbu = parseNum(tokens[3]);
      if (dbu !== undefined && dbu > 0) data.unitsPerMicron = dbu;
    } else if (kw === 'DIEAREA') {
      const poly = readPolygonParens(tokens, 1);
      data.dieAreaPoints = poly.points;
    } else if (kw === 'ROW') {
      const row = parseRowTokens(tokens, 1);
      if (row) data.rows.push(row);
    } else if (kw === 'TRACKS' && tokens[1]) {
      const dir = tokens[1].toUpperCase();
      if (dir === 'X' || dir === 'Y') {
        const offset = parseNum(tokens[2]);
        const doIdx = tokens.findIndex((t, idx) => idx >= 3 && t.toUpperCase() === 'DO');
        const stepIdx = tokens.findIndex((t, idx) => idx >= 3 && t.toUpperCase() === 'STEP');
        const num = doIdx !== -1 ? parseNum(tokens[doIdx + 1]) : undefined;
        const step = stepIdx !== -1 ? parseNum(tokens[stepIdx + 1]) : undefined;
        if (offset !== undefined && num !== undefined && step !== undefined) {
          let mask: number | undefined;
          const maskIdx = tokens.findIndex((t, idx) => idx >= 3 && t.toUpperCase() === 'MASK');
          if (maskIdx !== -1) {
            mask = parseNum(tokens[maskIdx + 1]);
          }
          const layerIdx = tokens.findIndex((t, idx) => idx >= 3 && t.toUpperCase() === 'LAYER');
          const layers = layerIdx !== -1 ? tokens.slice(layerIdx + 1) : [];
          data.tracks.push({
            direction: dir,
            offset,
            num,
            step,
            layers,
            ...(mask !== undefined ? { mask } : {}),
          });
        }
      }
    } else if (kw === 'GCELLGRID' && tokens[1]) {
      const dir = tokens[1].toUpperCase();
      if (dir === 'X' || dir === 'Y') {
        const offset = parseNum(tokens[2]);
        const doIdx = tokens.findIndex((t, idx) => idx >= 3 && t.toUpperCase() === 'DO');
        const stepIdx = tokens.findIndex((t, idx) => idx >= 3 && t.toUpperCase() === 'STEP');
        const count = doIdx !== -1 ? parseNum(tokens[doIdx + 1]) : undefined;
        const step = stepIdx !== -1 ? parseNum(tokens[stepIdx + 1]) : undefined;
        if (offset !== undefined && count !== undefined && step !== undefined) {
          data.gCellGrids.push({ direction: dir, offset, count, step });
        }
      }
    } else if (
      kw === 'VIAS' ||
      kw === 'ROWS' ||
      kw === 'NONDEFAULTRULES' ||
      kw === 'REGIONS' ||
      kw === 'COMPONENTS' ||
      kw === 'PINS' ||
      kw === 'BLOCKAGES' ||
      kw === 'SPECIALNETS' ||
      kw === 'NETS' ||
      kw === 'GROUPS' ||
      kw === 'PROPERTYDEFINITIONS'
    ) {
      section = kw;
    } else if (
      kw === 'FILLS' ||
      kw === 'SLOTS' ||
      kw === 'SCANCHAINS' ||
      kw === 'PINPROPERTIES' ||
      kw === 'STYLES'
    ) {
      section = 'SKIP';
      skipEndSection = kw;
    }
  }

  return data;
}

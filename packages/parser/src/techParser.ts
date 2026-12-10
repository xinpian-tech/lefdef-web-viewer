// SPDX-License-Identifier: MIT

import type {
  LayerDirection,
  LayerFillMode,
  LayerPurpose,
  LayerStyle,
  LefData,
  LefSite,
  TechData,
  TechLayerRule,
  TechLayerType,
} from '@lefdef/core';
import { createDefaultLayerStyle, getDefaultLayerColor, getLayerZOrder } from '@lefdef/core';

const NAMED_COLORS: Record<string, string> = {
  red: '#ef4444',
  green: '#22c55e',
  blue: '#3b82f6',
  yellow: '#eab308',
  cyan: '#06b6d4',
  magenta: '#ec4899',
  orange: '#f97316',
  purple: '#a855f7',
  violet: '#8b5cf6',
  pink: '#f472b6',
  white: '#ffffff',
  black: '#000000',
  gray: '#94a3b8',
  grey: '#94a3b8',
  lightgray: '#cbd5e1',
  lightgrey: '#cbd5e1',
  darkgray: '#475569',
  darkgrey: '#475569',
  brown: '#a16207',
  lime: '#84cc16',
  gold: '#facc15',
  teal: '#14b8a6',
  navy: '#1d4ed8',
  olive: '#65a30d',
  maroon: '#be123c',
  coral: '#fb7185',
  sky: '#38bdf8',
  tan: '#d6d3d1',
};

function normalizeColor(raw: string | undefined, fallbackLayer: string): string {
  if (!raw) return getDefaultLayerColor(fallbackLayer);
  const trimmed = raw.trim().replace(/^["']|["']$/g, '');
  if (/^#[0-9a-fA-F]{6}$/.test(trimmed)) {
    return trimmed.toLowerCase();
  }
  if (/^#[0-9a-fA-F]{3}$/.test(trimmed)) {
    const r = trimmed[1];
    const g = trimmed[2];
    const b = trimmed[3];
    return `#${r}${r}${g}${g}${b}${b}`.toLowerCase();
  }
  if (/^0x[0-9a-fA-F]{6}$/i.test(trimmed)) {
    return `#${trimmed.slice(2).toLowerCase()}`;
  }
  const lower = trimmed.toLowerCase();
  if (NAMED_COLORS[lower]) {
    return NAMED_COLORS[lower];
  }
  return getDefaultLayerColor(fallbackLayer);
}

function unescapeXml(str: string): string {
  return str
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&');
}

function extractXmlTag(block: string, tag: string): string | undefined {
  const re = new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)</${tag}>`, 'i');
  const m = block.match(re);
  return m ? unescapeXml(m[1].trim()) : undefined;
}

/**
 * Extract all leaf `<properties>...</properties>` blocks from KLayout `.lyp` XML
 * without using browser DOMParser (safe in Node & Web Workers).
 */
function extractLeafPropertiesBlocks(xmlText: string): string[] {
  const cleaned = xmlText.replace(/<!--[\s\S]*?-->/g, '');
  const results: string[] = [];
  const openTag = '<properties';
  const closeTag = '</properties>';

  const stack: Array<{ start: number; hasChildren: boolean }> = [];
  let pos = 0;

  while (pos < cleaned.length) {
    const nextOpen = cleaned.indexOf(openTag, pos);
    const nextClose = cleaned.indexOf(closeTag, pos);

    if (nextOpen === -1 && nextClose === -1) break;

    if (nextOpen !== -1 && (nextClose === -1 || nextOpen < nextClose)) {
      // Check if tag boundary matches (<properties> or <properties ...>)
      const afterChar = cleaned[nextOpen + openTag.length];
      if (afterChar === '>' || afterChar === ' ' || afterChar === '\t' || afterChar === '\n' || afterChar === '\r') {
        const gt = cleaned.indexOf('>', nextOpen);
        if (gt === -1) break;
        if (stack.length > 0) {
          stack[stack.length - 1].hasChildren = true;
        }
        // Check self-closing
        if (cleaned[gt - 1] !== '/') {
          stack.push({ start: gt + 1, hasChildren: false });
        }
        pos = gt + 1;
      } else {
        pos = nextOpen + openTag.length;
      }
    } else if (nextClose !== -1) {
      const top = stack.pop();
      if (top) {
        const inner = cleaned.slice(top.start, nextClose);
        if (!top.hasChildren) {
          results.push(inner);
        } else {
          // Group container: check if it has its own direct <source> outside <group-members>
          const gmIdx = inner.indexOf('<group-members>');
          const prefix = gmIdx !== -1 ? inner.slice(0, gmIdx) : inner;
          if (/<source>/i.test(prefix)) {
            results.push(prefix);
          }
        }
      }
      pos = nextClose + closeTag.length;
    }
  }

  return results;
}

function parseLypLayerName(rawName: string | undefined, gdsLayer?: number, gdsDatatype?: number): {
  baseLayer: string;
  purpose: LayerPurpose;
} {
  let clean = (rawName ?? '').trim();
  // Strip trailing " - 68/20" or " (68/20)" or " [68/20]"
  clean = clean.replace(/\s*(?:-\s*\d+\/\d+|\(\s*\d+\s*\/\s*\d+\s*\)|\[\s*\d+\s*\/\s*\d+\s*\])\s*$/, '').trim();

  let purpose: LayerPurpose = 'ROUTE';
  const dotIdx = clean.lastIndexOf('.');
  if (dotIdx > 0) {
    const suffix = clean.slice(dotIdx + 1).toLowerCase();
    const prefix = clean.slice(0, dotIdx);
    if (suffix === 'pin' || suffix === 'pins') {
      purpose = 'PIN';
      clean = prefix;
    } else if (suffix === 'obs' || suffix === 'obstruction' || suffix === 'blockage') {
      purpose = 'OBS';
      clean = prefix;
    } else if (suffix === 'via' || suffix === 'cut') {
      purpose = 'VIA';
      clean = prefix;
    } else if (suffix === 'special' || suffix === 'power') {
      purpose = 'SPECIAL';
      clean = prefix;
    } else if (suffix === 'drawing' || suffix === 'net' || suffix === 'route' || suffix === 'label') {
      purpose = 'ROUTE';
      clean = prefix;
    }
  }

  if (!clean && gdsLayer !== undefined) {
    clean = `L${gdsLayer}_${gdsDatatype ?? 0}`;
  }
  return { baseLayer: clean || 'UNKNOWN', purpose };
}

/**
 * Parse a KLayout `.lyp` XML layer properties file into `TechData`.
 * Runs purely with string scanning (no DOMParser dependency).
 */
export function parseKLayoutLyp(xmlText: string): TechData {
  const layers: Record<string, TechLayerRule> = {};
  const layerStyles: Record<string, LayerStyle> = {};

  const blocks = extractLeafPropertiesBlocks(xmlText);

  for (const block of blocks) {
    const rawName = extractXmlTag(block, 'name');
    const source = extractXmlTag(block, 'source');

    let gdsLayer: number | undefined;
    let gdsDatatype: number | undefined;
    if (source) {
      const m = source.match(/(\d+)\s*\/\s*(\d+)/);
      if (m) {
        gdsLayer = Number.parseInt(m[1], 10);
        gdsDatatype = Number.parseInt(m[2], 10);
      }
    }
    if (gdsLayer === undefined && rawName) {
      const m = rawName.match(/(\d+)\s*\/\s*(\d+)/);
      if (m) {
        gdsLayer = Number.parseInt(m[1], 10);
        gdsDatatype = Number.parseInt(m[2], 10);
      }
    }

    const { baseLayer, purpose } = parseLypLayerName(rawName, gdsLayer, gdsDatatype);
    if (!baseLayer || baseLayer === 'UNKNOWN') continue;

    const fillColor = extractXmlTag(block, 'fill-color');
    const frameColor = extractXmlTag(block, 'frame-color');
    const color = normalizeColor(fillColor || frameColor, baseLayer);

    const visibleStr = extractXmlTag(block, 'visible');
    const visible = visibleStr ? visibleStr.toLowerCase() !== 'false' : true;

    const transparentStr = extractXmlTag(block, 'transparent');
    const isTransparent = transparentStr?.toLowerCase() === 'true';

    const dither = (extractXmlTag(block, 'dither-pattern') ?? '').toUpperCase();
    let fillMode: LayerFillMode = 'solid';
    if (dither === 'I1' || dither === 'HOLLOW') {
      fillMode = 'outline';
    } else if (/^I[2-9]/.test(dither) || dither.includes('HATCH') || dither.includes('STRIPE')) {
      fillMode = 'hatched';
    }

    const key = `${baseLayer}.${purpose}`;
    const style: LayerStyle = {
      key,
      baseLayer,
      purpose,
      color,
      opacity: isTransparent ? 0.5 : 0.82,
      visible,
      fillMode,
      zOrder: getLayerZOrder(key),
      ...(gdsLayer !== undefined ? { gdsLayer } : {}),
      ...(gdsDatatype !== undefined ? { gdsDatatype } : {}),
    };

    layerStyles[key] = style;
    // Also register under baseLayer (preferring ROUTE/drawing style as primary)
    if (!layerStyles[baseLayer] || purpose === 'ROUTE') {
      layerStyles[baseLayer] = { ...style, key: baseLayer };
    }

    if (!layers[baseLayer]) {
      const isVia = purpose === 'VIA' || /^(?:via|v\d+|cont|licon|mcon)/i.test(baseLayer);
      layers[baseLayer] = {
        name: baseLayer,
        type: isVia ? 'CUT' : 'ROUTING',
        spacingRules: [],
      };
    }
  }

  return {
    name: 'KLayout Layer Properties',
    dbuPerMicron: 1000,
    layers,
    layerStyles,
    sites: [],
  };
}

function stripTfComments(text: string): string {
  // Strip /* ... */ and // ... and ; ... comments outside quotes
  let out = '';
  let inQuotes = false;
  let inBlockComment = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    const next = text[i + 1];
    if (inBlockComment) {
      if (ch === '*' && next === '/') {
        inBlockComment = false;
        i++;
      }
      continue;
    }
    if (ch === '"' && (i === 0 || text[i - 1] !== '\\')) {
      inQuotes = !inQuotes;
      out += ch;
      continue;
    }
    if (!inQuotes) {
      if (ch === '/' && next === '*') {
        inBlockComment = true;
        i++;
        continue;
      }
      if ((ch === '/' && next === '/') || ch === ';') {
        while (i < text.length && text[i] !== '\n') i++;
        out += '\n';
        continue;
      }
    }
    out += ch;
  }
  return out;
}

function extractBraceBlock(text: string, openBraceIdx: number): { body: string; endIdx: number } {
  let depth = 0;
  let inQuotes = false;
  for (let i = openBraceIdx; i < text.length; i++) {
    const ch = text[i];
    if (ch === '"' && (i === 0 || text[i - 1] !== '\\')) {
      inQuotes = !inQuotes;
      continue;
    }
    if (inQuotes) continue;
    if (ch === '{') depth++;
    else if (ch === '}') {
      depth--;
      if (depth === 0) {
        return { body: text.slice(openBraceIdx + 1, i), endIdx: i + 1 };
      }
    }
  }
  return { body: text.slice(openBraceIdx + 1), endIdx: text.length };
}

function inferLayerTypeFromName(name: string, maskName?: string): TechLayerType {
  const combined = `${name} ${maskName ?? ''}`.toUpperCase();
  if (
    /\b(?:VIA\d*|V\d+|CONT|CONTACT|LICON|MCON|CUT\d*)\b/.test(combined) ||
    /^V\d+$/.test(name.toUpperCase())
  ) {
    return 'CUT';
  }
  if (/\b(?:METAL\d*|MET\d*|M\d+|POLY\d*|LI\d+)\b/.test(combined)) {
    return 'ROUTING';
  }
  return 'UNKNOWN';
}

function parseTfKeyValues(body: string): Record<string, string> {
  const kv: Record<string, string> = {};
  const lines = body.split(/\r?\n/);
  for (const raw of lines) {
    const m = raw.trim().match(/^([A-Za-z0-9_]+)\s*=\s*(.+)$/);
    if (m) {
      kv[m[1].toLowerCase()] = m[2].trim().replace(/^["']|["']$/g, '');
    }
  }
  return kv;
}

/**
 * Parse Synopsys Milkyway / Cadence Virtuoso `.tf` technology file into `TechData`.
 */
export function parseTechFileTf(text: string): TechData {
  const cleaned = stripTfComments(text);
  const layers: Record<string, TechLayerRule> = {};
  const layerStyles: Record<string, LayerStyle> = {};
  const sites: LefSite[] = [];
  let techName = 'Technology File';
  let dbuPerMicron = 1000;
  let manufacturingGrid: number | undefined;

  // 1. Milkyway-style `Technology { ... }`
  const techMatch = cleaned.match(/\bTechnology\s*\{/);
  if (techMatch && techMatch.index !== undefined) {
    const braceIdx = cleaned.indexOf('{', techMatch.index);
    const { body } = extractBraceBlock(cleaned, braceIdx);
    const kv = parseTfKeyValues(body);
    if (kv.name) techName = kv.name;
    const grid = Number(kv.gridresolution ?? kv.manufacturinggrid);
    if (Number.isFinite(grid) && grid > 0) manufacturingGrid = grid;
    const unitLen = Number(kv.lengthprecision ?? kv.unitlengthprecision ?? kv.dbupermicron);
    if (Number.isFinite(unitLen) && unitLen > 0) dbuPerMicron = unitLen;
  }

  // 2. Milkyway-style `Layer "NAME" { ... }`
  const layerHeaderRe = /\bLayer\s+"([^"]+)"\s*\{/g;
  let match: RegExpExecArray | null;
  while ((match = layerHeaderRe.exec(cleaned)) !== null) {
    const layerName = match[1].trim();
    const braceIdx = cleaned.indexOf('{', match.index);
    const { body, endIdx } = extractBraceBlock(cleaned, braceIdx);
    layerHeaderRe.lastIndex = endIdx;

    const kv = parseTfKeyValues(body);
    const type = inferLayerTypeFromName(layerName, kv.maskname);
    const dirRaw = (kv.routingdirection ?? kv.direction ?? '').toUpperCase();
    const direction: LayerDirection | undefined =
      dirRaw === 'HORIZONTAL' || dirRaw === 'VERTICAL' ? dirRaw : undefined;

    const pitch = Number(kv.pitch);
    const pitchX = Number(kv.xpitch ?? kv.pitchx);
    const pitchY = Number(kv.ypitch ?? kv.pitchy);
    const width = Number(kv.defaultwidth ?? kv.width);
    const minWidth = Number(kv.minwidth);
    const maxWidth = Number(kv.maxwidth);
    const minSpacing = Number(kv.minspacing ?? kv.spacing);
    const minArea = Number(kv.minarea ?? kv.area);
    const offset = Number(kv.offset);
    const gdsLayer = Number(kv.layernumber);
    const gdsDatatype = Number(kv.datatype ?? kv.gdsdatatype);

    const rule: TechLayerRule = {
      name: layerName,
      type,
      ...(direction ? { direction } : {}),
      ...(Number.isFinite(pitchX) ? { pitchX } : Number.isFinite(pitch) ? { pitchX: pitch } : {}),
      ...(Number.isFinite(pitchY) ? { pitchY } : Number.isFinite(pitch) ? { pitchY: pitch } : {}),
      ...(Number.isFinite(offset) ? { offsetX: offset, offsetY: offset } : {}),
      ...(Number.isFinite(width) ? { width } : {}),
      ...(Number.isFinite(minWidth) ? { minWidth } : {}),
      ...(Number.isFinite(maxWidth) ? { maxWidth } : {}),
      ...(Number.isFinite(minArea) ? { area: minArea } : {}),
      ...(Number.isFinite(minSpacing) ? { spacing: minSpacing } : {}),
      ...(type === 'CUT' && Number.isFinite(minSpacing) ? { cutSpacing: minSpacing } : {}),
      spacingRules: Number.isFinite(minSpacing) ? [{ spacing: minSpacing }] : [],
    };
    layers[layerName] = rule;

    const purpose: LayerPurpose = type === 'CUT' ? 'VIA' : 'ROUTE';
    const color = normalizeColor(kv.color, layerName);
    const patternRaw = (kv.pattern ?? kv.linestyle ?? '').toLowerCase();
    const fillMode: LayerFillMode =
      patternRaw.includes('hollow') || patternRaw.includes('outline')
        ? 'outline'
        : patternRaw.includes('hatch') || patternRaw.includes('stripe')
          ? 'hatched'
          : 'solid';
    const visible = kv.visible ? kv.visible.toLowerCase() !== 'false' && kv.visible !== '0' : true;

    const style: LayerStyle = {
      key: layerName,
      baseLayer: layerName,
      purpose,
      color,
      opacity: 0.82,
      visible,
      fillMode,
      zOrder: getLayerZOrder(`${layerName}.${purpose}`),
      ...(Number.isFinite(gdsLayer) ? { gdsLayer } : {}),
      ...(Number.isFinite(gdsDatatype) ? { gdsDatatype } : {}),
    };
    layerStyles[layerName] = style;
  }

  // 3. Milkyway-style `Tile "core" { ... }` -> site
  const tileRe = /\bTile\s+"([^"]+)"\s*\{/g;
  while ((match = tileRe.exec(cleaned)) !== null) {
    const siteName = match[1].trim();
    const braceIdx = cleaned.indexOf('{', match.index);
    const { body, endIdx } = extractBraceBlock(cleaned, braceIdx);
    tileRe.lastIndex = endIdx;
    const kv = parseTfKeyValues(body);
    const width = Number(kv.width);
    const height = Number(kv.height);
    if (Number.isFinite(width) && Number.isFinite(height)) {
      sites.push({
        name: siteName,
        siteClass: 'CORE',
        symmetry: [],
        sizeX: width,
        sizeY: height,
      });
    }
  }

  // 4. Cadence Virtuoso Lisp-style `techLayers(...)`, `techDisplays(...)`, `minWidths(...)`, `spacings(...)`
  const virtDisplayRe = /\(\s*([A-Za-z0-9_]+)\s+(drawing|pin|net|obs|via)\s+[A-Za-z0-9_]+\s+([A-Za-z0-9_#]+)\s+([tTfF]|nil)\s+([tTfF]|nil)/g;
  while ((match = virtDisplayRe.exec(cleaned)) !== null) {
    const layerName = match[1];
    const purpRaw = match[2].toLowerCase();
    const packetColor = match[3];
    const visible = match[4].toLowerCase() === 't';
    const purpose: LayerPurpose =
      purpRaw === 'pin' ? 'PIN' : purpRaw === 'obs' ? 'OBS' : purpRaw === 'via' ? 'VIA' : 'ROUTE';

    if (!layers[layerName]) {
      layers[layerName] = {
        name: layerName,
        type: inferLayerTypeFromName(layerName),
        spacingRules: [],
      };
    }
    const key = `${layerName}.${purpose}`;
    const style: LayerStyle = {
      key,
      baseLayer: layerName,
      purpose,
      color: normalizeColor(packetColor, layerName),
      opacity: 0.82,
      visible,
      fillMode: 'solid',
      zOrder: getLayerZOrder(key),
    };
    layerStyles[key] = style;
    if (!layerStyles[layerName] || purpose === 'ROUTE') {
      layerStyles[layerName] = { ...style, key: layerName };
    }
  }

  // Virtuoso `minWidth( "M1" 0.14 )` or `( minWidth "M1" 0.14 )`
  const virtMinWRe = /\(\s*minWidth\s+"?([A-Za-z0-9_]+)"?\s+([0-9.eE+-]+)\s*\)/g;
  while ((match = virtMinWRe.exec(cleaned)) !== null) {
    const layerName = match[1];
    const val = Number(match[2]);
    if (Number.isFinite(val)) {
      if (!layers[layerName]) {
        layers[layerName] = { name: layerName, type: inferLayerTypeFromName(layerName), spacingRules: [] };
      }
      layers[layerName].minWidth = val;
      if (layers[layerName].width === undefined) layers[layerName].width = val;
    }
  }

  // Virtuoso `( minSpacing "M1" 0.14 )`
  const virtMinSpRe = /\(\s*minSpacing\s+"?([A-Za-z0-9_]+)"?\s+([0-9.eE+-]+)\s*\)/g;
  while ((match = virtMinSpRe.exec(cleaned)) !== null) {
    const layerName = match[1];
    const val = Number(match[2]);
    if (Number.isFinite(val)) {
      if (!layers[layerName]) {
        layers[layerName] = { name: layerName, type: inferLayerTypeFromName(layerName), spacingRules: [] };
      }
      layers[layerName].spacing = val;
      layers[layerName].spacingRules.push({ spacing: val });
    }
  }

  return {
    name: techName,
    ...(manufacturingGrid !== undefined ? { manufacturingGrid } : {}),
    dbuPerMicron,
    layers,
    layerStyles,
    sites,
  };
}

/**
 * Parse a GDS `.layermap` file (`<layer> [<purpose>] <gdsLayer> <gdsDatatype>`) into `TechData`.
 */
export function parseLayerMap(text: string): TechData {
  const layers: Record<string, TechLayerRule> = {};
  const layerStyles: Record<string, LayerStyle> = {};

  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.replace(/#.*$/, '').replace(/\/\/.*$/, '').trim();
    if (!line) continue;

    const parts = line.split(/\s+/);
    if (parts.length < 2) continue;

    let layerName = parts[0];
    let purposeStr = 'drawing';
    let gdsLayer: number | undefined;
    let gdsDatatype: number | undefined;

    if (parts.length >= 4 && /^\d+$/.test(parts[2]) && /^\d+$/.test(parts[3])) {
      purposeStr = parts[1].toLowerCase();
      gdsLayer = Number.parseInt(parts[2], 10);
      gdsDatatype = Number.parseInt(parts[3], 10);
    } else if (parts.length === 3 && /^\d+$/.test(parts[1]) && /^\d+$/.test(parts[2])) {
      gdsLayer = Number.parseInt(parts[1], 10);
      gdsDatatype = Number.parseInt(parts[2], 10);
    } else if (parts.length === 2 && /^\d+:\d+$/.test(parts[1])) {
      const [gl, dt] = parts[1].split(':');
      gdsLayer = Number.parseInt(gl, 10);
      gdsDatatype = Number.parseInt(dt, 10);
    } else {
      continue;
    }

    const purpose: LayerPurpose =
      purposeStr === 'pin'
        ? 'PIN'
        : purposeStr === 'obs' || purposeStr === 'blockage' || purposeStr === 'obstruction'
          ? 'OBS'
          : purposeStr === 'via' || purposeStr === 'cut'
            ? 'VIA'
            : 'ROUTE';

    if (!layers[layerName]) {
      layers[layerName] = {
        name: layerName,
        type: inferLayerTypeFromName(layerName),
        spacingRules: [],
      };
    }

    const key = `${layerName}.${purpose}`;
    const style = createDefaultLayerStyle(key);
    style.gdsLayer = gdsLayer;
    style.gdsDatatype = gdsDatatype;
    layerStyles[key] = style;

    if (!layerStyles[layerName] || purpose === 'ROUTE' || purposeStr === 'drawing') {
      layerStyles[layerName] = {
        ...style,
        key: layerName,
      };
    }
  }

  return {
    name: 'Layer Map',
    dbuPerMicron: 1000,
    layers,
    layerStyles,
    sites: [],
  };
}

/**
 * Parse a JSON technology definition into `TechData`.
 */
export function parseTechJson(text: string): TechData {
  const parsed = JSON.parse(text) as Partial<TechData>;
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('Invalid tech JSON: expected an object');
  }

  const layers: Record<string, TechLayerRule> = {};
  if (parsed.layers && typeof parsed.layers === 'object') {
    for (const [key, val] of Object.entries(parsed.layers)) {
      if (val && typeof val === 'object') {
        layers[key] = {
          ...val,
          name: val.name ?? key,
          type: val.type ?? 'UNKNOWN',
          spacingRules: Array.isArray(val.spacingRules) ? val.spacingRules : [],
        };
      }
    }
  }

  const layerStyles: Record<string, LayerStyle> = {};
  if (parsed.layerStyles && typeof parsed.layerStyles === 'object') {
    for (const [key, val] of Object.entries(parsed.layerStyles)) {
      if (val && typeof val === 'object') {
        const base = createDefaultLayerStyle(key);
        layerStyles[key] = {
          ...base,
          ...val,
          key: val.key ?? key,
          baseLayer: val.baseLayer ?? base.baseLayer,
          purpose: val.purpose ?? base.purpose,
        };
      }
    }
  }

  return {
    name: typeof parsed.name === 'string' && parsed.name ? parsed.name : 'Custom Tech',
    ...(typeof parsed.sourceFile === 'string' ? { sourceFile: parsed.sourceFile } : {}),
    ...(typeof parsed.manufacturingGrid === 'number'
      ? { manufacturingGrid: parsed.manufacturingGrid }
      : {}),
    dbuPerMicron:
      typeof parsed.dbuPerMicron === 'number' && parsed.dbuPerMicron > 0
        ? parsed.dbuPerMicron
        : 1000,
    layers,
    layerStyles,
    sites: Array.isArray(parsed.sites) ? parsed.sites : [],
  };
}

/**
 * Merge an incoming `TechData` into an existing `TechData` (or clone incoming if `base` is null).
 */
export function mergeTechData(base: TechData | null, incoming: TechData): TechData {
  if (!base) {
    return {
      ...incoming,
      layers: { ...incoming.layers },
      layerStyles: { ...incoming.layerStyles },
      sites: [...incoming.sites],
    };
  }

  const mergedLayers: Record<string, TechLayerRule> = { ...base.layers };
  for (const [name, rule] of Object.entries(incoming.layers)) {
    const prev = mergedLayers[name];
    if (!prev) {
      mergedLayers[name] = { ...rule, spacingRules: [...rule.spacingRules] };
    } else {
      mergedLayers[name] = {
        ...prev,
        ...rule,
        type: rule.type !== 'UNKNOWN' ? rule.type : prev.type,
        spacingRules:
          rule.spacingRules.length > 0 ? [...rule.spacingRules] : [...prev.spacingRules],
      };
    }
  }

  const mergedStyles: Record<string, LayerStyle> = { ...base.layerStyles };
  for (const [key, style] of Object.entries(incoming.layerStyles)) {
    const prev = mergedStyles[key];
    if (!prev) {
      mergedStyles[key] = { ...style };
    } else {
      mergedStyles[key] = {
        ...prev,
        ...style,
        gdsLayer: style.gdsLayer ?? prev.gdsLayer,
        gdsDatatype: style.gdsDatatype ?? prev.gdsDatatype,
      };
    }
  }

  const siteMap = new Map<string, LefSite>();
  for (const s of base.sites) siteMap.set(s.name, s);
  for (const s of incoming.sites) siteMap.set(s.name, s);

  return {
    name: incoming.name || base.name,
    sourceFile: incoming.sourceFile ?? base.sourceFile,
    manufacturingGrid: incoming.manufacturingGrid ?? base.manufacturingGrid,
    dbuPerMicron: incoming.dbuPerMicron || base.dbuPerMicron,
    layers: mergedLayers,
    layerStyles: mergedStyles,
    sites: Array.from(siteMap.values()),
  };
}

/**
 * Extract `TechData` rules, sites, and default layer styles from parsed `LefData`.
 */
export function extractTechFromLef(lef: LefData, name?: string): TechData {
  const layers: Record<string, TechLayerRule> = {};
  const layerStyles: Record<string, LayerStyle> = {};

  for (const layer of lef.layers) {
    layers[layer.name] = { ...layer, spacingRules: [...layer.spacingRules] };
    const purpose: LayerPurpose = layer.type === 'CUT' ? 'VIA' : 'ROUTE';
    const key = `${layer.name}.${purpose}`;
    const style = createDefaultLayerStyle(key);
    layerStyles[key] = style;
    layerStyles[layer.name] = { ...style, key: layer.name };
  }

  return {
    name: name ?? 'LEF Technology',
    ...(lef.manufacturingGrid !== undefined ? { manufacturingGrid: lef.manufacturingGrid } : {}),
    dbuPerMicron: lef.units.databaseMicrons || 1000,
    layers,
    layerStyles,
    sites: [...lef.sites],
  };
}

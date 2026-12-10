// SPDX-License-Identifier: MIT

import type { LayerPurpose, LayerStyle, TechData, TechPresetName } from './types';

export interface RgbaColor {
  r: number;
  g: number;
  b: number;
  a: number;
}

const METAL_PALETTE: Record<string, string> = {
  OUTLINE: '#e2e8f0',
  LABEL: '#ffffff',
  DIEAREA: '#ef4444',
  ROWS: '#334155',
  TRACKS: '#1e293b',
  GCELL: '#475569',
  BLOCKAGE: '#f97316',
  REGION: '#a855f7',
  POLY: '#86efac',
  POLY1: '#86efac',
  LI1: '#2dd4bf',
  NDIFF: '#60a5fa',
  PDIFF: '#f87171',
  DIFF: '#38bdf8',
  CONT: '#94a3b8',
  CONTACT: '#94a3b8',
  LICON: '#94a3b8',
  M1: '#3b82f6',
  METAL1: '#3b82f6',
  MET1: '#3b82f6',
  VIA1: '#a5b4fc',
  V1: '#a5b4fc',
  MCON: '#a5b4fc',
  M2: '#f87171',
  METAL2: '#f87171',
  MET2: '#f87171',
  VIA2: '#f0abfc',
  V2: '#f0abfc',
  VIA: '#a5b4fc',
  M3: '#facc15',
  METAL3: '#facc15',
  MET3: '#facc15',
  VIA3: '#fef08a',
  V3: '#fef08a',
  M4: '#4ade80',
  METAL4: '#4ade80',
  MET4: '#4ade80',
  VIA4: '#67e8f9',
  V4: '#67e8f9',
  M5: '#e879f9',
  METAL5: '#e879f9',
  MET5: '#e879f9',
  VIA5: '#fdba74',
  V5: '#fdba74',
  M6: '#22d3ee',
  METAL6: '#22d3ee',
  MET6: '#22d3ee',
  VIA6: '#cbd5e1',
  V6: '#cbd5e1',
  M7: '#fb923c',
  METAL7: '#fb923c',
  MET7: '#fb923c',
  VIA7: '#d8b4fe',
  V7: '#d8b4fe',
  M8: '#a855f7',
  METAL8: '#a855f7',
  MET8: '#a855f7',
  VIA8: '#99f6e4',
  V8: '#99f6e4',
  M9: '#fb7185',
  METAL9: '#fb7185',
  M10: '#2dd4bf',
  METAL10: '#2dd4bf',
};

const SKY130_OVERRIDES: Record<string, string> = {
  LI1: '#a855f7',
  MCON: '#94a3b8',
  MET1: '#3b82f6',
  VIA: '#facc15',
  MET2: '#ec4899',
  VIA2: '#22d3ee',
  MET3: '#f97316',
  VIA3: '#cbd5e1',
  MET4: '#22c55e',
  VIA4: '#f472b6',
  MET5: '#eab308',
};

const ASAP7_OVERRIDES: Record<string, string> = {
  M1: '#38bdf8',
  V1: '#cbd5e1',
  M2: '#fb7185',
  V2: '#fde047',
  M3: '#4ade80',
  V3: '#f0abfc',
  M4: '#fbbf24',
  V4: '#67e8f9',
  M5: '#c084fc',
  M6: '#f97316',
  M7: '#2dd4bf',
  M8: '#f43f5e',
  M9: '#a3e635',
};

const FREEPDK45_OVERRIDES: Record<string, string> = {
  POLY: '#ef4444',
  CONT: '#94a3b8',
  METAL1: '#3b82f6',
  VIA1: '#fbbf24',
  METAL2: '#ec4899',
  VIA2: '#22d3ee',
  METAL3: '#22c55e',
  VIA3: '#c084fc',
  METAL4: '#f97316',
  METAL5: '#a855f7',
  METAL6: '#06b6d4',
};

const FALLBACK_COLORS = [
  '#38bdf8',
  '#f472b6',
  '#34d399',
  '#fbbf24',
  '#a78bfa',
  '#fb7185',
  '#22d3ee',
  '#a3e635',
];

export function splitLayerKey(layerKey: string): { baseLayer: string; purpose: LayerPurpose } {
  const dot = layerKey.lastIndexOf('.');
  if (dot <= 0) {
    return { baseLayer: layerKey, purpose: 'PIN' };
  }
  const baseLayer = layerKey.slice(0, dot);
  const rawPurpose = layerKey.slice(dot + 1).toUpperCase();
  if (
    rawPurpose === 'PIN' ||
    rawPurpose === 'OBS' ||
    rawPurpose === 'ROUTE' ||
    rawPurpose === 'VIA' ||
    rawPurpose === 'SPECIAL'
  ) {
    return { baseLayer, purpose: rawPurpose };
  }
  return { baseLayer: layerKey, purpose: 'PIN' };
}

export function getDefaultLayerColor(
  layerKey: string,
  preset: TechPresetName = 'auto',
): string {
  const { baseLayer } = splitLayerKey(layerKey);
  const upper = baseLayer.toUpperCase();

  if (preset === 'sky130' && SKY130_OVERRIDES[upper]) return SKY130_OVERRIDES[upper];
  if (preset === 'asap7' && ASAP7_OVERRIDES[upper]) return ASAP7_OVERRIDES[upper];
  if (preset === 'freepdk45' && FREEPDK45_OVERRIDES[upper]) return FREEPDK45_OVERRIDES[upper];
  if (METAL_PALETTE[upper]) return METAL_PALETTE[upper];

  // Match generic metal/via numbers e.g. T8M2 -> M2, metal11 -> 11
  const metalMatch = upper.match(/(?:METAL|MET|M)(\d+)/);
  if (metalMatch) {
    const idx = Number.parseInt(metalMatch[1], 10);
    return METAL_PALETTE[`M${idx}`] ?? FALLBACK_COLORS[idx % FALLBACK_COLORS.length];
  }
  const viaMatch = upper.match(/(?:VIA|V)(\d+)/);
  if (viaMatch) {
    const idx = Number.parseInt(viaMatch[1], 10);
    return METAL_PALETTE[`VIA${idx}`] ?? '#cbd5e1';
  }

  let hash = 0;
  for (let i = 0; i < upper.length; i++) {
    hash = (hash * 31 + upper.charCodeAt(i)) | 0;
  }
  return FALLBACK_COLORS[Math.abs(hash) % FALLBACK_COLORS.length];
}

export function getLayerZOrder(layerKey: string): number {
  if (layerKey === 'OUTLINE') return 50;
  if (layerKey === 'LABEL') return 9999;

  const { baseLayer, purpose } = splitLayerKey(layerKey);
  const upper = baseLayer.toUpperCase();

  let baseOrder = 100;
  if (upper === 'POLY' || upper === 'POLY1') baseOrder = 100;
  else if (upper === 'DIFF' || upper === 'NDIFF' || upper === 'PDIFF') baseOrder = 150;
  else if (upper === 'CONT' || upper === 'CONTACT' || upper === 'LICON') baseOrder = 200;
  else if (upper === 'LI1') baseOrder = 250;
  else if (upper === 'MCON') baseOrder = 280;
  else if (upper === 'VIA') baseOrder = 450;
  else {
    const metalMatch = upper.match(/(?:METAL|MET|M)(\d+)/);
    const viaMatch = upper.match(/(?:VIA|V)(\d+)/);
    if (viaMatch) {
      const n = Number.parseInt(viaMatch[1], 10);
      baseOrder = 300 + n * 200 + 100;
    } else if (metalMatch) {
      const n = Number.parseInt(metalMatch[1], 10);
      baseOrder = 200 + n * 200;
    }
  }

  const purposeOffset =
    purpose === 'OBS' ? 1 : purpose === 'PIN' ? 2 : purpose === 'ROUTE' ? 3 : purpose === 'VIA' ? 4 : 5;
  return baseOrder + purposeOffset;
}

export function createDefaultLayerStyle(
  layerKey: string,
  preset: TechPresetName = 'auto',
  tech?: TechData | null,
): LayerStyle {
  const { baseLayer, purpose } = splitLayerKey(layerKey);
  const techMatch =
    tech?.layerStyles[layerKey] ??
    tech?.layerStyles[baseLayer] ??
    tech?.layerStyles[baseLayer.toUpperCase()];

  const isObs = purpose === 'OBS';
  return {
    key: layerKey,
    baseLayer,
    purpose,
    color: techMatch?.color ?? getDefaultLayerColor(layerKey, preset),
    opacity: techMatch?.opacity ?? (isObs ? 0.55 : purpose === 'ROUTE' ? 0.85 : 0.78),
    visible: isObs ? false : true,
    fillMode: techMatch?.fillMode ?? (isObs ? 'outline' : 'solid'),
    zOrder: getLayerZOrder(layerKey),
    gdsLayer: techMatch?.gdsLayer,
    gdsDatatype: techMatch?.gdsDatatype,
  };
}

export function hexToRgbaCss(hex: string, alpha: number): string {
  const clean = hex.replace('#', '');
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean.padEnd(6, '0');
  const num = Number.parseInt(full.slice(0, 6), 16);
  const safeNum = Number.isFinite(num) ? num : 0;
  const r = (safeNum >> 16) & 255;
  const g = (safeNum >> 8) & 255;
  const b = safeNum & 255;
  const safeAlpha = Number.isFinite(alpha) ? Math.max(0, Math.min(1, alpha)) : 1;
  return `rgba(${r}, ${g}, ${b}, ${safeAlpha.toFixed(3)})`;
}

/**
 * Fast deterministic 64-bit FNV-1a content hash for LEF/DEF file deduplication.
 * Works identically in browser, Web Worker, and Node.js without WebCrypto async overhead.
 */
export function hashContent(content: string): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < content.length; i++) {
    const ch = content.charCodeAt(i);
    h1 ^= ch;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= ch + (i & 0xff);
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  return `${(h1 >>> 0).toString(16).padStart(8, '0')}${(h2 >>> 0).toString(16).padStart(8, '0')}`;
}

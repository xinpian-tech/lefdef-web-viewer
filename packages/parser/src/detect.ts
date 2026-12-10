// SPDX-License-Identifier: MIT

export type DetectedFileFormat =
  | 'lef'
  | 'def'
  | 'lyp'
  | 'tf'
  | 'layermap'
  | 'tech-json'
  | 'drc-rpt'
  | 'drc-lyrdb'
  | 'drc-json'
  | 'unknown';

/**
 * Detect CAD/tech/DRC file format from filename extension and content sniffing.
 */
export function detectFileFormat(filename: string, content: string): DetectedFileFormat {
  const lower = filename.trim().toLowerCase();
  const sample = content.slice(0, 8192);
  const trimmed = sample.trimStart();

  if (lower.endsWith('.lef') || lower.endsWith('.tlef')) return 'lef';
  if (lower.endsWith('.def')) return 'def';
  if (lower.endsWith('.lyp')) return 'lyp';
  if (lower.endsWith('.tf')) return 'tf';
  if (lower.endsWith('.layermap') || lower.endsWith('.map')) return 'layermap';
  if (lower.endsWith('.lyrdb')) return 'drc-lyrdb';
  if (lower.endsWith('.rpt')) return 'drc-rpt';
  if (lower.endsWith('.drc.json')) return 'drc-json';

  // XML sniffing
  if (trimmed.startsWith('<')) {
    if (sample.includes('<report-database')) return 'drc-lyrdb';
    if (sample.includes('<layer-properties')) return 'lyp';
  }

  // JSON sniffing
  if (lower.endsWith('.json') || trimmed.startsWith('{') || trimmed.startsWith('[')) {
    try {
      const parsed = JSON.parse(content) as unknown;
      if (Array.isArray(parsed)) return 'drc-json';
      if (parsed && typeof parsed === 'object') {
        const obj = parsed as Record<string, unknown>;
        if (Array.isArray(obj.violations)) return 'drc-json';
        if (obj.layers || obj.layerStyles || obj.dbuPerMicron) return 'tech-json';
      }
    } catch {
      // fall through to text sniffing
    }
  }

  // DRC .rpt sniffing
  if (/violation\s+type\s*:/i.test(sample) && /bbox\s*=/i.test(sample)) {
    return 'drc-rpt';
  }

  // LEF sniffing
  if (
    /\bEND\s+LIBRARY\b/i.test(sample) ||
    (/\bMACRO\s+\S+/i.test(sample) && /\bSIZE\s+[0-9.]+\s+BY\s+[0-9.]+/i.test(sample)) ||
    (/\bLAYER\s+\S+/i.test(sample) && /\bTYPE\s+(?:ROUTING|CUT|MASTERSLICE|OVERLAP|IMPLANT)\b/i.test(sample))
  ) {
    return 'lef';
  }

  // DEF sniffing
  if (
    /\bDESIGN\s+\S+\s*;/i.test(sample) ||
    /\bEND\s+DESIGN\b/i.test(sample) ||
    /\bDIEAREA\s*\(/i.test(sample) ||
    /\bCOMPONENTS\s+\d+\s*;/i.test(sample) ||
    /\bSPECIALNETS\s+\d+\s*;/i.test(sample)
  ) {
    return 'def';
  }

  // Milkyway / Virtuoso .tf sniffing
  if (
    /\bLayer\s+"[^"]+"\s*\{/.test(sample) ||
    /\bTechnology\s*\{/.test(sample) ||
    /\b(?:techLayers|layerDefinitions|physicalRules)\s*\(/.test(sample)
  ) {
    return 'tf';
  }

  // Layermap sniffing: `<layer> <purpose> <int> <int>`
  const mapLines = sample
    .split(/\r?\n/)
    .map((l) => l.replace(/#.*$/, '').trim())
    .filter(Boolean)
    .slice(0, 10);
  if (
    mapLines.length > 0 &&
    mapLines.every((l) => /^\S+\s+(?:\S+\s+\d+\s+\d+|\d+\s+\d+|\d+:\d+)$/.test(l))
  ) {
    return 'layermap';
  }

  return 'unknown';
}

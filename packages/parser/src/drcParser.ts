// SPDX-License-Identifier: MIT

import type { BBox, DrcRuleType, DrcSeverity, DrcViolation } from '@lefdef/core';

function mapViolationRule(raw: string): DrcRuleType {
  const up = raw.toUpperCase();
  if (up.includes('SHORT')) return 'SHORT';
  if (up.includes('WIDTH')) return 'MIN_WIDTH';
  if (up.includes('AREA')) return 'MIN_AREA';
  if (up.includes('SPACING') || up.includes('EOL') || up.includes('ENDOFLINE') || up.includes('SPACE')) {
    return 'MIN_SPACING';
  }
  if (up.includes('GRID')) return 'OFF_GRID';
  if (up.includes('OVERLAP')) return 'COMPONENT_OVERLAP';
  if (up.includes('DIE')) return 'OUT_OF_DIE';
  if (up.includes('MACRO')) return 'MISSING_MACRO';
  if (up.includes('UNPLACED')) return 'UNPLACED_COMPONENT';
  return 'EXTERNAL';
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

function extractAllXmlTags(block: string, tag: string): string[] {
  const re = new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)</${tag}>`, 'gi');
  const out: string[] = [];
  let m: RegExpExecArray | null;
  while ((m = re.exec(block)) !== null) {
    out.push(unescapeXml(m[1].trim()));
  }
  return out;
}

function expandBBox(acc: BBox | null, minX: number, minY: number, maxX: number, maxY: number): BBox {
  const lx = Math.min(minX, maxX);
  const ly = Math.min(minY, maxY);
  const hx = Math.max(minX, maxX);
  const hy = Math.max(minY, maxY);
  if (!acc) return { minX: lx, minY: ly, maxX: hx, maxY: hy };
  return {
    minX: Math.min(acc.minX, lx),
    minY: Math.min(acc.minY, ly),
    maxX: Math.max(acc.maxX, hx),
    maxY: Math.max(acc.maxY, hy),
  };
}

function parseOpenRoadRpt(content: string): DrcViolation[] {
  const violations: DrcViolation[] = [];
  const lines = content.split(/\r?\n/);

  let currentType: string | null = null;
  let currentSrcs: string[] = [];
  let idx = 0;

  const flushFallback = (): void => {
    // Only emit when bbox is found
    currentType = null;
    currentSrcs = [];
  };

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;

    const typeMatch = line.match(/^violation\s+type\s*:\s*(.+)$/i);
    if (typeMatch) {
      flushFallback();
      currentType = typeMatch[1].trim();
      continue;
    }

    const srcsMatch = line.match(/^srcs?\s*:\s*(.*)$/i);
    if (srcsMatch && currentType !== null) {
      const tokens = srcsMatch[1].trim().split(/\s+/).filter(Boolean);
      currentSrcs.push(...tokens);
      continue;
    }

    const bboxMatch = line.match(
      /^bbox\s*=\s*\(\s*([0-9.eE+-]+)\s*,\s*([0-9.eE+-]+)\s*\)\s*-\s*\(\s*([0-9.eE+-]+)\s*,\s*([0-9.eE+-]+)\s*\)(?:\s+on\s+Layer\s+(\S+))?/i,
    );
    if (bboxMatch) {
      const x1 = Number(bboxMatch[1]);
      const y1 = Number(bboxMatch[2]);
      const x2 = Number(bboxMatch[3]);
      const y2 = Number(bboxMatch[4]);
      const layer = bboxMatch[5];
      const label = currentType ?? 'DRC Violation';

      if (Number.isFinite(x1) && Number.isFinite(y1) && Number.isFinite(x2) && Number.isFinite(y2)) {
        idx += 1;
        violations.push({
          id: `drc-rpt-${idx}`,
          rule: mapViolationRule(label),
          severity: 'error',
          ...(layer ? { layer } : {}),
          message: layer ? `${label} on ${layer}` : label,
          bbox: {
            minX: Math.min(x1, x2),
            minY: Math.min(y1, y2),
            maxX: Math.max(x1, x2),
            maxY: Math.max(y1, y2),
          },
          objects: [...currentSrcs],
        });
      }
      flushFallback();
    }
  }

  return violations;
}

function parseKLayoutValueGeometry(val: string): { bbox: BBox | null; text?: string } {
  const trimmed = val.trim();
  if (trimmed.toLowerCase().startsWith('text:')) {
    const t = trimmed.slice(5).trim().replace(/^['"]|['"]$/g, '');
    return { bbox: null, text: t };
  }

  // Matches coordinate pairs like `x,y` across box/edge/edge-pair/polygon
  const pairRe = /([0-9.eE+-]+)\s*,\s*([0-9.eE+-]+)/g;
  let bbox: BBox | null = null;
  let m: RegExpExecArray | null;
  while ((m = pairRe.exec(trimmed)) !== null) {
    const x = Number(m[1]);
    const y = Number(m[2]);
    if (Number.isFinite(x) && Number.isFinite(y)) {
      bbox = expandBBox(bbox, x, y, x, y);
    }
  }
  return { bbox };
}

function inferLayerFromCategory(category: string): string | undefined {
  const m = category.match(/^([A-Za-z][A-Za-z0-9_]*?)(?:\.|_|-)/);
  if (m) {
    const cand = m[1];
    if (
      /^(?:M\d+|MET\d+|METAL\d+|LI\d+|POLY|CONT|MCON|LICON|VIA\d*|V\d+|DIFF|NWELL|PWELL)$/i.test(
        cand,
      )
    ) {
      return cand;
    }
  }
  return undefined;
}

function parseKLayoutLyrdb(content: string): DrcViolation[] {
  const cleaned = content.replace(/<!--[\s\S]*?-->/g, '');
  const categoryDesc = new Map<string, string>();

  for (const catBlock of extractAllXmlTags(cleaned, 'category')) {
    const name = extractXmlTag(catBlock, 'name');
    const desc = extractXmlTag(catBlock, 'description');
    if (name) {
      categoryDesc.set(name, desc || name);
    }
  }

  const violations: DrcViolation[] = [];
  const itemBlocks = extractAllXmlTags(cleaned, 'item');
  let idx = 0;

  for (const item of itemBlocks) {
    const category = extractXmlTag(item, 'category') ?? 'EXTERNAL';
    const cell = extractXmlTag(item, 'cell');
    const desc = categoryDesc.get(category) ?? category;

    let bbox: BBox | null = null;
    const objects: string[] = [];
    if (cell) objects.push(cell);

    // 1. <value>...</value> entries
    for (const v of extractAllXmlTags(item, 'value')) {
      const parsed = parseKLayoutValueGeometry(v);
      if (parsed.bbox) {
        bbox = expandBBox(bbox, parsed.bbox.minX, parsed.bbox.minY, parsed.bbox.maxX, parsed.bbox.maxY);
      }
      if (parsed.text) {
        objects.push(parsed.text);
      }
    }

    // 2. <box><left>...</left><bottom>...</bottom><right>...</right><top>...</top></box>
    for (const boxBlock of extractAllXmlTags(item, 'box')) {
      const l = Number(extractXmlTag(boxBlock, 'left'));
      const b = Number(extractXmlTag(boxBlock, 'bottom'));
      const r = Number(extractXmlTag(boxBlock, 'right'));
      const t = Number(extractXmlTag(boxBlock, 'top'));
      if (Number.isFinite(l) && Number.isFinite(b) && Number.isFinite(r) && Number.isFinite(t)) {
        bbox = expandBBox(bbox, l, b, r, t);
      }
    }

    // 3. <polygon><points>x1,y1 x2,y2 ...</points></polygon>
    for (const polyBlock of extractAllXmlTags(item, 'polygon')) {
      const pts = extractXmlTag(polyBlock, 'points') ?? polyBlock;
      const parsed = parseKLayoutValueGeometry(pts);
      if (parsed.bbox) {
        bbox = expandBBox(bbox, parsed.bbox.minX, parsed.bbox.minY, parsed.bbox.maxX, parsed.bbox.maxY);
      }
    }

    if (!bbox) {
      bbox = { minX: 0, minY: 0, maxX: 0, maxY: 0 };
    }

    idx += 1;
    const layer = inferLayerFromCategory(category);
    violations.push({
      id: `lyrdb-${idx}`,
      rule: mapViolationRule(`${category} ${desc}`),
      severity: 'error',
      ...(layer ? { layer } : {}),
      message: desc !== category ? `${category}: ${desc}` : category,
      bbox,
      objects,
    });
  }

  return violations;
}

function toFiniteNumber(value: unknown, fallback = 0): number {
  const n = Number(value ?? fallback);
  return Number.isFinite(n) ? n : fallback;
}

function parseDrcJson(content: string): DrcViolation[] {
  let parsed: unknown;
  try {
    parsed = JSON.parse(content) as unknown;
  } catch {
    return [];
  }
  const list = Array.isArray(parsed)
    ? parsed
    : parsed && typeof parsed === 'object' && Array.isArray((parsed as { violations?: unknown }).violations)
      ? ((parsed as { violations: unknown[] }).violations)
      : [];

  const violations: DrcViolation[] = [];
  for (let i = 0; i < list.length; i++) {
    const item = list[i] as Record<string, unknown>;
    if (!item || typeof item !== 'object') continue;
    const rawBbox = item.bbox as Partial<BBox> | undefined;
    const x1 = toFiniteNumber(rawBbox?.minX, 0);
    const y1 = toFiniteNumber(rawBbox?.minY, 0);
    const x2 = toFiniteNumber(rawBbox?.maxX, 0);
    const y2 = toFiniteNumber(rawBbox?.maxY, 0);
    const bbox: BBox = {
      minX: Math.min(x1, x2),
      minY: Math.min(y1, y2),
      maxX: Math.max(x1, x2),
      maxY: Math.max(y1, y2),
    };
    const rawRule = typeof item.rule === 'string' ? item.rule : typeof item.type === 'string' ? item.type : 'EXTERNAL';
    const severity: DrcSeverity = item.severity === 'warning' ? 'warning' : 'error';
    const layer = typeof item.layer === 'string' ? item.layer : undefined;
    const message = typeof item.message === 'string' ? item.message : rawRule;
    const objects = Array.isArray(item.objects) ? item.objects.map(String) : [];

    violations.push({
      id: typeof item.id === 'string' ? item.id : `drc-json-${i + 1}`,
      rule: mapViolationRule(rawRule),
      severity,
      ...(layer ? { layer } : {}),
      message,
      bbox,
      ...(typeof item.measured === 'number' && Number.isFinite(item.measured)
        ? { measured: item.measured }
        : {}),
      ...(typeof item.required === 'number' && Number.isFinite(item.required)
        ? { required: item.required }
        : {}),
      objects,
    });
  }
  return violations;
}

/**
 * Parse an external DRC report (OpenROAD/TritonRoute `.rpt`, KLayout `.lyrdb` XML,
 * or `.drc.json`) into normalized `DrcViolation[]`.
 */
export function parseDrcReport(content: string, filename?: string): DrcViolation[] {
  const lowerName = (filename ?? '').toLowerCase();
  const trimmed = content.trim();

  if (lowerName.endsWith('.lyrdb') || trimmed.includes('<report-database')) {
    return parseKLayoutLyrdb(content);
  }
  if (lowerName.endsWith('.json') || trimmed.startsWith('[') || trimmed.startsWith('{')) {
    return parseDrcJson(content);
  }
  return parseOpenRoadRpt(content);
}

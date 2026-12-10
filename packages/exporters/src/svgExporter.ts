// SPDX-License-Identifier: MIT

import {
  createDefaultLayerStyle,
  normalizeOrientation,
  transformMacroBBox,
  transformMacroPoint,
  transformMacroRect,
  transformPinLocalPoint,
  transformPinLocalRect,
  unionBBox,
  type BBox,
  type DefData,
  type DefOrientation,
  type DefRoute,
  type DefVia,
  type DrcViolation,
  type LayerStyle,
  type LefData,
  type LefMacro,
  type LefViaDef,
  type Measurement,
  type TechData,
  type ViewMode,
} from '@lefdef/core';

export interface SvgExportOptions {
  lefFiles: LefData[];
  def?: DefData | null;
  tech?: TechData | null;
  layerStyles: Record<string, LayerStyle>;
  mode: ViewMode;
  selectedCells?: string[];
  selectedComponents?: string[];
  selectedPins?: string[];
  selectedNets?: string[];
  selectedLefPins?: string[];
  selectedLefObs?: string[];
  showCellDetails?: boolean;
  showComponentText?: boolean;
  showPinText?: boolean;
  showDieArea?: boolean;
  showRows?: boolean;
  showTracks?: boolean;
  showBlockages?: boolean;
  measurements?: Measurement[];
  drcViolations?: DrcViolation[];
  backgroundColor?: string;
  includeScaleBar?: boolean;
  padding?: number;
  width?: number;
  height?: number;
}

interface DrawItem {
  zOrder: number;
  seq: number;
  svg: string;
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function fmt(n: number): string {
  if (Math.abs(n) < 1e-10) return '0';
  return Number(n.toFixed(5)).toString();
}

function pointsToPathSubpath(pts: ReadonlyArray<readonly [number, number]>): string {
  if (pts.length === 0) return '';
  let d = `M ${fmt(pts[0][0])} ${fmt(-pts[0][1])}`;
  for (let i = 1; i < pts.length; i++) {
    d += ` L ${fmt(pts[i][0])} ${fmt(-pts[i][1])}`;
  }
  return `${d} Z`;
}

function pickNiceScaleLength(maxSpanMicrons: number): number {
  const target = Math.max(0.05, maxSpanMicrons * 0.18);
  const exp = Math.floor(Math.log10(target));
  const base = 10 ** exp;
  const norm = target / base;
  if (norm >= 5) return 5 * base;
  if (norm >= 2) return 2 * base;
  return base;
}

function formatMicronLength(um: number): string {
  if (um >= 1000) return `${fmt(um / 1000)} mm`;
  if (um >= 1) return `${fmt(um)} um`;
  return `${fmt(um * 1000)} nm`;
}

/**
 * Pure-string SVG exporter supporting LEF cell view and DEF full-chip view
 * with Y-flipped world coordinates, layer Z-ordering, hatched patterns,
 * even-odd polygon holes, dashed OBS, routes, vias, smart pin labels,
 * measurements, DRC overlays, and an optional scale bar.
 */
export function exportToSvg(options: SvgExportOptions): string {
  const {
    lefFiles,
    def,
    tech,
    layerStyles,
    mode,
    selectedCells,
    selectedComponents,
    selectedPins,
    selectedNets,
    selectedLefPins,
    selectedLefObs,
    showCellDetails = true,
    showComponentText = true,
    showPinText = true,
    showDieArea = true,
    showRows = false,
    showTracks = false,
    showBlockages = true,
    measurements = [],
    drcViolations = [],
    backgroundColor = '#0f172a',
    includeScaleBar = true,
    padding,
  } = options;

  const styleCache = new Map<string, LayerStyle>();
  const getStyle = (layerKey: string): LayerStyle => {
    const cached = styleCache.get(layerKey);
    if (cached) return cached;
    const explicit = layerStyles[layerKey];
    const resolved = explicit ?? createDefaultLayerStyle(layerKey, 'auto', tech);
    styleCache.set(layerKey, resolved);
    return resolved;
  };

  const hatchPatterns = new Map<string, string>();
  const getHatchPatternId = (color: string, opacity: number): string => {
    const key = `${color}|${opacity.toFixed(3)}`;
    const existing = hatchPatterns.get(key);
    if (existing) return existing;
    const id = `hatch-${hatchPatterns.size + 1}`;
    hatchPatterns.set(key, id);
    return id;
  };

  const items: DrawItem[] = [];
  let drawSeq = 0;
  let worldBounds: BBox | null = null;

  const pushItem = (zOrder: number, svg: string, bbox?: BBox | null): void => {
    drawSeq += 1;
    items.push({ zOrder, seq: drawSeq, svg });
    if (bbox) {
      worldBounds = unionBBox(worldBounds, bbox);
    }
  };

  const expandBounds = (bbox: BBox): void => {
    worldBounds = unionBBox(worldBounds, bbox);
  };

  const macroMap = new Map<string, LefMacro>();
  const lefViaMap = new Map<string, LefViaDef>();
  for (const lef of lefFiles) {
    for (const macro of lef.macros) {
      if (!macroMap.has(macro.name)) macroMap.set(macro.name, macro);
    }
    for (const via of lef.vias) {
      if (!lefViaMap.has(via.name)) lefViaMap.set(via.name, via);
    }
  }

  // First pass: estimate nominal stroke width after computing or estimating bounds
  const cellFilter = selectedCells && selectedCells.length > 0 ? new Set(selectedCells) : null;
  const compFilter =
    selectedComponents && selectedComponents.length > 0 ? new Set(selectedComponents) : null;
  const pinFilter = selectedPins && selectedPins.length > 0 ? new Set(selectedPins) : null;
  const netFilter = selectedNets && selectedNets.length > 0 ? new Set(selectedNets) : null;
  const lefPinFilter =
    selectedLefPins && selectedLefPins.length > 0 ? new Set(selectedLefPins) : null;
  const lefObsFilter =
    selectedLefObs && selectedLefObs.length > 0 ? new Set(selectedLefObs) : null;

  // Pre-compute approximate scene span for hairline strokes and dashes
  let approxSpan = 10;
  if (mode === 'def' && def && def.dieAreaPoints.length > 0) {
    const dbu = def.unitsPerMicron > 0 ? def.unitsPerMicron : tech?.dbuPerMicron || 1000;
    let b: BBox | null = null;
    for (const [x, y] of def.dieAreaPoints) {
      b = unionBBox(b, { minX: x / dbu, minY: y / dbu, maxX: x / dbu, maxY: y / dbu });
    }
    if (b) {
      approxSpan = Math.max(1, b.maxX - b.minX, b.maxY - b.minY);
    }
  } else {
    let maxS = 1;
    for (const lef of lefFiles) {
      for (const m of lef.macros) {
        if (!cellFilter || cellFilter.has(m.name)) {
          maxS = Math.max(maxS, m.sizeX, m.sizeY);
        }
      }
    }
    approxSpan = maxS;
  }
  const hairlineStroke = Math.max(0.005, approxSpan * 0.002);
  const obsDash = Math.max(0.02, approxSpan * 0.012);

  const buildShapeAttrs = (style: LayerStyle, isObs: boolean): string => {
    const opacity = fmt(style.opacity);
    const dashAttr = isObs ? ` stroke-dasharray="${fmt(obsDash)} ${fmt(obsDash * 0.6)}"` : '';
    if (style.fillMode === 'outline') {
      return `fill="none" stroke="${escapeXml(style.color)}" stroke-opacity="${opacity}" stroke-width="${fmt(hairlineStroke)}"${dashAttr}`;
    }
    if (style.fillMode === 'hatched') {
      const patId = getHatchPatternId(style.color, style.opacity);
      return `fill="url(#${patId})" stroke="${escapeXml(style.color)}" stroke-opacity="${opacity}" stroke-width="${fmt(hairlineStroke)}"${dashAttr}`;
    }
    return `fill="${escapeXml(style.color)}" fill-opacity="${opacity}" stroke="${escapeXml(style.color)}" stroke-opacity="${fmt(Math.min(1, style.opacity + 0.15))}" stroke-width="${fmt(hairlineStroke * 0.5)}"${dashAttr}`;
  };

  const renderMacroInstance = (
    macro: LefMacro,
    placement: [number, number],
    orient: DefOrientation,
    labelText?: string,
    allowPinFilter = false,
  ): void => {
    const macroSize: [number, number] = [macro.sizeX, macro.sizeY];
    const bbox = transformMacroBBox(macroSize, placement, orient);
    expandBounds(bbox);

    const outlineStyle = getStyle('OUTLINE');
    if (outlineStyle.visible) {
      pushItem(
        outlineStyle.zOrder,
        `<rect x="${fmt(bbox.minX)}" y="${fmt(-bbox.maxY)}" width="${fmt(bbox.maxX - bbox.minX)}" height="${fmt(bbox.maxY - bbox.minY)}" fill="none" stroke="${escapeXml(outlineStyle.color)}" stroke-opacity="${fmt(outlineStyle.opacity)}" stroke-width="${fmt(hairlineStroke)}" />`,
        bbox,
      );
    }

    if (showCellDetails) {
      for (const pin of macro.pins) {
        if (allowPinFilter && lefPinFilter && !lefPinFilter.has(pin.name)) continue;

        for (const port of pin.ports) {
          for (const rect of port.rects) {
            const style = getStyle(`${rect.layer}.PIN`);
            if (!style.visible) continue;
            const rb = transformMacroRect(
              macro.origin[0] + rect.xl,
              macro.origin[1] + rect.yl,
              macro.origin[0] + rect.xh,
              macro.origin[1] + rect.yh,
              placement,
              orient,
              macroSize,
            );
            pushItem(
              style.zOrder,
              `<rect x="${fmt(rb.minX)}" y="${fmt(-rb.maxY)}" width="${fmt(rb.maxX - rb.minX)}" height="${fmt(rb.maxY - rb.minY)}" ${buildShapeAttrs(style, false)} />`,
              rb,
            );
          }

          // Group polygons by layer so holes combine with outer polygons via fill-rule="evenodd"
          const polysByLayer = new Map<string, Array<Array<[number, number]>>>();
          for (const poly of port.polygons) {
            if (poly.points.length < 3) continue;
            const pts = poly.points.map(([x, y]) =>
              transformMacroPoint(
                [macro.origin[0] + x, macro.origin[1] + y],
                placement,
                orient,
                macroSize,
              ),
            );
            const arr = polysByLayer.get(poly.layer) ?? [];
            arr.push(pts);
            polysByLayer.set(poly.layer, arr);
          }
          for (const [layer, polyList] of polysByLayer.entries()) {
            const style = getStyle(`${layer}.PIN`);
            if (!style.visible) continue;
            const d = polyList.map(pointsToPathSubpath).join(' ');
            pushItem(
              style.zOrder,
              `<path d="${d}" fill-rule="evenodd" ${buildShapeAttrs(style, false)} />`,
            );
          }

          for (const path of port.paths) {
            const style = getStyle(`${path.layer}.PIN`);
            if (!style.visible || path.points.length < 2) continue;
            const pts = path.points.map(([x, y]) =>
              transformMacroPoint(
                [macro.origin[0] + x, macro.origin[1] + y],
                placement,
                orient,
                macroSize,
              ),
            );
            const d =
              `M ${fmt(pts[0][0])} ${fmt(-pts[0][1])}` +
              pts
                .slice(1)
                .map(([px, py]) => ` L ${fmt(px)} ${fmt(-py)}`)
                .join('');
            pushItem(
              style.zOrder,
              `<path d="${d}" fill="none" stroke="${escapeXml(style.color)}" stroke-opacity="${fmt(style.opacity)}" stroke-width="${fmt(Math.max(hairlineStroke, path.width))}" stroke-linecap="round" stroke-linejoin="round" />`,
            );
          }
        }
      }

      for (let oi = 0; oi < macro.obs.length; oi++) {
        const obs = macro.obs[oi];
        for (const rect of obs.rects) {
          if (allowPinFilter && lefObsFilter && !lefObsFilter.has(rect.layer) && !lefObsFilter.has(`${rect.layer}.OBS`)) {
            continue;
          }
          const style = getStyle(`${rect.layer}.OBS`);
          if (!style.visible) continue;
          const rb = transformMacroRect(
            macro.origin[0] + rect.xl,
            macro.origin[1] + rect.yl,
            macro.origin[0] + rect.xh,
            macro.origin[1] + rect.yh,
            placement,
            orient,
            macroSize,
          );
          pushItem(
            style.zOrder,
            `<rect x="${fmt(rb.minX)}" y="${fmt(-rb.maxY)}" width="${fmt(rb.maxX - rb.minX)}" height="${fmt(rb.maxY - rb.minY)}" ${buildShapeAttrs(style, true)} />`,
            rb,
          );
        }

        const obsPolysByLayer = new Map<string, Array<Array<[number, number]>>>();
        for (const poly of obs.polygons) {
          if (poly.points.length < 3) continue;
          if (allowPinFilter && lefObsFilter && !lefObsFilter.has(poly.layer) && !lefObsFilter.has(`${poly.layer}.OBS`)) {
            continue;
          }
          const pts = poly.points.map(([x, y]) =>
            transformMacroPoint(
              [macro.origin[0] + x, macro.origin[1] + y],
              placement,
              orient,
              macroSize,
            ),
          );
          const arr = obsPolysByLayer.get(poly.layer) ?? [];
          arr.push(pts);
          obsPolysByLayer.set(poly.layer, arr);
        }
        for (const [layer, polyList] of obsPolysByLayer.entries()) {
          const style = getStyle(`${layer}.OBS`);
          if (!style.visible) continue;
          const d = polyList.map(pointsToPathSubpath).join(' ');
          pushItem(
            style.zOrder,
            `<path d="${d}" fill-rule="evenodd" ${buildShapeAttrs(style, true)} />`,
          );
        }
      }
    }

    if (labelText && showComponentText) {
      const labelStyle = getStyle('LABEL');
      const cx = (bbox.minX + bbox.maxX) * 0.5;
      const cy = (bbox.minY + bbox.maxY) * 0.5;
      const fontSize = Math.max(0.05, Math.min((bbox.maxX - bbox.minX) * 0.22, (bbox.maxY - bbox.minY) * 0.35));
      pushItem(
        labelStyle.zOrder,
        `<text x="${fmt(cx)}" y="${fmt(-cy)}" fill="${escapeXml(labelStyle.color)}" font-family="ui-monospace, monospace" font-size="${fmt(fontSize)}" text-anchor="middle" dominant-baseline="central">${escapeXml(labelText)}</text>`,
      );
    }
  };

  if (mode === 'def' && def) {
    const dbu = def.unitsPerMicron > 0 ? def.unitsPerMicron : tech?.dbuPerMicron || 1000;

    // Compute die area bounds in microns for smart edge pin labels
    let dieBBox: BBox | null = null;
    const diePts = def.dieAreaPoints.map(([x, y]) => [x / dbu, y / dbu] as [number, number]);
    if (diePts.length === 2) {
      dieBBox = {
        minX: Math.min(diePts[0][0], diePts[1][0]),
        minY: Math.min(diePts[0][1], diePts[1][1]),
        maxX: Math.max(diePts[0][0], diePts[1][0]),
        maxY: Math.max(diePts[0][1], diePts[1][1]),
      };
    } else if (diePts.length >= 3) {
      for (const [x, y] of diePts) {
        dieBBox = unionBBox(dieBBox, { minX: x, minY: y, maxX: x, maxY: y });
      }
    }

    // 1. DIEAREA
    if (showDieArea && dieBBox && diePts.length >= 2) {
      const dieStyle = getStyle('DIEAREA');
      expandBounds(dieBBox);
      if (diePts.length === 2) {
        pushItem(
          dieStyle.zOrder,
          `<rect x="${fmt(dieBBox.minX)}" y="${fmt(-dieBBox.maxY)}" width="${fmt(dieBBox.maxX - dieBBox.minX)}" height="${fmt(dieBBox.maxY - dieBBox.minY)}" fill="none" stroke="${escapeXml(dieStyle.color)}" stroke-width="${fmt(hairlineStroke * 2)}" />`,
          dieBBox,
        );
      } else {
        pushItem(
          dieStyle.zOrder,
          `<path d="${pointsToPathSubpath(diePts)}" fill="${escapeXml(dieStyle.color)}" fill-opacity="0.06" stroke="${escapeXml(dieStyle.color)}" stroke-width="${fmt(hairlineStroke * 2)}" />`,
          dieBBox,
        );
      }
    }

    // 2. ROWS
    if (showRows && def.rows.length > 0) {
      const rowStyle = getStyle('ROWS');
      for (const row of def.rows) {
        const rx = row.x / dbu;
        const ry = row.y / dbu;
        const rw = (row.numX * row.stepX) / dbu || 1;
        const rh = (row.numY * row.stepY) / dbu || 1;
        const rb: BBox = { minX: rx, minY: ry, maxX: rx + rw, maxY: ry + rh };
        pushItem(
          rowStyle.zOrder,
          `<rect x="${fmt(rb.minX)}" y="${fmt(-rb.maxY)}" width="${fmt(rw)}" height="${fmt(rh)}" fill="none" stroke="${escapeXml(rowStyle.color)}" stroke-opacity="0.6" stroke-width="${fmt(hairlineStroke * 0.6)}" />`,
          rb,
        );
      }
    }

    // 3. TRACKS
    if (showTracks && def.tracks.length > 0 && dieBBox) {
      const trackStyle = getStyle('TRACKS');
      const totalTracks = def.tracks.reduce((acc, t) => acc + t.num, 0);
      if (totalTracks <= 2500) {
        for (const tr of def.tracks) {
          const offset = tr.offset / dbu;
          const step = tr.step / dbu;
          for (let i = 0; i < tr.num; i++) {
            const coord = offset + i * step;
            if (tr.direction === 'X') {
              pushItem(
                trackStyle.zOrder,
                `<line x1="${fmt(coord)}" y1="${fmt(-dieBBox.minY)}" x2="${fmt(coord)}" y2="${fmt(-dieBBox.maxY)}" stroke="${escapeXml(trackStyle.color)}" stroke-opacity="0.45" stroke-width="${fmt(hairlineStroke * 0.4)}" />`,
              );
            } else {
              pushItem(
                trackStyle.zOrder,
                `<line x1="${fmt(dieBBox.minX)}" y1="${fmt(-coord)}" x2="${fmt(dieBBox.maxX)}" y2="${fmt(-coord)}" stroke="${escapeXml(trackStyle.color)}" stroke-opacity="0.45" stroke-width="${fmt(hairlineStroke * 0.4)}" />`,
              );
            }
          }
        }
      }
    }

    // 4. BLOCKAGES
    if (showBlockages && def.blockages.length > 0) {
      const blkStyle = getStyle('BLOCKAGE');
      for (const blk of def.blockages) {
        for (const [xl, yl, xh, yh] of blk.rects) {
          const bb: BBox = {
            minX: Math.min(xl, xh) / dbu,
            minY: Math.min(yl, yh) / dbu,
            maxX: Math.max(xl, xh) / dbu,
            maxY: Math.max(yl, yh) / dbu,
          };
          const patId = getHatchPatternId(blkStyle.color, 0.4);
          pushItem(
            blkStyle.zOrder,
            `<rect x="${fmt(bb.minX)}" y="${fmt(-bb.maxY)}" width="${fmt(bb.maxX - bb.minX)}" height="${fmt(bb.maxY - bb.minY)}" fill="url(#${patId})" stroke="${escapeXml(blkStyle.color)}" stroke-width="${fmt(hairlineStroke)}" stroke-dasharray="${fmt(obsDash)} ${fmt(obsDash * 0.5)}" />`,
            bb,
          );
        }
        for (const poly of blk.polygons) {
          if (poly.length < 3) continue;
          const pts = poly.map(([x, y]) => [x / dbu, y / dbu] as [number, number]);
          const patId = getHatchPatternId(blkStyle.color, 0.4);
          pushItem(
            blkStyle.zOrder,
            `<path d="${pointsToPathSubpath(pts)}" fill="url(#${patId})" stroke="${escapeXml(blkStyle.color)}" stroke-width="${fmt(hairlineStroke)}" />`,
          );
        }
      }
    }

    // 5. COMPONENTS
    for (const comp of def.components) {
      if (compFilter && !compFilter.has(comp.name)) continue;
      if (!comp.placement || comp.placement.placementType === 'UNPLACED') continue;
      const px = comp.placement.x / dbu;
      const py = comp.placement.y / dbu;
      const orient = normalizeOrientation(comp.placement.orientation);
      const macro = macroMap.get(comp.macroName);
      if (macro) {
        renderMacroInstance(macro, [px, py], orient, comp.name, false);
      } else {
        const fb: BBox = { minX: px, minY: py, maxX: px + 1, maxY: py + 1 };
        const outlineStyle = getStyle('OUTLINE');
        if (outlineStyle.visible) {
          pushItem(
            outlineStyle.zOrder,
            `<rect x="${fmt(fb.minX)}" y="${fmt(-fb.maxY)}" width="1" height="1" fill="none" stroke="#ef4444" stroke-dasharray="${fmt(obsDash)} ${fmt(obsDash * 0.5)}" stroke-width="${fmt(hairlineStroke)}" />`,
            fb,
          );
        }
      }
    }

    // 6. PINS
    for (const pin of def.pins) {
      if (pinFilter && !pinFilter.has(pin.name)) continue;
      if (pin.status === 'UNPLACED') continue;
      const px = pin.x / dbu;
      const py = pin.y / dbu;
      const orient = normalizeOrientation(pin.orient);
      expandBounds({ minX: px, minY: py, maxX: px, maxY: py });

      const renderPinRect = (
        layer: string,
        xl: number,
        yl: number,
        xh: number,
        yh: number,
        pos: [number, number],
        pOrient: DefOrientation,
      ): void => {
        const style = getStyle(`${layer}.PIN`);
        if (!style.visible) return;
        const rb = transformPinLocalRect(xl / dbu, yl / dbu, xh / dbu, yh / dbu, pos, pOrient);
        pushItem(
          style.zOrder,
          `<rect x="${fmt(rb.minX)}" y="${fmt(-rb.maxY)}" width="${fmt(rb.maxX - rb.minX)}" height="${fmt(rb.maxY - rb.minY)}" ${buildShapeAttrs(style, false)} />`,
          rb,
        );
      };

      const renderPinPoly = (
        layer: string | undefined,
        ptsRaw: ReadonlyArray<readonly [number, number]>,
        pos: [number, number],
        pOrient: DefOrientation,
      ): void => {
        if (!layer || ptsRaw.length < 3) return;
        const style = getStyle(`${layer}.PIN`);
        if (!style.visible) return;
        const pts = ptsRaw.map(([x, y]) => transformPinLocalPoint([x / dbu, y / dbu], pos, pOrient));
        pushItem(
          style.zOrder,
          `<path d="${pointsToPathSubpath(pts)}" fill-rule="evenodd" ${buildShapeAttrs(style, false)} />`,
        );
      };

      for (const r of pin.rects) renderPinRect(r.layer, r.xl, r.yl, r.xh, r.yh, [px, py], orient);
      for (const p of pin.polygons) renderPinPoly(p.layer, p.points, [px, py], orient);
      for (const port of pin.ports) {
        const pos: [number, number] = port.placement
          ? [port.placement.x / dbu, port.placement.y / dbu]
          : [px, py];
        const pOrient = port.placement
          ? normalizeOrientation(port.placement.orientation)
          : orient;
        for (const r of port.rects) renderPinRect(r.layer, r.xl, r.yl, r.xh, r.yh, pos, pOrient);
        for (const p of port.polygons) renderPinPoly(p.layer, p.points, pos, pOrient);
      }

      if (showPinText) {
        const labelStyle = getStyle('LABEL');
        const fontSize = Math.max(0.08, approxSpan * 0.015);
        let anchor = 'middle';
        let dx = 0;
        let dy = -fontSize * 0.8;
        if (dieBBox) {
          const tol = Math.max(0.5, (dieBBox.maxX - dieBBox.minX) * 0.03);
          if (Math.abs(px - dieBBox.minX) <= tol) {
            anchor = 'start';
            dx = fontSize * 0.4;
            dy = 0;
          } else if (Math.abs(px - dieBBox.maxX) <= tol) {
            anchor = 'end';
            dx = -fontSize * 0.4;
            dy = 0;
          } else if (Math.abs(py - dieBBox.minY) <= tol) {
            dy = fontSize * 1.1;
          }
        }
        pushItem(
          labelStyle.zOrder,
          `<text x="${fmt(px + dx)}" y="${fmt(-py + dy)}" fill="${escapeXml(labelStyle.color)}" font-family="ui-monospace, monospace" font-size="${fmt(fontSize)}" text-anchor="${anchor}" dominant-baseline="central">${escapeXml(pin.name)}</text>`,
        );
      }
    }

    // 7. VIAS + NETS + SPECIALNETS
    const defViaMap = new Map<string, DefVia>();
    for (const v of def.vias) defViaMap.set(v.name, v);

    const renderVia = (
      viaName: string,
      vx: number,
      vy: number,
      orient: DefOrientation,
      purposeSuffix: 'VIA' | 'SPECIAL',
      numX = 1,
      numY = 1,
      stepX = 0,
      stepY = 0,
    ): void => {
      const defVia = defViaMap.get(viaName);
      const lefVia = defVia ? undefined : lefViaMap.get(viaName);
      const cols = Math.max(1, numX);
      const rows = Math.max(1, numY);
      const sx = stepX / dbu;
      const sy = stepY / dbu;

      if (!defVia && !lefVia) {
        const style = getStyle(`VIA.${purposeSuffix}`);
        if (!style.visible) return;
        const r = Math.max(0.05, approxSpan * 0.004);
        const bb: BBox = { minX: vx - r, minY: vy - r, maxX: vx + r, maxY: vy + r };
        pushItem(
          style.zOrder,
          `<rect x="${fmt(bb.minX)}" y="${fmt(-bb.maxY)}" width="${fmt(2 * r)}" height="${fmt(2 * r)}" ${buildShapeAttrs(style, false)} />`,
          bb,
        );
        return;
      }

      for (let ix = 0; ix < cols; ix++) {
        for (let iy = 0; iy < rows; iy++) {
          const cx = vx + ix * sx;
          const cy = vy + iy * sy;
          if (defVia) {
            for (const vl of defVia.layers) {
              const style = getStyle(`${vl.layerName}.${purposeSuffix}`);
              if (!style.visible) continue;
              for (const rect of vl.rects) {
                const rb = transformPinLocalRect(
                  rect.xl / dbu,
                  rect.yl / dbu,
                  rect.xh / dbu,
                  rect.yh / dbu,
                  [cx, cy],
                  orient,
                );
                pushItem(
                  style.zOrder,
                  `<rect x="${fmt(rb.minX)}" y="${fmt(-rb.maxY)}" width="${fmt(rb.maxX - rb.minX)}" height="${fmt(rb.maxY - rb.minY)}" ${buildShapeAttrs(style, false)} />`,
                  rb,
                );
              }
              for (const poly of vl.polygons) {
                if (poly.points.length < 3) continue;
                const pts = poly.points.map(([x, y]) =>
                  transformPinLocalPoint([x / dbu, y / dbu], [cx, cy], orient),
                );
                pushItem(
                  style.zOrder,
                  `<path d="${pointsToPathSubpath(pts)}" fill-rule="evenodd" ${buildShapeAttrs(style, false)} />`,
                );
              }
            }
          } else if (lefVia) {
            for (const rect of lefVia.rects) {
              const style = getStyle(`${rect.layer}.${purposeSuffix}`);
              if (!style.visible) continue;
              const rb = transformPinLocalRect(
                rect.xl,
                rect.yl,
                rect.xh,
                rect.yh,
                [cx, cy],
                orient,
              );
              pushItem(
                style.zOrder,
                `<rect x="${fmt(rb.minX)}" y="${fmt(-rb.maxY)}" width="${fmt(rb.maxX - rb.minX)}" height="${fmt(rb.maxY - rb.minY)}" ${buildShapeAttrs(style, false)} />`,
                rb,
              );
            }
          }
        }
      }
    };

    const renderRoutes = (routes: readonly DefRoute[], purpose: 'ROUTE' | 'SPECIAL'): void => {
      for (const route of routes) {
        const style = getStyle(`${route.layer}.${purpose}`);
        if (style.visible) {
          const strokeW =
            route.width > 0 ? route.width / dbu : Math.max(hairlineStroke, approxSpan * 0.002);
          if (route.points.length >= 2) {
            const d =
              `M ${fmt(route.points[0].x / dbu)} ${fmt(-route.points[0].y / dbu)}` +
              route.points
                .slice(1)
                .map((pt) => ` L ${fmt(pt.x / dbu)} ${fmt(-pt.y / dbu)}`)
                .join('');
            let bb: BBox | null = null;
            for (const pt of route.points) {
              const x = pt.x / dbu;
              const y = pt.y / dbu;
              bb = unionBBox(bb, {
                minX: x - strokeW * 0.5,
                minY: y - strokeW * 0.5,
                maxX: x + strokeW * 0.5,
                maxY: y + strokeW * 0.5,
              });
            }
            pushItem(
              style.zOrder,
              `<path d="${d}" fill="none" stroke="${escapeXml(style.color)}" stroke-opacity="${fmt(style.opacity)}" stroke-width="${fmt(strokeW)}" stroke-linecap="round" stroke-linejoin="round" />`,
              bb,
            );
          }

          for (const rect of route.rects) {
            const rb: BBox = {
              minX: Math.min(rect.xl, rect.xh) / dbu,
              minY: Math.min(rect.yl, rect.yh) / dbu,
              maxX: Math.max(rect.xl, rect.xh) / dbu,
              maxY: Math.max(rect.yl, rect.yh) / dbu,
            };
            pushItem(
              style.zOrder,
              `<rect x="${fmt(rb.minX)}" y="${fmt(-rb.maxY)}" width="${fmt(rb.maxX - rb.minX)}" height="${fmt(rb.maxY - rb.minY)}" ${buildShapeAttrs(style, false)} />`,
              rb,
            );
          }
        }

        for (const via of route.vias) {
          renderVia(
            via.viaName,
            via.x / dbu,
            via.y / dbu,
            normalizeOrientation(via.orient),
            purpose === 'SPECIAL' ? 'SPECIAL' : 'VIA',
            via.numX,
            via.numY,
            via.stepX,
            via.stepY,
          );
        }
      }
    };

    for (const net of def.nets) {
      if (netFilter && !netFilter.has(net.name)) continue;
      renderRoutes(net.routes, 'ROUTE');
    }

    for (const snet of def.specialNets) {
      if (netFilter && !netFilter.has(snet.name)) continue;
      renderRoutes(snet.routes, 'SPECIAL');
      for (const rect of snet.rects) {
        const style = getStyle(`${rect.layer}.SPECIAL`);
        if (!style.visible) continue;
        const rb: BBox = {
          minX: Math.min(rect.xl, rect.xh) / dbu,
          minY: Math.min(rect.yl, rect.yh) / dbu,
          maxX: Math.max(rect.xl, rect.xh) / dbu,
          maxY: Math.max(rect.yl, rect.yh) / dbu,
        };
        pushItem(
          style.zOrder,
          `<rect x="${fmt(rb.minX)}" y="${fmt(-rb.maxY)}" width="${fmt(rb.maxX - rb.minX)}" height="${fmt(rb.maxY - rb.minY)}" ${buildShapeAttrs(style, false)} />`,
          rb,
        );
      }
      for (const poly of snet.polygons) {
        if (!poly.layer || poly.points.length < 3) continue;
        const style = getStyle(`${poly.layer}.SPECIAL`);
        if (!style.visible) continue;
        const pts = poly.points.map(([x, y]) => [x / dbu, y / dbu] as [number, number]);
        pushItem(
          style.zOrder,
          `<path d="${pointsToPathSubpath(pts)}" fill-rule="evenodd" ${buildShapeAttrs(style, false)} />`,
        );
      }
    }
  } else {
    // LEF mode: render selected macros (or all macros arranged in a grid)
    const targetMacros: LefMacro[] = [];
    for (const lef of lefFiles) {
      for (const macro of lef.macros) {
        if (!cellFilter || cellFilter.has(macro.name)) {
          targetMacros.push(macro);
        }
      }
    }

    if (targetMacros.length === 1) {
      renderMacroInstance(targetMacros[0], [0, 0], 'N', undefined, true);
    } else if (targetMacros.length > 1) {
      const cols = Math.ceil(Math.sqrt(targetMacros.length));
      const maxW = Math.max(...targetMacros.map((m) => m.sizeX), 1);
      const maxH = Math.max(...targetMacros.map((m) => m.sizeY), 1);
      const gapX = maxW * 0.25 + 0.5;
      const gapY = maxH * 0.25 + 0.5;
      for (let i = 0; i < targetMacros.length; i++) {
        const col = i % cols;
        const row = Math.floor(i / cols);
        const px = col * (maxW + gapX);
        const py = -row * (maxH + gapY);
        renderMacroInstance(targetMacros[i], [px, py], 'N', targetMacros[i].name, true);
      }
    }
  }

  // Fallback bounds if empty scene
  const finalBounds: BBox = worldBounds ?? { minX: 0, minY: 0, maxX: 10, maxY: 10 };
  const spanX = Math.max(1e-3, finalBounds.maxX - finalBounds.minX);
  const spanY = Math.max(1e-3, finalBounds.maxY - finalBounds.minY);
  const pad = padding ?? Math.max(0.2, Math.max(spanX, spanY) * 0.06);

  // Overlays: Measurements & DRC Violations
  for (const m of measurements) {
    if (!m.visible) continue;
    const [x1, y1] = m.start;
    const [x2, y2] = m.end;
    const strokeW = Math.max(hairlineStroke * 1.5, Math.max(spanX, spanY) * 0.003);
    const fontSize = Math.max(0.1, Math.max(spanX, spanY) * 0.02);
    if (m.kind === 'ruler') {
      const dist = Math.hypot(x2 - x1, y2 - y1);
      const text = m.label ?? `${fmt(dist)} um`;
      pushItem(
        10050,
        `<g class="measurement-ruler"><line x1="${fmt(x1)}" y1="${fmt(-y1)}" x2="${fmt(x2)}" y2="${fmt(-y2)}" stroke="#38bdf8" stroke-width="${fmt(strokeW)}" /><text x="${fmt((x1 + x2) * 0.5)}" y="${fmt(-(y1 + y2) * 0.5 - fontSize * 0.5)}" fill="#38bdf8" font-family="ui-monospace, monospace" font-size="${fmt(fontSize)}" text-anchor="middle">${escapeXml(text)}</text></g>`,
      );
    } else {
      const rx = Math.min(x1, x2);
      const ry = Math.min(y1, y2);
      const rw = Math.abs(x2 - x1);
      const rh = Math.abs(y2 - y1);
      const text = m.label ?? `${fmt(rw * rh)} um²`;
      pushItem(
        10050,
        `<g class="measurement-area"><rect x="${fmt(rx)}" y="${fmt(-(ry + rh))}" width="${fmt(rw)}" height="${fmt(rh)}" fill="#38bdf8" fill-opacity="0.15" stroke="#38bdf8" stroke-width="${fmt(strokeW)}" stroke-dasharray="${fmt(obsDash)} ${fmt(obsDash * 0.5)}" /><text x="${fmt(rx + rw * 0.5)}" y="${fmt(-(ry + rh * 0.5))}" fill="#e0f2fe" font-family="ui-monospace, monospace" font-size="${fmt(fontSize)}" text-anchor="middle" dominant-baseline="central">${escapeXml(text)}</text></g>`,
      );
    }
  }

  for (const v of drcViolations) {
    const color = v.severity === 'warning' ? '#f59e0b' : '#ef4444';
    const vw = Math.max(hairlineStroke * 2, v.bbox.maxX - v.bbox.minX);
    const vh = Math.max(hairlineStroke * 2, v.bbox.maxY - v.bbox.minY);
    const vx = v.bbox.minX;
    const vy = v.bbox.minY;
    const strokeW = Math.max(hairlineStroke * 2, Math.max(spanX, spanY) * 0.003);
    pushItem(
      10100,
      `<rect class="drc-violation" x="${fmt(vx)}" y="${fmt(-(vy + vh))}" width="${fmt(vw)}" height="${fmt(vh)}" fill="${color}" fill-opacity="0.22" stroke="${color}" stroke-width="${fmt(strokeW)}" stroke-dasharray="${fmt(obsDash)} ${fmt(obsDash * 0.5)}"><title>${escapeXml(`${v.rule}: ${v.message}`)}</title></rect>`,
    );
  }

  // Optional scale bar in lower-left corner
  if (includeScaleBar) {
    const barLen = pickNiceScaleLength(spanX);
    const barX = finalBounds.minX;
    const barY = finalBounds.minY - pad * 0.45;
    const tickH = Math.max(hairlineStroke * 3, spanY * 0.012);
    const fontSize = Math.max(0.08, Math.max(spanX, spanY) * 0.022);
    const barColor = backgroundColor.toLowerCase() === '#ffffff' ? '#0f172a' : '#f8fafc';
    pushItem(
      10200,
      `<g class="scale-bar"><line x1="${fmt(barX)}" y1="${fmt(-barY)}" x2="${fmt(barX + barLen)}" y2="${fmt(-barY)}" stroke="${barColor}" stroke-width="${fmt(hairlineStroke * 2)}" /><line x1="${fmt(barX)}" y1="${fmt(-(barY - tickH * 0.5))}" x2="${fmt(barX)}" y2="${fmt(-(barY + tickH * 0.5))}" stroke="${barColor}" stroke-width="${fmt(hairlineStroke * 2)}" /><line x1="${fmt(barX + barLen)}" y1="${fmt(-(barY - tickH * 0.5))}" x2="${fmt(barX + barLen)}" y2="${fmt(-(barY + tickH * 0.5))}" stroke="${barColor}" stroke-width="${fmt(hairlineStroke * 2)}" /><text x="${fmt(barX + barLen * 0.5)}" y="${fmt(-(barY + tickH * 0.8))}" fill="${barColor}" font-family="ui-monospace, monospace" font-size="${fmt(fontSize)}" text-anchor="middle">${escapeXml(formatMicronLength(barLen))}</text></g>`,
    );
  }

  // Sort deterministically by zOrder then draw sequence
  items.sort((a, b) => (a.zOrder !== b.zOrder ? a.zOrder - b.zOrder : a.seq - b.seq));

  const vbX = finalBounds.minX - pad;
  const vbY = -(finalBounds.maxY + pad);
  const vbW = spanX + 2 * pad;
  const vbH = spanY + 2 * pad;

  const outWidth = options.width ?? Math.round(Math.max(400, Math.min(1600, (vbW / Math.max(vbW, vbH)) * 1200)));
  const outHeight = options.height ?? Math.round(Math.max(400, Math.min(1600, (vbH / Math.max(vbW, vbH)) * 1200)));

  const hatchStep = Math.max(0.02, approxSpan * 0.015);
  const defsContent: string[] = [];
  for (const [key, id] of hatchPatterns.entries()) {
    const [color, opStr] = key.split('|');
    defsContent.push(
      `  <pattern id="${id}" width="${fmt(hatchStep)}" height="${fmt(hatchStep)}" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">` +
        `<line x1="0" y1="0" x2="0" y2="${fmt(hatchStep)}" stroke="${escapeXml(color)}" stroke-opacity="${opStr}" stroke-width="${fmt(hatchStep * 0.35)}" />` +
        `</pattern>`,
    );
  }

  const lines: string[] = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    `<svg xmlns="http://www.w3.org/2000/svg" width="${outWidth}" height="${outHeight}" viewBox="${fmt(vbX)} ${fmt(vbY)} ${fmt(vbW)} ${fmt(vbH)}">`,
  ];

  if (defsContent.length > 0) {
    lines.push('  <defs>');
    lines.push(...defsContent);
    lines.push('  </defs>');
  }

  if (backgroundColor !== 'transparent') {
    lines.push(
      `  <rect x="${fmt(vbX)}" y="${fmt(vbY)}" width="${fmt(vbW)}" height="${fmt(vbH)}" fill="${escapeXml(backgroundColor)}" />`,
    );
  }

  for (const item of items) {
    lines.push(`  ${item.svg}`);
  }

  lines.push('</svg>');
  lines.push('');
  return lines.join('\n');
}

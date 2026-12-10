// SPDX-License-Identifier: MIT

import React, { useMemo } from 'react';
import { Eye, EyeOff, SlidersHorizontal } from 'lucide-react';
import type { LayerFillMode, LayerStyle } from '@lefdef/core';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { FormColonLabel } from '@/components/ui/label';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Slider } from '@/components/ui/slider';
import { useViewerStore } from '@/store/useViewerStore';

/**
 * OS X Yosemite Right Inspector Pane (HIG pp. 143-147):
 * - Uses an opaque #F2F2F2 pane background because the primary Left Sidebar already uses behind-window vibrancy (HIG p. 144).
 * - Uniform Small (11px / 18px) control sizing.
 * - Scope filter buttons filter the layer stack; Popover inspects/adjusts layer appearance.
 */
export const RightSidebar: React.FC = () => {
  const {
    layerStyles,
    rightSidebarOpen,
    toggleLayer,
    soloLayer,
    setLayerColor,
    setLayerOpacity,
    setLayerFillMode,
    showAllLayers,
    hideAllLayers,
    showPowerOnlyLayers,
    showRoutingOnlyLayers,
    showPinsOnlyLayers,
    inspectedObject,
    defFile,
    scene,
    focusBBox,
  } = useViewerStore();

  const grouped = useMemo(() => {
    const all = Object.values(layerStyles).sort((a, b) => b.zOrder - a.zOrder);
    const special: LayerStyle[] = [];
    const powerMesh: LayerStyle[] = [];
    const routing: LayerStyle[] = [];
    const pin: LayerStyle[] = [];
    const via: LayerStyle[] = [];
    const obs: LayerStyle[] = [];

    for (const l of all) {
      if (l.key === 'OUTLINE' || l.key === 'LABEL') {
        special.push(l);
      } else if (l.key.includes('T8M') && l.purpose === 'PIN') {
        powerMesh.push(l);
      } else if (l.purpose === 'ROUTE' || l.purpose === 'SPECIAL') {
        routing.push(l);
      } else if (l.purpose === 'VIA') {
        via.push(l);
      } else if (l.purpose === 'OBS') {
        obs.push(l);
      } else {
        pin.push(l);
      }
    }

    return [
      { title: 'Special Layers', items: special },
      { title: 'Power Mesh', items: powerMesh },
      { title: 'Signal & Power Routes', items: routing },
      { title: 'Vias', items: via },
      { title: 'Pin Layers', items: pin },
      { title: 'Obstructions (OBS)', items: obs },
    ].filter((g) => g.items.length > 0);
  }, [layerStyles]);

  const totalCount = Object.keys(layerStyles).length;
  const visibleCount = Object.values(layerStyles).filter((l) => l.visible).length;

  const inspectedComponent = useMemo(() => {
    if (!inspectedObject || inspectedObject.kind !== 'component' || !defFile) return null;
    return defFile.data.components.find((c) => c.name === inspectedObject.name) ?? null;
  }, [inspectedObject, defFile]);

  const inspectedNet = useMemo(() => {
    if (!inspectedObject?.netName || !defFile) return null;
    return defFile.data.nets.find((n) => n.name === inspectedObject.netName) ?? null;
  }, [inspectedObject, defFile]);

  if (!rightSidebarOpen) return null;

  return (
    <aside
      aria-label="Layers and inspector"
      className="osx-inspector w-[260px] shrink-0 flex flex-col h-full select-none z-20"
    >
      {/* Inspector Header + Bulk Controls */}
      <div className="px-3 py-2 border-b border-[rgba(0,0,0,0.12)] flex items-center justify-between bg-[#ECECEC]">
        <span className="text-[11px] font-semibold text-[rgba(0,0,0,0.82)] tabular-nums">
          Layers ({visibleCount}/{totalCount})
        </span>
        <div className="flex items-center gap-1">
          <Button
            variant="secondary"
            size="mini"
            data-testid="layers-show-all"
            onClick={showAllLayers}
          >
            All
          </Button>
          <Button
            variant="secondary"
            size="mini"
            data-testid="layers-hide-all"
            onClick={hideAllLayers}
          >
            None
          </Button>
        </div>
      </div>

      {/* Scope Bar Filter Row (HIG pp. 131, 187) */}
      {totalCount > 0 && (
        <div className="osx-scopebar px-2.5 py-1 flex flex-wrap items-center gap-1">
          <Button variant="scope" size="scope" onClick={showPowerOnlyLayers}>
            Power
          </Button>
          <Button variant="scope" size="scope" onClick={showRoutingOnlyLayers}>
            Routing
          </Button>
          <Button variant="scope" size="scope" onClick={showPinsOnlyLayers}>
            Pins
          </Button>
        </div>
      )}

      {/* Layer Stack */}
      <div className="flex-1 overflow-y-auto px-2.5 py-2.5 pr-3 space-y-3 text-[11px]">
        {totalCount === 0 ? (
          <div className="text-[rgba(0,0,0,0.48)] text-[11px] px-1">No layers loaded.</div>
        ) : (
          grouped.map((group) => (
            <div key={group.title} className="space-y-1">
              <div className="px-0.5 text-[11px] font-semibold text-[rgba(0,0,0,0.50)]">
                {group.title}
              </div>
              <div className="rounded-[3px] border border-[#C6C6C6] bg-white divide-y divide-[rgba(0,0,0,0.06)]">
                {group.items.map((layer) => (
                  <div
                    key={layer.key}
                    className="flex items-center justify-between gap-1.5 px-2 py-1 hover:bg-[#F5F8FF]"
                  >
                    <div className="flex items-center gap-1.5 min-w-0 flex-1">
                      <Checkbox
                        controlSize="small"
                        data-testid={`layer-toggle-${layer.key}`}
                        checked={layer.visible}
                        onCheckedChange={() => toggleLayer(layer.key)}
                        aria-label={`Toggle layer ${layer.key}`}
                      />
                      <span
                        aria-hidden="true"
                        className="w-2.5 h-2.5 rounded-[2px] border border-black/20 shrink-0"
                        style={{ backgroundColor: layer.color }}
                      />
                      <button
                        type="button"
                        onClick={() => toggleLayer(layer.key)}
                        className="min-w-0 flex-1 text-left cursor-default"
                      >
                        <span
                          className={`font-mono text-[11px] block truncate ${
                            layer.visible
                              ? 'text-[rgba(0,0,0,0.85)]'
                              : 'text-[rgba(0,0,0,0.38)] line-through'
                          }`}
                        >
                          {layer.key}
                        </span>
                      </button>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => soloLayer(layer.key)}
                        aria-label={`Solo layer ${layer.key}`}
                        className="px-1 h-[15px] rounded-[2px] border border-[rgba(0,0,0,0.16)] bg-white hover:bg-[#0A64FF] hover:text-white text-[10px] font-mono text-[rgba(0,0,0,0.68)] cursor-default"
                      >
                        S
                      </button>

                      {/* Popover with anchor arrow for layer color/opacity/fill (HIG p. 217) */}
                      <Popover>
                        <PopoverTrigger asChild>
                          <button
                            type="button"
                            aria-label={`Adjust style for ${layer.key}`}
                            className="p-0.5 rounded-[2px] text-[rgba(0,0,0,0.52)] hover:text-black cursor-default"
                          >
                            <SlidersHorizontal className="w-3 h-3" />
                          </button>
                        </PopoverTrigger>
                        <PopoverContent align="end" className="w-60 space-y-2.5">
                          <div className="font-semibold text-[11px] text-[rgba(0,0,0,0.85)] border-b border-black/10 pb-1">
                            {layer.key}
                          </div>
                          <div className="osx-form-grid text-[11px]" style={{ rowGap: '8px' }}>
                            <FormColonLabel size="small">Color:</FormColonLabel>
                            <input
                              type="color"
                              value={layer.color}
                              onChange={(e) => setLayerColor(layer.key, e.target.value)}
                              aria-label="Layer color"
                              className="w-8 h-[18px] rounded-[2px] border border-black/22 bg-white p-0"
                            />

                            <FormColonLabel size="small">Opacity:</FormColonLabel>
                            <div className="flex items-center gap-2">
                              <Slider
                                min={0.1}
                                max={1}
                                step={0.05}
                                value={[layer.opacity]}
                                onValueChange={([val]) => setLayerOpacity(layer.key, val ?? 1)}
                                className="flex-1"
                              />
                              <span className="font-mono tabular-nums text-[10px] w-7 text-right">
                                {Math.round(layer.opacity * 100)}%
                              </span>
                            </div>

                            <FormColonLabel size="small">Fill style:</FormColonLabel>
                            <Select
                              value={layer.fillMode}
                              onValueChange={(v) => setLayerFillMode(layer.key, v as LayerFillMode)}
                            >
                              <SelectTrigger controlSize="small" className="w-full">
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                <SelectItem value="solid">Solid Fill</SelectItem>
                                <SelectItem value="hatched">Hatched</SelectItem>
                                <SelectItem value="outline">Outline Only</SelectItem>
                              </SelectContent>
                            </Select>
                          </div>
                        </PopoverContent>
                      </Popover>

                      <button
                        type="button"
                        aria-label={layer.visible ? `Hide ${layer.key}` : `Show ${layer.key}`}
                        onClick={() => toggleLayer(layer.key)}
                        className="p-0.5 text-[rgba(0,0,0,0.52)] hover:text-black cursor-default"
                      >
                        {layer.visible ? (
                          <Eye className="w-3.5 h-3.5 text-[#0A64FF]" />
                        ) : (
                          <EyeOff className="w-3.5 h-3.5 text-[rgba(0,0,0,0.32)]" />
                        )}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))
        )}
      </div>

      {/* Colon-Aligned Selection Inspector (HIG pp. 52, 147, 154) */}
      <div className="border-t border-[rgba(0,0,0,0.14)] bg-[#EBEBEB] p-3 max-h-56 overflow-y-auto">
        <div className="text-[11px] font-semibold text-[rgba(0,0,0,0.72)] mb-2">
          Selection Inspector
        </div>
        {!inspectedObject ? (
          <p className="text-[11px] text-[rgba(0,0,0,0.48)]">
            Click any component, pin, route, or macro on the layout to inspect attributes.
          </p>
        ) : (
          <div className="space-y-1.5 text-[11px]">
            <div className="osx-form-grid" style={{ rowGap: '4px' }}>
              <FormColonLabel size="small" className="text-[rgba(0,0,0,0.55)]">
                Name:
              </FormColonLabel>
              <span className="font-mono font-semibold text-[rgba(0,0,0,0.88)] truncate select-text">
                {inspectedObject.name}
              </span>

              <FormColonLabel size="small" className="text-[rgba(0,0,0,0.55)]">
                Kind:
              </FormColonLabel>
              <span className="font-mono text-[rgba(0,0,0,0.82)] select-text">
                {inspectedObject.kind}
              </span>

              {inspectedObject.macroName && (
                <>
                  <FormColonLabel size="small" className="text-[rgba(0,0,0,0.55)]">
                    Macro:
                  </FormColonLabel>
                  <span className="font-mono text-[rgba(0,0,0,0.82)] select-text">
                    {inspectedObject.macroName}
                  </span>
                </>
              )}

              {inspectedObject.layer && (
                <>
                  <FormColonLabel size="small" className="text-[rgba(0,0,0,0.55)]">
                    Layer:
                  </FormColonLabel>
                  <span className="font-mono text-[rgba(0,0,0,0.82)] select-text">
                    {inspectedObject.layer}
                  </span>
                </>
              )}

              {inspectedObject.netName && (
                <>
                  <FormColonLabel size="small" className="text-[rgba(0,0,0,0.55)]">
                    Net:
                  </FormColonLabel>
                  <span className="font-mono text-[#0A64FF] select-text">
                    {inspectedObject.netName}
                  </span>
                </>
              )}

              <FormColonLabel size="small" className="text-[rgba(0,0,0,0.55)]">
                Bounds:
              </FormColonLabel>
              <span className="font-mono tabular-nums text-[10px] text-[rgba(0,0,0,0.72)] select-text">
                ({inspectedObject.bbox.minX.toFixed(2)}, {inspectedObject.bbox.minY.toFixed(2)}) → (
                {inspectedObject.bbox.maxX.toFixed(2)}, {inspectedObject.bbox.maxY.toFixed(2)})
              </span>
            </div>

            {inspectedComponent?.placement && (
              <div className="pt-1 text-[10px] font-mono tabular-nums text-[rgba(0,0,0,0.65)] select-text">
                {inspectedComponent.placement.placementType} ({inspectedComponent.placement.x},{' '}
                {inspectedComponent.placement.y}) {inspectedComponent.placement.orientation}
                {inspectedComponent.source ? ` · ${inspectedComponent.source}` : ''}
              </div>
            )}

            {inspectedNet && (
              <div className="pt-1.5 border-t border-[rgba(0,0,0,0.10)] space-y-1">
                <div className="text-[10px] font-semibold text-[rgba(0,0,0,0.55)]">
                  Connections ({inspectedNet.connections.length})
                </div>
                <div className="max-h-20 overflow-y-auto space-y-0.5 rounded-[3px] bg-white border border-black/10 p-1">
                  {inspectedNet.connections.slice(0, 20).map((conn, i) => {
                    const comp = !conn.isPin
                      ? scene.componentByName.get(conn.instance)
                      : undefined;
                    return (
                      <div
                        key={`${conn.instance}-${conn.pin}-${i}`}
                        className="flex justify-between font-mono text-[10px]"
                      >
                        <span className="text-[rgba(0,0,0,0.80)] select-text">
                          {conn.isPin ? `PIN ${conn.pin}` : `${conn.instance}.${conn.pin}`}
                        </span>
                        {comp && (
                          <button
                            type="button"
                            onClick={() => focusBBox(comp.bbox)}
                            className="text-[#0A64FF] hover:underline cursor-default"
                          >
                            Focus
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </aside>
  );
};

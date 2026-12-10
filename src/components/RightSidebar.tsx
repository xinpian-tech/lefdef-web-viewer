// SPDX-License-Identifier: MIT

import React, { useMemo, useState } from 'react';
import { Eye, EyeOff, Info, Layers, SlidersHorizontal } from 'lucide-react';
import type { LayerFillMode, LayerStyle } from '@lefdef/core';
import { useViewerStore } from '../store/useViewerStore';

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

  const [editingLayerKey, setEditingLayerKey] = useState<string | null>(null);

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
    <aside className="w-72 shrink-0 bg-slate-900/95 border-l border-slate-800 flex flex-col h-full select-none z-20">
      {/* Header */}
      <div className="px-3 py-2 border-b border-slate-800 flex items-center justify-between">
        <span className="text-xs font-semibold text-slate-200 flex items-center gap-1.5">
          <Layers className="w-3.5 h-3.5 text-cyan-400" />
          Layers ({visibleCount}/{totalCount})
        </span>
        <div className="flex items-center gap-1 text-[10px]">
          <button
            type="button"
            data-testid="layers-show-all"
            onClick={showAllLayers}
            className="px-1.5 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 cursor-pointer"
          >
            All
          </button>
          <button
            type="button"
            data-testid="layers-hide-all"
            onClick={hideAllLayers}
            className="px-1.5 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 cursor-pointer"
          >
            None
          </button>
        </div>
      </div>

      {/* Quick Filter Presets */}
      {totalCount > 0 && (
        <div className="px-3 py-1.5 border-b border-slate-800/80 flex flex-wrap gap-1 text-[10px]">
          <button
            type="button"
            onClick={showPowerOnlyLayers}
            className="px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 cursor-pointer"
          >
            Power Only
          </button>
          <button
            type="button"
            onClick={showRoutingOnlyLayers}
            className="px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 cursor-pointer"
          >
            Routing Only
          </button>
          <button
            type="button"
            onClick={showPinsOnlyLayers}
            className="px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 cursor-pointer"
          >
            Pins Only
          </button>
        </div>
      )}

      {/* Layer Stack */}
      <div className="flex-1 overflow-y-auto p-2.5 space-y-3 text-xs">
        {totalCount === 0 ? (
          <div className="text-slate-500 text-[11px] p-2">No layers loaded.</div>
        ) : (
          grouped.map((group) => (
            <div key={group.title} className="space-y-1">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 px-1">
                {group.title}
              </div>
              {group.items.map((layer) => {
                const isEditing = editingLayerKey === layer.key;
                return (
                  <div
                    key={layer.key}
                    className="rounded-lg bg-slate-950/60 border border-slate-800/80 px-2 py-1"
                  >
                    <div className="flex items-center justify-between gap-1.5">
                      <div className="flex items-center gap-1.5 min-w-0 flex-1">
                        <input
                          type="color"
                          value={layer.color}
                          onChange={(e) => setLayerColor(layer.key, e.target.value)}
                          title="Layer color"
                          className="w-4 h-4 rounded border border-slate-700 bg-transparent cursor-pointer shrink-0 p-0"
                        />
                        <button
                          type="button"
                          data-testid={`layer-toggle-${layer.key}`}
                          onClick={() => toggleLayer(layer.key)}
                          className="flex items-center gap-1.5 min-w-0 flex-1 text-left cursor-pointer"
                        >
                          <span
                            className={`font-mono text-[11px] truncate ${
                              layer.visible ? 'text-slate-200' : 'text-slate-500 line-through'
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
                          title="Solo this layer"
                          className="px-1 py-0.2 rounded text-[10px] font-mono bg-slate-800 hover:bg-cyan-500/20 text-slate-400 hover:text-cyan-300 cursor-pointer"
                        >
                          S
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingLayerKey(isEditing ? null : layer.key)}
                          title="Opacity & fill mode"
                          className={`p-0.5 rounded cursor-pointer ${
                            isEditing ? 'text-cyan-300' : 'text-slate-400 hover:text-slate-200'
                          }`}
                        >
                          <SlidersHorizontal className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => toggleLayer(layer.key)}
                          className="p-0.5 text-slate-400 hover:text-slate-200 cursor-pointer"
                        >
                          {layer.visible ? (
                            <Eye className="w-3.5 h-3.5 text-cyan-400" />
                          ) : (
                            <EyeOff className="w-3.5 h-3.5 text-slate-600" />
                          )}
                        </button>
                      </div>
                    </div>

                    {isEditing && (
                      <div className="mt-1.5 pt-1.5 border-t border-slate-800 space-y-1.5 text-[10px]">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-slate-400">
                            Opacity ({Math.round(layer.opacity * 100)}%)
                          </span>
                          <input
                            type="range"
                            min={0.1}
                            max={1}
                            step={0.05}
                            value={layer.opacity}
                            onChange={(e) => setLayerOpacity(layer.key, Number(e.target.value))}
                            className="w-28 accent-cyan-400"
                          />
                        </div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-slate-400">Fill Mode</span>
                          <select
                            value={layer.fillMode}
                            onChange={(e) =>
                              setLayerFillMode(layer.key, e.target.value as LayerFillMode)
                            }
                            className="bg-slate-900 border border-slate-700 rounded px-1.5 py-0.5 text-slate-200"
                          >
                            <option value="solid">Solid</option>
                            <option value="hatched">Hatched</option>
                            <option value="outline">Outline</option>
                          </select>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          ))
        )}
      </div>

      {/* Object & Net Inspector */}
      <div className="border-t border-slate-800 bg-slate-950/75 p-2.5 max-h-56 overflow-y-auto">
        <div className="text-[11px] font-semibold text-slate-300 flex items-center gap-1.5 mb-1.5">
          <Info className="w-3.5 h-3.5 text-cyan-400" />
          Selection Inspector
        </div>
        {!inspectedObject ? (
          <p className="text-[11px] text-slate-500">Click any component, pin, route, or macro to inspect.</p>
        ) : (
          <div className="space-y-1 text-[11px] font-mono">
            <div className="text-cyan-300 font-semibold truncate">{inspectedObject.name}</div>
            <div className="text-slate-400">Kind: {inspectedObject.kind}</div>
            {inspectedObject.macroName && (
              <div className="text-slate-300">Macro: {inspectedObject.macroName}</div>
            )}
            {inspectedObject.layer && (
              <div className="text-slate-300">Layer: {inspectedObject.layer}</div>
            )}
            {inspectedObject.netName && (
              <div className="text-emerald-300">Net: {inspectedObject.netName}</div>
            )}
            <div className="text-slate-500 text-[10px]">
              Box: ({inspectedObject.bbox.minX.toFixed(2)}, {inspectedObject.bbox.minY.toFixed(2)}) →
              ({inspectedObject.bbox.maxX.toFixed(2)}, {inspectedObject.bbox.maxY.toFixed(2)})
            </div>

            {inspectedComponent?.placement && (
              <div className="text-slate-400 text-[10px]">
                {inspectedComponent.placement.placementType} ({inspectedComponent.placement.x},{' '}
                {inspectedComponent.placement.y}) {inspectedComponent.placement.orientation}
                {inspectedComponent.source ? ` • SRC: ${inspectedComponent.source}` : ''}
              </div>
            )}

            {inspectedNet && (
              <div className="pt-1 border-t border-slate-800 space-y-0.5">
                <div className="text-[10px] text-slate-400">
                  Connections ({inspectedNet.connections.length}):
                </div>
                <div className="max-h-20 overflow-y-auto space-y-0.5">
                  {inspectedNet.connections.slice(0, 20).map((conn, i) => {
                    const comp = !conn.isPin ? scene.componentByName.get(conn.instance) : undefined;
                    return (
                      <div key={`${conn.instance}-${conn.pin}-${i}`} className="flex justify-between text-[10px]">
                        <span className="text-slate-300">
                          {conn.isPin ? `PIN ${conn.pin}` : `${conn.instance}.${conn.pin}`}
                        </span>
                        {comp && (
                          <button
                            type="button"
                            onClick={() => focusBBox(comp.bbox)}
                            className="text-cyan-400 hover:underline cursor-pointer"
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

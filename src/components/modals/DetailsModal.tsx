// SPDX-License-Identifier: MIT

import React from 'react';
import { X } from 'lucide-react';
import { useViewerStore } from '../../store/useViewerStore';

export const DetailsModal: React.FC = () => {
  const {
    showLefDetailsModal,
    setShowLefDetailsModal,
    showDefDetailsModal,
    setShowDefDetailsModal,
    lefFiles,
    defFile,
  } = useViewerStore();

  if (!showLefDetailsModal && !showDefDetailsModal) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-sm p-4">
      <div className="w-full max-w-2xl max-h-[82vh] flex flex-col rounded-2xl bg-slate-900 border border-slate-700 shadow-2xl overflow-hidden text-xs">
        <div className="px-4 py-3 border-b border-slate-800 flex items-center justify-between">
          <h2 className="text-sm font-semibold text-slate-100">
            {showLefDetailsModal ? 'LEF Library Details' : 'DEF Design Details'}
          </h2>
          <button
            type="button"
            onClick={() => {
              setShowLefDetailsModal(false);
              setShowDefDetailsModal(false);
            }}
            className="p-1 rounded-md hover:bg-slate-800 text-slate-400 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-3 font-mono text-[11px]">
          {showLefDetailsModal && (
            <>
              {lefFiles.length === 0 ? (
                <div className="text-slate-400">No LEF files loaded.</div>
              ) : (
                lefFiles.map((file, idx) => (
                  <div key={file.id} className="space-y-2">
                    <div className="text-cyan-300 font-semibold">
                      LEF #{idx + 1}: {file.name} ({file.data.macros.length} macros,{' '}
                      {file.data.layers.length} tech layers)
                    </div>
                    <div className="space-y-1.5">
                      {file.data.macros.slice(0, 100).map((m) => (
                        <details
                          key={m.name}
                          className="rounded-lg bg-slate-950/70 border border-slate-800 p-2"
                        >
                          <summary className="cursor-pointer text-slate-100 font-semibold">
                            {m.name} ({m.sizeX.toFixed(3)} × {m.sizeY.toFixed(3)} um, {m.pins.length}{' '}
                            pins)
                          </summary>
                          <div className="mt-1.5 text-slate-400 space-y-0.5 pl-2">
                            <div>Class: {m.class || 'CORE'} • Site: {m.site || '—'}</div>
                            <div>Origin: ({m.origin[0]}, {m.origin[1]}) • Foreign: {m.foreign || '—'}</div>
                            <div>OBS blocks: {m.obs.length}</div>
                          </div>
                        </details>
                      ))}
                    </div>
                  </div>
                ))
              )}
            </>
          )}

          {showDefDetailsModal && (
            <>
              {!defFile ? (
                <div className="text-slate-400">No DEF file loaded.</div>
              ) : (
                <div className="space-y-2 text-slate-300">
                  <div>Design: {defFile.data.designName}</div>
                  <div>Version: {defFile.data.version ?? '5.8'} • DBU: {defFile.data.unitsPerMicron}/um</div>
                  <div>Die Area Vertices: {defFile.data.dieAreaPoints.length}</div>
                  <div>Components: {defFile.data.components.length.toLocaleString()}</div>
                  <div>Pins: {defFile.data.pins.length}</div>
                  <div>Nets: {defFile.data.nets.length.toLocaleString()}</div>
                  <div>Special Nets: {defFile.data.specialNets.length}</div>
                  <div>Vias: {defFile.data.vias.length} • Rows: {defFile.data.rows.length} • Tracks: {defFile.data.tracks.length}</div>
                  <div>Blockages: {defFile.data.blockages.length} • Regions: {defFile.data.regions.length}</div>
                  {defFile.data.dieAreaPoints.length > 0 && (
                    <div className="pt-2 border-t border-slate-800">
                      <div className="text-cyan-300 mb-1">DIEAREA Coordinates (DBU):</div>
                      <div className="flex flex-wrap gap-2 text-slate-400">
                        {defFile.data.dieAreaPoints.map((pt, i) => (
                          <span key={i}>
                            ({pt[0]}, {pt[1]})
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
};

// SPDX-License-Identifier: MIT

import React from 'react';
import { Dialog, DialogContent, DialogDescription } from '@/components/ui/dialog';
import { FormColonLabel } from '@/components/ui/label';
import { useViewerStore } from '@/store/useViewerStore';

/**
 * Modeless Info Window (HIG pp. 145-147):
 * Displays static LEF/DEF metadata with selectable read-only values and colon-aligned layout.
 */
export const DetailsModal: React.FC = () => {
  const {
    showLefDetailsModal,
    setShowLefDetailsModal,
    showDefDetailsModal,
    setShowDefDetailsModal,
    lefFiles,
    defFile,
  } = useViewerStore();

  const open = showLefDetailsModal || showDefDetailsModal;
  const title = showLefDetailsModal ? 'LEF Library Info' : 'DEF Design Info';

  return (
    <Dialog
      open={open}
      onOpenChange={(v) => {
        if (!v) {
          setShowLefDetailsModal(false);
          setShowDefDetailsModal(false);
        }
      }}
    >
      <DialogContent windowTitle={title} modeless className="max-w-2xl max-h-[80vh]">
        <DialogDescription className="sr-only">
          Detailed metadata for the loaded LEF libraries or DEF design
        </DialogDescription>

        <div className="flex-1 overflow-y-auto p-[20px] space-y-4 text-[11px] font-mono tabular-nums">
          {showLefDetailsModal && (
            <>
              {lefFiles.length === 0 ? (
                <div className="text-[rgba(0,0,0,0.52)] font-sans text-[13px]">
                  No LEF libraries are currently loaded.
                </div>
              ) : (
                lefFiles.map((file, idx) => (
                  <div key={file.id} className="space-y-2">
                    <div className="font-sans text-[13px] font-semibold text-[rgba(0,0,0,0.85)]">
                      LEF #{idx + 1}: {file.name} ({file.data.macros.length} macros,{' '}
                      {file.data.layers.length} layers)
                    </div>
                    <div className="rounded-[4px] border border-[#C6C6C6] bg-white divide-y divide-[rgba(0,0,0,0.06)]">
                      {file.data.macros.slice(0, 100).map((m) => (
                        <details key={m.name} className="px-2.5 py-1.5">
                          <summary className="text-[11px] text-[rgba(0,0,0,0.85)] font-semibold select-text">
                            {m.name} ({m.sizeX.toFixed(3)} × {m.sizeY.toFixed(3)} um, {m.pins.length}{' '}
                            pins)
                          </summary>
                          <div className="mt-1.5 pl-4 text-[10px] text-[rgba(0,0,0,0.62)] space-y-0.5 select-text">
                            <div>
                              Class: {m.class || 'CORE'} · Site: {m.site || '—'}
                            </div>
                            <div>
                              Origin: ({m.origin[0]}, {m.origin[1]}) · Foreign: {m.foreign || '—'}
                            </div>
                            <div>Obstruction blocks: {m.obs.length}</div>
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
                <div className="text-[rgba(0,0,0,0.52)] font-sans text-[13px]">
                  No DEF design is currently loaded.
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="osx-form-grid bg-white rounded-[4px] border border-[#C6C6C6] p-3">
                    <FormColonLabel size="small">Design:</FormColonLabel>
                    <span className="select-text text-[rgba(0,0,0,0.88)]">
                      {defFile.data.designName}
                    </span>

                    <FormColonLabel size="small">Version:</FormColonLabel>
                    <span className="select-text">
                      {defFile.data.version ?? '5.8'} · {defFile.data.unitsPerMicron} DBU/um
                    </span>

                    <FormColonLabel size="small">Components:</FormColonLabel>
                    <span className="select-text">
                      {defFile.data.components.length.toLocaleString()}
                    </span>

                    <FormColonLabel size="small">Primary pins:</FormColonLabel>
                    <span className="select-text">{defFile.data.pins.length}</span>

                    <FormColonLabel size="small">Signal nets:</FormColonLabel>
                    <span className="select-text">
                      {defFile.data.nets.length.toLocaleString()}
                    </span>

                    <FormColonLabel size="small">Special nets:</FormColonLabel>
                    <span className="select-text">{defFile.data.specialNets.length}</span>

                    <FormColonLabel size="small">Vias &amp; rows:</FormColonLabel>
                    <span className="select-text">
                      {defFile.data.vias.length} vias · {defFile.data.rows.length} rows ·{' '}
                      {defFile.data.tracks.length} tracks
                    </span>

                    <FormColonLabel size="small">Constraints:</FormColonLabel>
                    <span className="select-text">
                      {defFile.data.blockages.length} blockages · {defFile.data.regions.length}{' '}
                      regions
                    </span>
                  </div>

                  {defFile.data.dieAreaPoints.length > 0 && (
                    <div className="rounded-[4px] bg-white border border-[#C6C6C6] p-3 space-y-1">
                      <div className="font-sans text-[11px] font-semibold text-[rgba(0,0,0,0.65)]">
                        DIEAREA Vertices (DBU)
                      </div>
                      <div className="flex flex-wrap gap-2 text-[10px] text-[rgba(0,0,0,0.78)] select-text">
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
      </DialogContent>
    </Dialog>
  );
};

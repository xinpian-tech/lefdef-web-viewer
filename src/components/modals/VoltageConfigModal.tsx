// SPDX-License-Identifier: MIT

import React, { useMemo } from 'react';
import { X } from 'lucide-react';
import {
  cleanPinName,
  compressBusGroup,
  groupPinsByBus,
  sortPinsByType,
  type LefPin,
  type PinCsvRecord,
} from '@lefdef/core';
import { exportLibertyStub } from '@lefdef/exporters';
import { useViewerStore } from '../../store/useViewerStore';
import { downloadTextFile, downloadZipFiles, stripExtension } from '../../utils/download';

export const VoltageConfigModal: React.FC = () => {
  const {
    showVoltageModal,
    setShowVoltageModal,
    voltageConfig,
    setVoltageConfig,
    lefFiles,
    setToast,
  } = useViewerStore();

  const compressedPinGroups = useMemo<PinCsvRecord[]>(() => {
    const firstLef = lefFiles[0]?.data;
    if (!firstLef) return [];
    const allPins: LefPin[] = [];
    for (const m of firstLef.macros) {
      allPins.push(...m.pins);
    }
    const sorted = sortPinsByType(allPins);
    const groups = groupPinsByBus(sorted);
    const compressed = groups.map(compressBusGroup);
    compressed.sort((a, b) => {
      const pa = a.type === 'POWER' ? 0 : a.type === 'GROUND' ? 1 : 2;
      const pb = b.type === 'POWER' ? 0 : b.type === 'GROUND' ? 1 : 2;
      if (pa !== pb) return pa - pb;
      return a.name.localeCompare(b.name);
    });
    return compressed;
  }, [lefFiles]);

  const filteredGroups = useMemo(() => {
    const q = voltageConfig.pinFilter.trim().toLowerCase();
    if (!q) return compressedPinGroups;
    return compressedPinGroups.filter((g) => g.name.toLowerCase().includes(q));
  }, [compressedPinGroups, voltageConfig.pinFilter]);

  if (!showVoltageModal) return null;

  const selectedSet = new Set(voltageConfig.selectedPins);
  const powerPinNames = Object.keys(voltageConfig.powerPins);
  const groundPinNames = Object.keys(voltageConfig.groundPins);

  const handleExport = async () => {
    if (lefFiles.length === 0) return;
    if (lefFiles.length === 1) {
      const lib = exportLibertyStub(lefFiles[0].data, voltageConfig);
      downloadTextFile(lib, `${voltageConfig.libName || 'lef_cells'}.lib`, 'text/plain;charset=utf-8');
    } else {
      await downloadZipFiles(
        lefFiles.map((f) => {
          const base = stripExtension(f.name);
          return {
            name: `${base}.lib`,
            content: exportLibertyStub(f.data, { ...voltageConfig, libName: base }),
          };
        }),
        'liberty_stubs.zip',
      );
    }
    setShowVoltageModal(false);
    setToast({
      kind: 'success',
      message: `Exported Liberty stub (.lib) for ${lefFiles.length} LEF file(s)`,
    });
  };

  return (
    <div
      data-testid="voltage-config-modal"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-sm p-4"
    >
      <div className="w-full max-w-4xl max-h-[88vh] flex flex-col rounded-2xl bg-slate-900 border border-slate-700 shadow-2xl overflow-hidden text-xs">
        <div className="px-4 py-3 border-b border-slate-800 flex items-center justify-between">
          <div>
            <h2 className="text-sm font-semibold text-slate-100">
              Enhanced Voltage Configuration (Liberty Stub Export)
            </h2>
            <p className="text-[11px] text-slate-400">
              Configure supply voltages, per-pin power/ground relationships, analog, and pad flags.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowVoltageModal(false)}
            className="p-1 rounded-md hover:bg-slate-800 text-slate-400 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {/* Top settings */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <label className="flex items-center justify-between gap-2 bg-slate-950/70 border border-slate-800 rounded-lg px-3 py-2">
              <span className="text-slate-300">Nominal Voltage (V)</span>
              <input
                type="number"
                step="0.05"
                min={0}
                max={5}
                value={voltageConfig.nomVoltage}
                onChange={(e) =>
                  setVoltageConfig((prev) => ({
                    ...prev,
                    nomVoltage: Number(e.target.value) || 0,
                  }))
                }
                className="w-24 bg-slate-900 border border-slate-700 rounded px-2 py-1 text-right font-mono text-slate-100"
              />
            </label>

            <label className="flex items-center justify-between gap-2 bg-slate-950/70 border border-slate-800 rounded-lg px-3 py-2">
              <span className="text-slate-300">Library Name</span>
              <input
                type="text"
                disabled={lefFiles.length > 1}
                value={voltageConfig.libName}
                onChange={(e) =>
                  setVoltageConfig((prev) => ({ ...prev, libName: e.target.value }))
                }
                className="w-48 bg-slate-900 border border-slate-700 rounded px-2 py-1 font-mono text-slate-100 disabled:opacity-50"
              />
            </label>
          </div>

          {/* Power & Ground rails */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div className="rounded-lg bg-slate-950/60 border border-slate-800 p-3 space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-slate-300">Power Pins</span>
                {powerPinNames.length > 0 && (
                  <select
                    value={voltageConfig.selectedRelatedPower}
                    onChange={(e) =>
                      setVoltageConfig((prev) => ({
                        ...prev,
                        selectedRelatedPower: e.target.value,
                      }))
                    }
                    className="bg-slate-900 border border-slate-700 rounded px-2 py-0.5 text-[11px] font-mono text-cyan-300"
                  >
                    {powerPinNames.map((p) => (
                      <option key={p} value={p}>
                        Default: {p}
                      </option>
                    ))}
                  </select>
                )}
              </div>
              {powerPinNames.length === 0 ? (
                <div className="text-slate-500 text-[11px]">No POWER pins detected</div>
              ) : (
                powerPinNames.map((pin) => (
                  <div key={pin} className="flex items-center justify-between font-mono">
                    <span className="text-rose-300">{pin}</span>
                    <input
                      type="number"
                      step="0.05"
                      value={voltageConfig.powerPins[pin]}
                      onChange={(e) =>
                        setVoltageConfig((prev) => ({
                          ...prev,
                          powerPins: {
                            ...prev.powerPins,
                            [pin]: Number(e.target.value) || 0,
                          },
                        }))
                      }
                      className="w-24 bg-slate-900 border border-slate-700 rounded px-2 py-0.5 text-right text-slate-200"
                    />
                  </div>
                ))
              )}
            </div>

            <div className="rounded-lg bg-slate-950/60 border border-slate-800 p-3 space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-slate-300">Ground Pins</span>
                {groundPinNames.length > 0 && (
                  <select
                    value={voltageConfig.selectedRelatedGround}
                    onChange={(e) =>
                      setVoltageConfig((prev) => ({
                        ...prev,
                        selectedRelatedGround: e.target.value,
                      }))
                    }
                    className="bg-slate-900 border border-slate-700 rounded px-2 py-0.5 text-[11px] font-mono text-cyan-300"
                  >
                    {groundPinNames.map((p) => (
                      <option key={p} value={p}>
                        Default: {p}
                      </option>
                    ))}
                  </select>
                )}
              </div>
              {groundPinNames.length === 0 ? (
                <div className="text-slate-500 text-[11px]">No GROUND pins detected</div>
              ) : (
                groundPinNames.map((pin) => (
                  <div key={pin} className="flex items-center justify-between font-mono">
                    <span className="text-blue-300">{pin}</span>
                    <input
                      type="number"
                      step="0.05"
                      value={voltageConfig.groundPins[pin]}
                      onChange={(e) =>
                        setVoltageConfig((prev) => ({
                          ...prev,
                          groundPins: {
                            ...prev.groundPins,
                            [pin]: Number(e.target.value) || 0,
                          },
                        }))
                      }
                      className="w-24 bg-slate-900 border border-slate-700 rounded px-2 py-0.5 text-right text-slate-200"
                    />
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Filter & Batch Controls */}
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <input
                type="text"
                value={voltageConfig.pinFilter}
                onChange={(e) =>
                  setVoltageConfig((prev) => ({ ...prev, pinFilter: e.target.value }))
                }
                placeholder="Filter pins..."
                className="w-60 bg-slate-950 border border-slate-800 rounded-md px-2.5 py-1 text-slate-200"
              />
              <div className="flex flex-wrap items-center gap-1 text-[11px]">
                <button
                  type="button"
                  onClick={() =>
                    setVoltageConfig((prev) => ({
                      ...prev,
                      selectedPins: compressedPinGroups.map((g) => g.name),
                    }))
                  }
                  className="px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 cursor-pointer"
                >
                  Select All
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setVoltageConfig((prev) => ({ ...prev, selectedPins: [] }))
                  }
                  className="px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 cursor-pointer"
                >
                  Deselect All
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setVoltageConfig((prev) => {
                      const next = new Set(prev.selectedPins);
                      for (const g of filteredGroups) next.add(g.name);
                      return { ...prev, selectedPins: [...next] };
                    })
                  }
                  className="px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 cursor-pointer"
                >
                  Select Filtered
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setVoltageConfig((prev) => {
                      const next = { ...prev.pinIsAnalog };
                      for (const p of prev.selectedPins) {
                        if (!prev.powerPins[p] && !prev.groundPins[p]) next[p] = true;
                      }
                      return { ...prev, pinIsAnalog: next };
                    })
                  }
                  className="px-2 py-1 rounded bg-cyan-500/15 hover:bg-cyan-500/25 text-cyan-300 cursor-pointer"
                >
                  Set Analog
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setVoltageConfig((prev) => {
                      const next = { ...prev.pinIsPad };
                      for (const p of prev.selectedPins) next[p] = true;
                      return { ...prev, pinIsPad: next };
                    })
                  }
                  className="px-2 py-1 rounded bg-purple-500/15 hover:bg-purple-500/25 text-purple-300 cursor-pointer"
                >
                  Set Pad
                </button>
              </div>
            </div>

            {/* Pin Table */}
            <div className="rounded-lg border border-slate-800 overflow-hidden max-h-60 overflow-y-auto">
              <table className="w-full text-left border-collapse font-mono text-[11px]">
                <thead className="bg-slate-950 text-slate-400 sticky top-0">
                  <tr>
                    <th className="p-2 w-8">OK</th>
                    <th className="p-2">Signal Name</th>
                    <th className="p-2">Type</th>
                    <th className="p-2">Width</th>
                    <th className="p-2">Power Pin</th>
                    <th className="p-2">Ground Pin</th>
                    <th className="p-2 text-center">Analog</th>
                    <th className="p-2 text-center">Pad</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/80 bg-slate-900/50">
                  {filteredGroups.slice(0, 250).map((g) => {
                    const isPg =
                      g.name in voltageConfig.powerPins || g.name in voltageConfig.groundPins;
                    const baseName = g.name.includes('[')
                      ? g.name.slice(0, g.name.lastIndexOf('['))
                      : cleanPinName(g.name);

                    return (
                      <tr key={g.name} className="hover:bg-slate-800/40">
                        <td className="p-1.5">
                          <input
                            type="checkbox"
                            checked={selectedSet.has(g.name)}
                            onChange={(e) =>
                              setVoltageConfig((prev) => {
                                const next = new Set(prev.selectedPins);
                                if (e.target.checked) next.add(g.name);
                                else next.delete(g.name);
                                return { ...prev, selectedPins: [...next] };
                              })
                            }
                            className="accent-cyan-400"
                          />
                        </td>
                        <td className="p-1.5 text-slate-200">{g.name}</td>
                        <td className="p-1.5 text-slate-400">{g.type || g.direction}</td>
                        <td className="p-1.5 text-slate-400">{g.width}</td>
                        <td className="p-1.5">
                          <select
                            value={
                              voltageConfig.pinRelatedPower[baseName] ??
                              voltageConfig.selectedRelatedPower
                            }
                            onChange={(e) =>
                              setVoltageConfig((prev) => ({
                                ...prev,
                                pinRelatedPower: {
                                  ...prev.pinRelatedPower,
                                  [baseName]: e.target.value,
                                },
                              }))
                            }
                            className="bg-slate-950 border border-slate-700 rounded px-1 py-0.5 text-slate-200"
                          >
                            {powerPinNames.map((pn) => (
                              <option key={pn} value={pn}>
                                {pn}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="p-1.5">
                          <select
                            value={
                              voltageConfig.pinRelatedGround[baseName] ??
                              voltageConfig.selectedRelatedGround
                            }
                            onChange={(e) =>
                              setVoltageConfig((prev) => ({
                                ...prev,
                                pinRelatedGround: {
                                  ...prev.pinRelatedGround,
                                  [baseName]: e.target.value,
                                },
                              }))
                            }
                            className="bg-slate-950 border border-slate-700 rounded px-1 py-0.5 text-slate-200"
                          >
                            {groundPinNames.map((gn) => (
                              <option key={gn} value={gn}>
                                {gn}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="p-1.5 text-center">
                          <input
                            type="checkbox"
                            disabled={isPg}
                            checked={Boolean(voltageConfig.pinIsAnalog[g.name])}
                            onChange={(e) =>
                              setVoltageConfig((prev) => ({
                                ...prev,
                                pinIsAnalog: { ...prev.pinIsAnalog, [g.name]: e.target.checked },
                              }))
                            }
                            className="accent-cyan-400"
                          />
                        </td>
                        <td className="p-1.5 text-center">
                          <input
                            type="checkbox"
                            checked={Boolean(voltageConfig.pinIsPad[g.name])}
                            onChange={(e) =>
                              setVoltageConfig((prev) => ({
                                ...prev,
                                pinIsPad: { ...prev.pinIsPad, [g.name]: e.target.checked },
                              }))
                            }
                            className="accent-cyan-400"
                          />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        <div className="px-4 py-3 border-t border-slate-800 flex items-center justify-end gap-2 bg-slate-950/60">
          <button
            type="button"
            onClick={() => setShowVoltageModal(false)}
            className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            data-testid="voltage-export-confirm-btn"
            onClick={() => void handleExport()}
            className="px-4 py-1.5 rounded-lg bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-semibold cursor-pointer"
          >
            Export Liberty (.lib)
          </button>
        </div>
      </div>
    </div>
  );
};

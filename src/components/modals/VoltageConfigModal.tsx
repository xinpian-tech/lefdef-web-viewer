// SPDX-License-Identifier: MIT

import React, { useMemo } from 'react';
import {
  cleanPinName,
  compressBusGroup,
  groupPinsByBus,
  sortPinsByType,
  type LefPin,
  type PinCsvRecord,
} from '@lefdef/core';
import { exportLibertyStub } from '@lefdef/exporters';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Dialog, DialogContent, DialogDescription } from '@/components/ui/dialog';
import { Input, SearchInput } from '@/components/ui/input';
import { FormColonLabel } from '@/components/ui/label';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { useViewerStore } from '@/store/useViewerStore';
import { downloadTextFile, downloadZipFiles, stripExtension } from '@/utils/download';

export const VoltageConfigModal: React.FC = () => {
  const { showVoltageModal, setShowVoltageModal, voltageConfig, setVoltageConfig, lefFiles, setToast } =
    useViewerStore();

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

  const selectedSet = new Set(voltageConfig.selectedPins);
  const powerPinNames = Object.keys(voltageConfig.powerPins);
  const groundPinNames = Object.keys(voltageConfig.groundPins);

  const handleExport = async () => {
    if (lefFiles.length === 0) return;
    if (lefFiles.length === 1) {
      const lib = exportLibertyStub(lefFiles[0].data, voltageConfig);
      downloadTextFile(
        lib,
        `${voltageConfig.libName || 'lef_cells'}.lib`,
        'text/plain;charset=utf-8',
      );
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
    <Dialog open={showVoltageModal} onOpenChange={setShowVoltageModal}>
      <DialogContent
        title="Configure Liberty Supply Voltages"
        subtitle="Set nominal voltage, rail mappings, and analog or pad attributes before generating .lib files."
        data-testid="voltage-config-modal"
        className="max-w-[780px] max-h-[86vh]"
      >
        <DialogDescription className="sr-only">
          Configure Liberty operating voltages and pin attributes
        </DialogDescription>

        <div className="p-[20px] flex flex-col gap-4 overflow-hidden">
          <div className="flex-1 overflow-y-auto space-y-4 pr-1">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="osx-form-grid">
                <FormColonLabel>Nominal voltage (V):</FormColonLabel>
                <Input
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
                  className="w-24 text-right font-mono"
                />
              </div>
              <div className="osx-form-grid">
                <FormColonLabel>Library name:</FormColonLabel>
                <Input
                  type="text"
                  disabled={lefFiles.length > 1}
                  value={voltageConfig.libName}
                  onChange={(e) =>
                    setVoltageConfig((prev) => ({ ...prev, libName: e.target.value }))
                  }
                  className="font-mono"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-black/10">
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-semibold text-[rgba(0,0,0,0.65)]">
                    Power Rails
                  </span>
                  {powerPinNames.length > 0 && (
                    <Select
                      value={voltageConfig.selectedRelatedPower}
                      onValueChange={(v) =>
                        setVoltageConfig((prev) => ({ ...prev, selectedRelatedPower: v }))
                      }
                    >
                      <SelectTrigger controlSize="small" className="w-[140px] font-mono">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {powerPinNames.map((p) => (
                          <SelectItem key={p} value={p}>
                            Default: {p}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                </div>
                {powerPinNames.length === 0 ? (
                  <div className="text-[11px] text-[rgba(0,0,0,0.45)]">No POWER pins detected.</div>
                ) : (
                  <div className="space-y-1.5">
                    {powerPinNames.map((pin) => (
                      <div
                        key={pin}
                        className="flex items-center justify-between font-mono text-[11px]"
                      >
                        <span className="text-[#B91C1C]">{pin}:</span>
                        <Input
                          controlSize="small"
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
                          className="w-24 text-right"
                        />
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-semibold text-[rgba(0,0,0,0.65)]">
                    Ground Rails
                  </span>
                  {groundPinNames.length > 0 && (
                    <Select
                      value={voltageConfig.selectedRelatedGround}
                      onValueChange={(v) =>
                        setVoltageConfig((prev) => ({ ...prev, selectedRelatedGround: v }))
                      }
                    >
                      <SelectTrigger controlSize="small" className="w-[140px] font-mono">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {groundPinNames.map((p) => (
                          <SelectItem key={p} value={p}>
                            Default: {p}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                </div>
                {groundPinNames.length === 0 ? (
                  <div className="text-[11px] text-[rgba(0,0,0,0.45)]">
                    No GROUND pins detected.
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    {groundPinNames.map((pin) => (
                      <div
                        key={pin}
                        className="flex items-center justify-between font-mono text-[11px]"
                      >
                        <span className="text-[#0A64FF]">{pin}:</span>
                        <Input
                          controlSize="small"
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
                          className="w-24 text-right"
                        />
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <div className="space-y-2 pt-2 border-t border-black/10">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <SearchInput
                  controlSize="small"
                  containerClassName="w-56"
                  value={voltageConfig.pinFilter}
                  onChange={(e) =>
                    setVoltageConfig((prev) => ({ ...prev, pinFilter: e.target.value }))
                  }
                  onClear={() => setVoltageConfig((prev) => ({ ...prev, pinFilter: '' }))}
                  placeholder="Filter pins"
                />
                <div className="flex flex-wrap items-center gap-1.5">
                  <Button
                    variant="secondary"
                    size="small"
                    onClick={() =>
                      setVoltageConfig((prev) => ({
                        ...prev,
                        selectedPins: compressedPinGroups.map((g) => g.name),
                      }))
                    }
                  >
                    Select All
                  </Button>
                  <Button
                    variant="secondary"
                    size="small"
                    onClick={() =>
                      setVoltageConfig((prev) => ({ ...prev, selectedPins: [] }))
                    }
                  >
                    Deselect All
                  </Button>
                  <Button
                    variant="secondary"
                    size="small"
                    onClick={() =>
                      setVoltageConfig((prev) => {
                        const next = { ...prev.pinIsAnalog };
                        for (const p of prev.selectedPins) {
                          if (!prev.powerPins[p] && !prev.groundPins[p]) next[p] = true;
                        }
                        return { ...prev, pinIsAnalog: next };
                      })
                    }
                  >
                    Set Analog
                  </Button>
                  <Button
                    variant="secondary"
                    size="small"
                    onClick={() =>
                      setVoltageConfig((prev) => {
                        const next = { ...prev.pinIsPad };
                        for (const p of prev.selectedPins) next[p] = true;
                        return { ...prev, pinIsPad: next };
                      })
                    }
                  >
                    Set Pad
                  </Button>
                </div>
              </div>

              <div className="rounded-[3px] border border-[#C6C6C6] bg-white overflow-y-auto max-h-52">
                <table className="w-full text-left border-collapse font-mono tabular-nums text-[11px]">
                  <thead className="bg-[#EFEFEF] border-b border-[#C6C6C6] text-[rgba(0,0,0,0.72)] sticky top-0 z-10 font-sans font-semibold">
                    <tr>
                      <th className="px-2 py-1 w-8">Use</th>
                      <th className="px-2 py-1">Signal</th>
                      <th className="px-2 py-1">Type</th>
                      <th className="px-2 py-1">Width</th>
                      <th className="px-2 py-1">Power Rail</th>
                      <th className="px-2 py-1">Ground Rail</th>
                      <th className="px-2 py-1 text-center">Analog</th>
                      <th className="px-2 py-1 text-center">Pad</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[rgba(0,0,0,0.06)]">
                    {filteredGroups.slice(0, 250).map((g, idx) => {
                      const isPg =
                        g.name in voltageConfig.powerPins || g.name in voltageConfig.groundPins;
                      const baseName = g.name.includes('[')
                        ? g.name.slice(0, g.name.lastIndexOf('['))
                        : cleanPinName(g.name);

                      return (
                        <tr key={g.name} className={idx % 2 === 1 ? 'bg-[#F5F5F5]' : 'bg-white'}>
                          <td className="px-2 py-1">
                            <Checkbox
                              controlSize="small"
                              checked={selectedSet.has(g.name)}
                              onCheckedChange={(checked) =>
                                setVoltageConfig((prev) => {
                                  const next = new Set(prev.selectedPins);
                                  if (checked) next.add(g.name);
                                  else next.delete(g.name);
                                  return { ...prev, selectedPins: [...next] };
                                })
                              }
                            />
                          </td>
                          <td className="px-2 py-1 text-[rgba(0,0,0,0.88)]">{g.name}</td>
                          <td className="px-2 py-1 text-[rgba(0,0,0,0.58)]">
                            {g.type || g.direction}
                          </td>
                          <td className="px-2 py-1 text-[rgba(0,0,0,0.58)]">{g.width}</td>
                          <td className="px-2 py-1">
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
                              className="h-[18px] bg-white border border-black/20 rounded-[3px] px-1 text-[11px]"
                            >
                              {powerPinNames.map((pn) => (
                                <option key={pn} value={pn}>
                                  {pn}
                                </option>
                              ))}
                            </select>
                          </td>
                          <td className="px-2 py-1">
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
                              className="h-[18px] bg-white border border-black/20 rounded-[3px] px-1 text-[11px]"
                            >
                              {groundPinNames.map((gn) => (
                                <option key={gn} value={gn}>
                                  {gn}
                                </option>
                              ))}
                            </select>
                          </td>
                          <td className="px-2 py-1 text-center">
                            <Checkbox
                              controlSize="small"
                              disabled={isPg}
                              checked={Boolean(voltageConfig.pinIsAnalog[g.name])}
                              onCheckedChange={(checked) =>
                                setVoltageConfig((prev) => ({
                                  ...prev,
                                  pinIsAnalog: {
                                    ...prev.pinIsAnalog,
                                    [g.name]: Boolean(checked),
                                  },
                                }))
                              }
                            />
                          </td>
                          <td className="px-2 py-1 text-center">
                            <Checkbox
                              controlSize="small"
                              checked={Boolean(voltageConfig.pinIsPad[g.name])}
                              onCheckedChange={(checked) =>
                                setVoltageConfig((prev) => ({
                                  ...prev,
                                  pinIsPad: { ...prev.pinIsPad, [g.name]: Boolean(checked) },
                                }))
                              }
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

          <div className="pt-2 border-t border-black/10 flex items-center justify-between">
            <Popover>
              <PopoverTrigger asChild>
                <Button variant="help" size="help" aria-label="Help for Liberty configuration">
                  ?
                </Button>
              </PopoverTrigger>
              <PopoverContent align="start" className="w-64 text-[11px] leading-[15px]">
                Multi-bit buses are automatically grouped into Synopsys Liberty bus types using your
                selected power and ground rails.
              </PopoverContent>
            </Popover>

            <div className="flex items-center gap-[12px]">
              <Button variant="secondary" size="regular" onClick={() => setShowVoltageModal(false)}>
                Cancel
              </Button>
              <Button
                variant="default"
                size="regular"
                data-testid="voltage-export-confirm-btn"
                onClick={() => void handleExport()}
              >
                Export Liberty
              </Button>
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
};

// SPDX-License-Identifier: MIT

import React from 'react';
import { Magnet, Palette, Sliders } from 'lucide-react';
import type { TechPresetName } from '@lefdef/core';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Dialog, DialogContent, DialogDescription } from '@/components/ui/dialog';
import { FormColonLabel } from '@/components/ui/label';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { useViewerStore, type PreferencesPane } from '@/store/useViewerStore';

/**
 * Instant live-apply Preferences dialog organized with icon+label pane tabs,
 * colon-aligned controls, and bottom-right (?) Help button (no Save/Cancel buttons).
 */
export const PreferencesModal: React.FC = () => {
  const {
    showPreferencesModal,
    setShowPreferencesModal,
    preferencesPane,
    setPreferencesPane,
    canvasTheme,
    setCanvasTheme,
    techPreset,
    applyTechPreset,
    showMinimap,
    setShowMinimap,
    showCellDetails,
    setShowCellDetails,
    showComponentText,
    setShowComponentText,
    showPinText,
    setShowPinText,
    snapOptions,
    setSnapOptions,
    clearWorkspaceCache,
  } = useViewerStore();

  const panes: Array<{ id: PreferencesPane; icon: React.FC<{ className?: string }> }> = [
    { id: 'General', icon: Sliders },
    { id: 'Appearance', icon: Palette },
    { id: 'Snapping', icon: Magnet },
  ];

  return (
    <Dialog open={showPreferencesModal} onOpenChange={setShowPreferencesModal}>
      <DialogContent
        title={`Preferences — ${preferencesPane}`}
        data-testid="preferences-window"
        className="max-w-[460px]"
      >
        <DialogDescription className="sr-only">
          Application preferences that apply immediately without requiring confirmation
        </DialogDescription>

        {/* Pane Switcher Tabs */}
        <div
          role="tablist"
          aria-label="Preference panes"
          className="h-[52px] px-4 bg-[#EAEAEA] border-b border-black/12 flex items-center justify-center gap-3 select-none"
        >
          {panes.map((pane) => {
            const Icon = pane.icon;
            const active = preferencesPane === pane.id;
            return (
              <button
                key={pane.id}
                type="button"
                role="tab"
                aria-selected={active}
                data-testid={`prefs-tab-${pane.id.toLowerCase()}`}
                onClick={() => setPreferencesPane(pane.id)}
                className={`h-[42px] min-w-[78px] px-3 rounded-[4px] flex flex-col items-center justify-center gap-0.5 text-[11px] cursor-default outline-none focus-visible:shadow-[0_0_0_3px_var(--hig-focus-ring)] ${
                  active
                    ? 'bg-black/12 shadow-[inset_0_1px_1px_rgba(0,0,0,0.12)] font-medium text-[rgba(0,0,0,0.88)]'
                    : 'text-[rgba(0,0,0,0.68)] hover:bg-black/5'
                }`}
              >
                <Icon className="w-4 h-4" />
                <span>{pane.id}</span>
              </button>
            );
          })}
        </div>

        <div className="p-[20px] space-y-5">
          {preferencesPane === 'General' && (
            <div className="osx-form-grid">
              <FormColonLabel>Default viewport overlays:</FormColonLabel>
              <label className="inline-flex items-center gap-2 text-[13px]">
                <Checkbox
                  checked={showMinimap}
                  onCheckedChange={(v) => setShowMinimap(Boolean(v))}
                />
                <span>Show overview minimap on canvas</span>
              </label>

              <span />
              <label className="inline-flex items-center gap-2 text-[13px]">
                <Checkbox
                  checked={showCellDetails}
                  onCheckedChange={(v) => setShowCellDetails(Boolean(v))}
                />
                <span>Render internal cell pins and obstructions</span>
              </label>

              <FormColonLabel>Labels:</FormColonLabel>
              <label className="inline-flex items-center gap-2 text-[13px]">
                <Checkbox
                  checked={showComponentText}
                  onCheckedChange={(v) => setShowComponentText(Boolean(v))}
                />
                <span>Show instance and macro names</span>
              </label>

              <span />
              <label className="inline-flex items-center gap-2 text-[13px]">
                <Checkbox
                  checked={showPinText}
                  onCheckedChange={(v) => setShowPinText(Boolean(v))}
                />
                <span>Show primary I/O pin labels</span>
              </label>

              <FormColonLabel>Workspace cache:</FormColonLabel>
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  variant="secondary"
                  size="small"
                  data-testid="prefs-clear-cache-btn"
                  onClick={clearWorkspaceCache}
                >
                  Clear Saved Cache
                </Button>
                <span className="text-[11px] text-[rgba(0,0,0,0.52)]">
                  Open tabs, rulers, and layer styles auto-save locally
                </span>
              </div>
            </div>
          )}

          {preferencesPane === 'Appearance' && (
            <div className="osx-form-grid">
              <FormColonLabel>Canvas background:</FormColonLabel>
              <RadioGroup
                value={canvasTheme}
                onValueChange={(v) => setCanvasTheme(v as 'dark' | 'light')}
                aria-label="Canvas background"
              >
                <label className="inline-flex items-center gap-1.5 text-[13px]">
                  <RadioGroupItem value="dark" data-testid="prefs-canvas-dark" />
                  <span>Dark silicon</span>
                </label>
                <label className="inline-flex items-center gap-1.5 text-[13px]">
                  <RadioGroupItem value="light" data-testid="prefs-canvas-light" />
                  <span>Light paper</span>
                </label>
              </RadioGroup>

              <FormColonLabel>PDK color preset:</FormColonLabel>
              <Select
                value={techPreset}
                onValueChange={(v) => applyTechPreset(v as TechPresetName)}
              >
                <SelectTrigger className="w-[190px]">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="auto">Auto (Standard EDA)</SelectItem>
                  <SelectItem value="sky130">SkyWater SKY130</SelectItem>
                  <SelectItem value="asap7">ASAP7 FinFET</SelectItem>
                  <SelectItem value="freepdk45">FreePDK45</SelectItem>
                </SelectContent>
              </Select>
            </div>
          )}

          {preferencesPane === 'Snapping' && (
            <div className="osx-form-grid">
              <FormColonLabel>Geometry snapping:</FormColonLabel>
              <label className="inline-flex items-center gap-2 text-[13px]">
                <Checkbox
                  checked={snapOptions.enabled}
                  onCheckedChange={(v) =>
                    setSnapOptions((prev) => ({ ...prev, enabled: Boolean(v) }))
                  }
                />
                <span>Enable precision measurement snapping</span>
              </label>

              <FormColonLabel>Snap targets:</FormColonLabel>
              <label className="inline-flex items-center gap-2 text-[13px]">
                <Checkbox
                  disabled={!snapOptions.enabled}
                  checked={snapOptions.vertex}
                  onCheckedChange={(v) =>
                    setSnapOptions((prev) => ({ ...prev, vertex: Boolean(v) }))
                  }
                />
                <span>Snap to corners and vertices</span>
              </label>

              <span />
              <label className="inline-flex items-center gap-2 text-[13px]">
                <Checkbox
                  disabled={!snapOptions.enabled}
                  checked={snapOptions.pinCenter}
                  onCheckedChange={(v) =>
                    setSnapOptions((prev) => ({ ...prev, pinCenter: Boolean(v) }))
                  }
                />
                <span>Snap to pin centers</span>
              </label>

              <span />
              <label className="inline-flex items-center gap-2 text-[13px]">
                <Checkbox
                  disabled={!snapOptions.enabled}
                  checked={snapOptions.edge}
                  onCheckedChange={(v) =>
                    setSnapOptions((prev) => ({ ...prev, edge: Boolean(v) }))
                  }
                />
                <span>Snap to polygon edges</span>
              </label>

              <FormColonLabel>Constraint:</FormColonLabel>
              <label className="inline-flex items-center gap-2 text-[13px]">
                <Checkbox
                  checked={snapOptions.ortho}
                  onCheckedChange={(v) =>
                    setSnapOptions((prev) => ({ ...prev, ortho: Boolean(v) }))
                  }
                />
                <span>Lock rulers to orthogonal 90° angles</span>
              </label>
            </div>
          )}

          <div className="flex justify-end pt-1">
            <Popover>
              <PopoverTrigger asChild>
                <Button variant="help" size="help" aria-label="Help for preferences">
                  ?
                </Button>
              </PopoverTrigger>
              <PopoverContent align="end" className="w-64 text-[11px] leading-[15px]">
                Changes take effect immediately across the active workspace. Close this dialog when
                finished.
              </PopoverContent>
            </Popover>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
};

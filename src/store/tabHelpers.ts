// SPDX-License-Identifier: MIT

import type {
  DrcViolation,
  LayerStyle,
  LoadedDefFile,
  LoadedLefFile,
  Measurement,
  TechData,
  TechLayerRule,
  TechPresetName,
  ViewMode,
  VoltageConfig,
} from '@lefdef/core';
import type { CameraState, HitResult } from '@lefdef/renderer';

export type LeftSidebarTab = 'files' | 'explorer' | 'drc' | 'measure';
export type WorkspaceTabKind = 'design' | 'library';

export interface IngestOptions {
  mergeIntoActive?: boolean;
}

export interface WorkspaceTabSession {
  id: string;
  sourceKey?: string;
  explicitTitle?: string;
  title: string;
  kind: WorkspaceTabKind;
  metaLabel: string;
  lefFiles: LoadedLefFile[];
  defFile: LoadedDefFile | null;
  techData: TechData | null;
  techPreset: TechPresetName;
  mode: ViewMode;
  layerStyles: Record<string, LayerStyle>;
  voltageConfig: VoltageConfig;
  drcViolations: DrcViolation[];
  drcOverrides: Record<string, Partial<TechLayerRule>>;
  selectedDrcId: string | null;
  measurements: Measurement[];
  selectedCells: Set<string>;
  selectedLefPins: Set<string>;
  selectedLefObs: Set<string>;
  selectedComponents: Set<string>;
  selectedPins: Set<string>;
  selectedNets: Set<string>;
  inspectedObject: HitResult | null;
  leftTab: LeftSidebarTab;
  camera: CameraState | null;
  openedAt: number;
}

export function deriveTabDescriptor(
  lefFiles: LoadedLefFile[],
  defFile: LoadedDefFile | null,
  explicitTitle?: string,
): { title: string; kind: WorkspaceTabKind; metaLabel: string } {
  if (defFile !== null) {
    const title = explicitTitle || defFile.data.designName || defFile.name.replace(/\.[^.]+$/, '');
    const compCount = defFile.data.components.length;
    const metaLabel =
      compCount >= 1000
        ? `${(compCount / 1000).toFixed(compCount % 1000 === 0 ? 0 : 1)}k comps`
        : `${compCount} ${compCount === 1 ? 'comp' : 'comps'}`;
    return {
      title,
      kind: 'design',
      metaLabel,
    };
  }

  const firstName = lefFiles[0]?.name ?? 'Library';
  const firstStem = firstName.replace(/\.[^.]+$/, '');
  const title =
    explicitTitle || (lefFiles.length <= 1 ? firstName : `${firstStem} +${lefFiles.length - 1}`);
  const macroCount = lefFiles.reduce((acc, f) => acc + f.data.macros.length, 0);
  const metaLabel = `${macroCount} ${macroCount === 1 ? 'macro' : 'macros'}`;
  return {
    title,
    kind: 'library',
    metaLabel,
  };
}

export function shouldOpenInNewTab(params: {
  activeTabId: string | null;
  activeSourceKey?: string;
  activeHasDef: boolean;
  activeLefCount: number;
  incomingHasDef: boolean;
  incomingLefCount: number;
  mergeIntoActive?: boolean;
}): boolean {
  const {
    activeTabId,
    activeSourceKey,
    activeHasDef,
    activeLefCount,
    incomingHasDef,
    incomingLefCount,
    mergeIntoActive,
  } = params;

  if (mergeIntoActive && activeTabId !== null) {
    return false;
  }
  if (!incomingHasDef && incomingLefCount === 0 && activeTabId !== null) {
    return false;
  }
  if (activeTabId === null) {
    return true;
  }
  if (activeSourceKey?.startsWith('sample:')) {
    return true;
  }
  if (incomingHasDef) {
    return true;
  }
  if (incomingLefCount > 0) {
    if (activeHasDef && activeLefCount === 0) {
      return false;
    }
    return true;
  }
  return false;
}

export function pushRecentlyClosed(
  list: WorkspaceTabSession[],
  closed: WorkspaceTabSession | WorkspaceTabSession[],
  maxItems = 8,
): WorkspaceTabSession[] {
  const incoming = Array.isArray(closed) ? closed : [closed];
  const merged = [...incoming, ...list];
  const seen = new Set<string>();
  const result: WorkspaceTabSession[] = [];
  for (const item of merged) {
    const key = item.sourceKey ?? item.id;
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(item);
    if (result.length >= maxItems) break;
  }
  return result;
}

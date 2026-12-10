// SPDX-License-Identifier: MIT

import type { LefData, TechData, TechLayerRule } from '@lefdef/core';

/**
 * Sensible fallback routing design rules (in microns) for common foundry/academic
 * metal stacks (`M1`..`M8` and `met1`..`met5`) when no explicit LEF/Tech rule is present.
 */
export const DEFAULT_FALLBACK_LAYER_RULES: Record<string, TechLayerRule> = {
  M1: {
    name: 'M1',
    type: 'ROUTING',
    direction: 'HORIZONTAL',
    width: 0.07,
    minWidth: 0.07,
    spacing: 0.07,
    area: 0.02,
    spacingRules: [],
  },
  M2: {
    name: 'M2',
    type: 'ROUTING',
    direction: 'VERTICAL',
    width: 0.07,
    minWidth: 0.07,
    spacing: 0.07,
    area: 0.02,
    spacingRules: [],
  },
  M3: {
    name: 'M3',
    type: 'ROUTING',
    direction: 'HORIZONTAL',
    width: 0.07,
    minWidth: 0.07,
    spacing: 0.07,
    area: 0.02,
    spacingRules: [],
  },
  M4: {
    name: 'M4',
    type: 'ROUTING',
    direction: 'VERTICAL',
    width: 0.14,
    minWidth: 0.14,
    spacing: 0.14,
    area: 0.05,
    spacingRules: [],
  },
  M5: {
    name: 'M5',
    type: 'ROUTING',
    direction: 'HORIZONTAL',
    width: 0.14,
    minWidth: 0.14,
    spacing: 0.14,
    area: 0.05,
    spacingRules: [],
  },
  M6: {
    name: 'M6',
    type: 'ROUTING',
    direction: 'VERTICAL',
    width: 0.28,
    minWidth: 0.28,
    spacing: 0.28,
    area: 0.15,
    spacingRules: [],
  },
  M7: {
    name: 'M7',
    type: 'ROUTING',
    direction: 'HORIZONTAL',
    width: 0.4,
    minWidth: 0.4,
    spacing: 0.4,
    area: 0.3,
    spacingRules: [],
  },
  M8: {
    name: 'M8',
    type: 'ROUTING',
    direction: 'VERTICAL',
    width: 0.4,
    minWidth: 0.4,
    spacing: 0.4,
    area: 0.3,
    spacingRules: [],
  },
  met1: {
    name: 'met1',
    type: 'ROUTING',
    direction: 'HORIZONTAL',
    width: 0.14,
    minWidth: 0.14,
    spacing: 0.14,
    area: 0.083,
    spacingRules: [],
  },
  met2: {
    name: 'met2',
    type: 'ROUTING',
    direction: 'VERTICAL',
    width: 0.14,
    minWidth: 0.14,
    spacing: 0.14,
    area: 0.0676,
    spacingRules: [],
  },
  met3: {
    name: 'met3',
    type: 'ROUTING',
    direction: 'HORIZONTAL',
    width: 0.3,
    minWidth: 0.3,
    spacing: 0.3,
    area: 0.24,
    spacingRules: [],
  },
  met4: {
    name: 'met4',
    type: 'ROUTING',
    direction: 'VERTICAL',
    width: 0.3,
    minWidth: 0.3,
    spacing: 0.3,
    area: 0.24,
    spacingRules: [],
  },
  met5: {
    name: 'met5',
    type: 'ROUTING',
    direction: 'HORIZONTAL',
    width: 1.6,
    minWidth: 1.6,
    spacing: 1.6,
    area: 4.0,
    spacingRules: [],
  },
};

function cloneLayerRule(rule: TechLayerRule): TechLayerRule {
  return {
    ...rule,
    spacingRules: rule.spacingRules ? rule.spacingRules.map((s) => ({ ...s })) : [],
  };
}

function mergeDefinedFields(
  base: TechLayerRule | undefined,
  incoming: Partial<TechLayerRule>,
  fallbackName: string,
): TechLayerRule {
  const result: TechLayerRule = base
    ? cloneLayerRule(base)
    : {
        name: incoming.name ?? fallbackName,
        type: incoming.type ?? 'ROUTING',
        spacingRules: [],
      };

  if (incoming.name !== undefined) result.name = incoming.name;
  if (incoming.type !== undefined) result.type = incoming.type;
  if (incoming.direction !== undefined) result.direction = incoming.direction;
  if (incoming.pitchX !== undefined) result.pitchX = incoming.pitchX;
  if (incoming.pitchY !== undefined) result.pitchY = incoming.pitchY;
  if (incoming.offsetX !== undefined) result.offsetX = incoming.offsetX;
  if (incoming.offsetY !== undefined) result.offsetY = incoming.offsetY;
  if (incoming.width !== undefined) result.width = incoming.width;
  if (incoming.minWidth !== undefined) result.minWidth = incoming.minWidth;
  if (incoming.maxWidth !== undefined) result.maxWidth = incoming.maxWidth;
  if (incoming.area !== undefined) result.area = incoming.area;
  if (incoming.spacing !== undefined) result.spacing = incoming.spacing;
  if (incoming.spacingRules !== undefined && incoming.spacingRules.length > 0) {
    result.spacingRules = incoming.spacingRules.map((s) => ({ ...s }));
  }
  if (incoming.resistancePerSq !== undefined) result.resistancePerSq = incoming.resistancePerSq;
  if (incoming.capacitancePerSq !== undefined) result.capacitancePerSq = incoming.capacitancePerSq;
  if (incoming.edgeCapacitance !== undefined) result.edgeCapacitance = incoming.edgeCapacitance;
  if (incoming.thickness !== undefined) result.thickness = incoming.thickness;
  if (incoming.height !== undefined) result.height = incoming.height;
  if (incoming.cutSpacing !== undefined) result.cutSpacing = incoming.cutSpacing;

  return result;
}

function findMatchingKey(deck: Record<string, TechLayerRule>, layerName: string): string | undefined {
  if (layerName in deck) return layerName;
  const upper = layerName.toUpperCase();
  for (const key of Object.keys(deck)) {
    if (key.toUpperCase() === upper) return key;
  }
  return undefined;
}

/**
 * Merge technology layers, LEF layer rules, and user overrides into a single
 * DRC rule deck indexed by layer name.
 */
export function buildRuleDeck(
  lefFiles: LefData[],
  tech?: TechData | null,
  overrides?: Record<string, Partial<TechLayerRule>>,
  includeFallback = false,
): Record<string, TechLayerRule> {
  const deck: Record<string, TechLayerRule> = {};

  if (includeFallback) {
    for (const [key, rule] of Object.entries(DEFAULT_FALLBACK_LAYER_RULES)) {
      deck[key] = cloneLayerRule(rule);
    }
  }

  if (tech?.layers) {
    for (const [key, rule] of Object.entries(tech.layers)) {
      const targetKey = findMatchingKey(deck, rule.name || key) ?? (rule.name || key);
      deck[targetKey] = mergeDefinedFields(deck[targetKey], rule, targetKey);
    }
  }

  for (const lef of lefFiles) {
    for (const layer of lef.layers) {
      const targetKey = findMatchingKey(deck, layer.name) ?? layer.name;
      deck[targetKey] = mergeDefinedFields(deck[targetKey], layer, targetKey);
    }
  }

  if (overrides) {
    for (const [key, override] of Object.entries(overrides)) {
      const targetKey = findMatchingKey(deck, override.name ?? key) ?? (override.name ?? key);
      deck[targetKey] = mergeDefinedFields(deck[targetKey], override, targetKey);
    }
  }

  return deck;
}

/**
 * Look up a layer rule by exact name, case-insensitive name, or optional
 * `DEFAULT_FALLBACK_LAYER_RULES` alias (`METAL1` -> `M1`, `MET1` -> `met1`, etc.).
 */
export function resolveLayerRule(
  ruleDeck: Record<string, TechLayerRule>,
  layerName: string,
  useFallback = false,
): TechLayerRule | undefined {
  const key = findMatchingKey(ruleDeck, layerName);
  if (key) return ruleDeck[key];

  if (!useFallback) return undefined;

  const fallbackKey = findMatchingKey(DEFAULT_FALLBACK_LAYER_RULES, layerName);
  if (fallbackKey) return DEFAULT_FALLBACK_LAYER_RULES[fallbackKey];

  const upper = layerName.toUpperCase();
  const metalMatch = upper.match(/^(?:METAL|MET|M)(\d+)$/);
  if (metalMatch) {
    const idx = metalMatch[1];
    return (
      DEFAULT_FALLBACK_LAYER_RULES[`M${idx}`] ??
      DEFAULT_FALLBACK_LAYER_RULES[`met${idx}`]
    );
  }

  return undefined;
}

// SPDX-License-Identifier: MIT

import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs));
}

export function formatCompactCount(n: number): string {
  if (n <= 999) return String(n);
  if (n < 10_000) return `${(n / 1000).toFixed(1).replace(/\.0$/, '')}k`;
  if (n < 100_000) return `${Math.round(n / 1000)}k`;
  return '99k+';
}

export function isMacPlatform(): boolean {
  if (typeof navigator === 'undefined') return true;
  return /Mac|iPhone|iPad|iPod/.test(navigator.platform || navigator.userAgent);
}

export interface ShortcutSpec {
  ctrl?: boolean;
  alt?: boolean;
  shift?: boolean;
  meta?: boolean;
  key: string;
}

/**
 * Formats keyboard modifiers in strict OS X Yosemite HIG order:
 * Control (⌃) -> Option (⌥) -> Shift (⇧) -> Command (⌘)
 */
export function formatShortcut(spec: ShortcutSpec, forceSymbols = false): string {
  const useMacSymbols = forceSymbols || isMacPlatform();
  const key = spec.key.length === 1 ? spec.key.toUpperCase() : spec.key;
  if (useMacSymbols) {
    let prefix = '';
    if (spec.ctrl) prefix += '⌃';
    if (spec.alt) prefix += '⌥';
    if (spec.shift) prefix += '⇧';
    if (spec.meta) prefix += '⌘';
    return `${prefix}${key}`;
  }

  const parts: string[] = [];
  if (spec.meta) parts.push('Ctrl');
  if (spec.ctrl) parts.push('Ctrl');
  if (spec.alt) parts.push('Alt');
  if (spec.shift) parts.push('Shift');
  parts.push(key);
  return parts.join('+');
}

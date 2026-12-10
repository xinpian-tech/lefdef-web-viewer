// SPDX-License-Identifier: MIT

import { isMacPlatform } from '@/lib/utils';

export function isModShortcut(
  e: KeyboardEvent,
  key: string,
  opts: { shift?: boolean; alt?: boolean } = {},
): boolean {
  if (e.isComposing || e.keyCode === 229) return false;
  const wantShift = Boolean(opts.shift);
  const wantAlt = Boolean(opts.alt);
  const mod = isMacPlatform() ? e.metaKey && !e.ctrlKey : e.ctrlKey && !e.metaKey;
  return (
    mod &&
    e.shiftKey === wantShift &&
    e.altKey === wantAlt &&
    e.key.toLowerCase() === key.toLowerCase()
  );
}

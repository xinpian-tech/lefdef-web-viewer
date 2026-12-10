// SPDX-License-Identifier: MIT

import React from 'react';
import { Check } from 'lucide-react';
import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@/components/ui/command';
import { useCommandRegistry } from '@/commands/useCommandRegistry';
import { useViewerStore } from '@/store/useViewerStore';

export interface CommandPaletteProps {
  onOpenFiles: () => void;
}

export const CommandPalette: React.FC<CommandPaletteProps> = ({ onOpenFiles }) => {
  const { showCommandPalette, setShowCommandPalette } = useViewerStore();
  const { commands } = useCommandRegistry(onOpenFiles);

  const grouped = React.useMemo(() => {
    const groups = new Map<string, typeof commands>();
    for (const cmd of commands) {
      const section = cmd.breadcrumb.split(' › ')[0] || 'Commands';
      const arr = groups.get(section) ?? [];
      arr.push(cmd);
      groups.set(section, arr);
    }
    return [...groups.entries()];
  }, [commands]);

  return (
    <CommandDialog open={showCommandPalette} onOpenChange={setShowCommandPalette}>
      <CommandInput placeholder="Search menus and layout commands…" />
      <CommandList>
        <CommandEmpty>No matching commands found.</CommandEmpty>
        {grouped.map(([section, items]) => (
          <CommandGroup key={section} heading={section}>
            {items.map((cmd) => (
              <CommandItem
                key={cmd.id}
                value={`${cmd.breadcrumb} ${cmd.label}`}
                disabled={cmd.disabled}
                onSelect={() => {
                  if (cmd.disabled) return;
                  setShowCommandPalette(false);
                  void cmd.run();
                }}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span className="w-3.5 shrink-0 inline-flex items-center justify-center">
                    {cmd.checked && <Check className="w-3 h-3" strokeWidth={2.5} />}
                  </span>
                  <span className="truncate">{cmd.label}</span>
                  <span className="text-[11px] opacity-55 truncate hidden sm:inline">
                    {cmd.disabled && cmd.disabledReason ? cmd.disabledReason : cmd.breadcrumb}
                  </span>
                </div>
                {cmd.shortcut && (
                  <span className="ml-4 text-[11px] opacity-70 shrink-0 tabular-nums">
                    {cmd.shortcut}
                  </span>
                )}
              </CommandItem>
            ))}
          </CommandGroup>
        ))}
      </CommandList>
    </CommandDialog>
  );
};

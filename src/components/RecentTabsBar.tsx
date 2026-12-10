// SPDX-License-Identifier: MIT

import React from 'react';
import { ChevronDown, Cpu, History, Layers, Plus, X } from 'lucide-react';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { formatCompactCount } from '@/lib/utils';
import { deriveTabDescriptor } from '@/store/tabHelpers';
import { useViewerStore } from '@/store/useViewerStore';

/**
 * Full-width Document Tab Bar positioned directly below TopToolbar for switching
 * between recently opened DEF designs, LEF libraries, and the Dashboard.
 */
export const RecentTabsBar: React.FC = () => {
  const {
    workspaceTabs,
    activeTabId,
    recentlyClosedTabs,
    lefFiles,
    defFile,
    drcViolations,
    switchWorkspaceTab,
    closeWorkspaceTab,
    openDashboardTab,
    reopenClosedTab,
    closeWorkspace,
  } = useViewerStore();

  if (workspaceTabs.length === 0 && recentlyClosedTabs.length === 0) {
    return null;
  }

  return (
    <div
      data-testid="recent-tabs-bar"
      className="hig-tabbar shrink-0 flex items-stretch justify-between select-none z-25"
    >
      {/* Open Design & Library Tab Strip */}
      <div
        role="tablist"
        aria-label="Recent open designs and libraries"
        className="flex-1 flex items-stretch min-w-0 overflow-x-auto no-scrollbar"
      >
        {workspaceTabs.map((tab) => {
          const isActive = tab.id === activeTabId;
          const liveDesc = isActive
            ? deriveTabDescriptor(lefFiles, defFile, tab.explicitTitle)
            : { title: tab.title, kind: tab.kind, metaLabel: tab.metaLabel };
          const drcCount = isActive ? drcViolations.length : tab.drcViolations.length;
          const Icon = liveDesc.kind === 'design' ? Layers : Cpu;

          return (
            <div
              key={tab.id}
              role="tab"
              tabIndex={0}
              aria-selected={isActive}
              data-active={isActive}
              data-testid={`workspace-tab-${tab.id}`}
              data-tab-kind={liveDesc.kind}
              title={`${liveDesc.title} (${liveDesc.kind === 'design' ? 'DEF Design' : 'LEF Library'} · ${liveDesc.metaLabel})`}
              onClick={() => switchWorkspaceTab(tab.id)}
              onAuxClick={(e) => {
                if (e.button === 1) {
                  e.preventDefault();
                  closeWorkspaceTab(tab.id);
                }
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  switchWorkspaceTab(tab.id);
                }
              }}
              className="hig-tab group relative flex items-center gap-1.5 px-2.5 min-w-[136px] max-w-[240px] flex-1 basis-[180px] outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#0A64FF]/50"
            >
              <Icon
                className={`w-3 h-3 shrink-0 ${isActive ? 'text-[rgba(0,0,0,0.80)]' : 'opacity-70'}`}
                strokeWidth={1.75}
              />
              <span className="text-[11.5px] font-medium truncate flex-1 min-w-0">
                {liveDesc.title}
              </span>
              <span className="text-[10px] font-mono tabular-nums text-[rgba(0,0,0,0.46)] shrink-0">
                {liveDesc.metaLabel}
              </span>
              {drcCount > 0 && (
                <span
                  title={`${drcCount.toLocaleString()} DRC violations`}
                  className="px-1 h-[13px] leading-[13px] rounded-full bg-[#D93025] text-white text-[9.5px] font-semibold tabular-nums shrink-0"
                >
                  {formatCompactCount(drcCount)}
                </span>
              )}
              <button
                type="button"
                data-testid={`close-tab-${tab.id}`}
                aria-label={`Close ${liveDesc.title}`}
                onClick={(e) => {
                  e.stopPropagation();
                  closeWorkspaceTab(tab.id);
                }}
                className="w-4 h-4 rounded-[3px] inline-flex items-center justify-center text-[rgba(0,0,0,0.45)] opacity-70 group-hover:opacity-100 hover:bg-black/10 hover:text-black shrink-0"
              >
                <X className="w-3 h-3" />
              </button>
            </div>
          );
        })}

        {/* Open Dashboard / New Tab Button */}
        <Tooltip>
          <TooltipTrigger asChild>
            <button
              type="button"
              data-testid="tabbar-add-btn"
              aria-label="Open dashboard to load another design or library"
              aria-pressed={activeTabId === null}
              data-active={activeTabId === null}
              onClick={openDashboardTab}
              className={`h-full px-2.5 inline-flex items-center gap-1 border-r border-black/12 text-[11px] shrink-0 transition-colors ${
                activeTabId === null
                  ? 'bg-white/90 text-[rgba(0,0,0,0.88)] shadow-[inset_0_2px_0_var(--hig-accent)] font-medium'
                  : 'text-[rgba(0,0,0,0.68)] hover:bg-white/35 hover:text-[rgba(0,0,0,0.88)]'
              }`}
            >
              <Plus className="w-3.5 h-3.5" />
              {workspaceTabs.length === 0 && <span>Dashboard</span>}
            </button>
          </TooltipTrigger>
          <TooltipContent>Open dashboard to load another design or library</TooltipContent>
        </Tooltip>
      </div>

      {/* Trailing Recent & Quick Switch Menu */}
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            data-testid="tabbar-recent-btn"
            aria-label="Switch recent designs and libraries"
            className="h-full px-2.5 inline-flex items-center gap-1 border-l border-black/12 text-[11px] text-[rgba(0,0,0,0.72)] hover:bg-white/40 shrink-0"
          >
            <History className="w-3 h-3 opacity-75" />
            <span className="hidden sm:inline">Recent</span>
            <span className="text-[10px] font-mono tabular-nums text-[rgba(0,0,0,0.50)]">
              {workspaceTabs.length + recentlyClosedTabs.length}
            </span>
            <ChevronDown className="w-3 h-3 opacity-65" />
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-72">
          {workspaceTabs.length > 0 && (
            <>
              <DropdownMenuLabel>Open Designs &amp; Libraries</DropdownMenuLabel>
              {workspaceTabs.map((tab) => {
                const isActive = tab.id === activeTabId;
                const liveDesc = isActive
                  ? deriveTabDescriptor(lefFiles, defFile, tab.explicitTitle)
                  : { title: tab.title, kind: tab.kind, metaLabel: tab.metaLabel };
                const Icon = liveDesc.kind === 'design' ? Layers : Cpu;
                return (
                  <DropdownMenuItem
                    key={tab.id}
                    className="pl-2.5 flex items-center justify-between gap-2"
                    onClick={() => switchWorkspaceTab(tab.id)}
                  >
                    <div className="flex items-center gap-1.5 min-w-0">
                      <Icon className="w-3.5 h-3.5 shrink-0 opacity-75" />
                      <span className={`truncate ${isActive ? 'font-semibold' : ''}`}>
                        {liveDesc.title}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <span className="text-[10px] font-mono tabular-nums opacity-65">
                        {liveDesc.kind === 'design' ? 'DEF' : 'LEF'} · {liveDesc.metaLabel}
                      </span>
                      {isActive && (
                        <span
                          aria-hidden="true"
                          className="w-1.5 h-1.5 rounded-full bg-[#0A64FF]"
                        />
                      )}
                    </div>
                  </DropdownMenuItem>
                );
              })}
            </>
          )}

          {recentlyClosedTabs.length > 0 && (
            <>
              {workspaceTabs.length > 0 && <DropdownMenuSeparator />}
              <DropdownMenuLabel>Recently Closed</DropdownMenuLabel>
              {recentlyClosedTabs.map((tab) => {
                const Icon = tab.kind === 'design' ? Layers : Cpu;
                return (
                  <DropdownMenuItem
                    key={tab.id}
                    data-testid={`reopen-tab-${tab.id}`}
                    className="pl-2.5 flex items-center justify-between gap-2"
                    onClick={() => reopenClosedTab(tab.id)}
                  >
                    <div className="flex items-center gap-1.5 min-w-0">
                      <Icon className="w-3.5 h-3.5 shrink-0 opacity-65" />
                      <span className="truncate">{tab.title}</span>
                    </div>
                    <span className="text-[10px] font-mono tabular-nums opacity-60 shrink-0">
                      {tab.kind === 'design' ? 'DEF' : 'LEF'} · {tab.metaLabel}
                    </span>
                  </DropdownMenuItem>
                );
              })}
            </>
          )}

          <DropdownMenuSeparator />
          <DropdownMenuItem className="pl-3" onClick={openDashboardTab}>
            Open Dashboard…
          </DropdownMenuItem>
          <DropdownMenuItem
            className="pl-3 text-[#B91C1C]"
            disabled={workspaceTabs.length === 0}
            onClick={closeWorkspace}
          >
            Close All Open Tabs
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
};

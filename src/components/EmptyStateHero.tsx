// SPDX-License-Identifier: MIT

import React, { useRef } from 'react';
import { Cpu, Layers, ShieldAlert } from 'lucide-react';
import { AppIcon } from '@/components/icons/AppIcon';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { SAMPLE_SUITES } from '@/samples/sampleDesigns';
import { useViewerStore } from '@/store/useViewerStore';

export const EmptyStateHero: React.FC = () => {
  const { ingestBrowserFiles, loadSampleSuite, loadLargeBenchmark } = useViewerStore();
  const fileInputRef = useRef<HTMLInputElement>(null);

  return (
    <div
      data-testid="empty-state-hero"
      className="h-full w-full flex items-center justify-center p-6 overflow-y-auto bg-[#F8F8F8]"
    >
      <div className="max-w-3xl w-full flex flex-col gap-5">
        {/* Document Drop Area */}
        <div
          onDragOver={(e) => {
            e.preventDefault();
            e.currentTarget.setAttribute('data-drop-active', 'true');
          }}
          onDragLeave={(e) => {
            e.currentTarget.removeAttribute('data-drop-active');
          }}
          onDrop={(e) => {
            e.currentTarget.removeAttribute('data-drop-active');
          }}
          className="osx-drop-ring rounded-[6px] border border-[rgba(0,0,0,0.14)] bg-white shadow-[0_1px_2px_rgba(0,0,0,0.04)] p-7 text-center flex flex-col items-center"
        >
          <input
            ref={fileInputRef}
            type="file"
            multiple
            accept=".lef,.tlef,.def,.lyp,.tf,.layermap,.json,.rpt,.lyrdb,.drc"
            className="hidden"
            onChange={(e) => {
              if (e.target.files) {
                void ingestBrowserFiles(e.target.files);
                e.target.value = '';
              }
            }}
          />

          <AppIcon size={64} className="mb-3" />

          <h1 className="text-[15px] font-semibold text-[rgba(0,0,0,0.85)] tracking-[-0.01em]">
            Drop LEF, DEF, Technology, or DRC Files Here
          </h1>
          <p className="text-[11px] leading-[15px] text-[rgba(0,0,0,0.58)] mt-1 max-w-lg">
            Files are parsed locally in your browser using a background worker without uploading data
            to any server.
          </p>

          <div className="flex flex-wrap items-center justify-center gap-1.5 mt-3.5">
            {['.lef / .tlef', '.def', '.lyp (KLayout)', '.tf / .layermap', '.rpt / .lyrdb'].map(
              (ext) => (
                <span
                  key={ext}
                  className="px-2 py-0.5 rounded-[3px] text-[10px] font-mono bg-[#F2F2F2] text-[rgba(0,0,0,0.72)] border border-[rgba(0,0,0,0.12)]"
                >
                  {ext}
                </span>
              ),
            )}
          </div>

          <div className="mt-4 flex items-center justify-center gap-3">
            <Button
              variant="default"
              size="regular"
              onClick={() => fileInputRef.current?.click()}
            >
              Open Files…
            </Button>
          </div>
        </div>

        {/* Quick-Start Sample Designs */}
        <div className="flex flex-col gap-2.5">
          <div className="flex items-center justify-between">
            <h2 className="text-[11px] font-semibold text-[rgba(0,0,0,0.62)] uppercase tracking-[0.03em]">
              Sample Designs
            </h2>
            <Button
              variant="secondary"
              size="small"
              data-testid="load-25k-benchmark-btn"
              onClick={() => void loadLargeBenchmark(25000)}
            >
              25k-Cell Benchmark
            </Button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {SAMPLE_SUITES.map((suite) => {
              const Icon =
                suite.id === 'drc_showcase'
                  ? ShieldAlert
                  : suite.id === 'mixed_signal_soc'
                    ? Layers
                    : Cpu;
              return (
                <button
                  key={suite.id}
                  type="button"
                  data-testid={`sample-${suite.id}`}
                  onClick={() => void loadSampleSuite(suite.id)}
                  className="text-left rounded-[5px] bg-white hover:bg-[#F5F8FF] border border-[rgba(0,0,0,0.14)] hover:border-[#0A64FF]/60 p-3.5 transition-colors flex flex-col gap-1.5 shadow-[0_1px_1px_rgba(0,0,0,0.03)] focus-visible:outline-none focus-visible:shadow-[0_0_0_3px_var(--hig-focus-ring)]"
                >
                  <div className="flex items-center gap-1.5 text-[13px] font-semibold text-[rgba(0,0,0,0.85)]">
                    <Icon className="w-4 h-4 text-[#0A64FF] shrink-0" />
                    <span className="truncate">{suite.name}</span>
                  </div>
                  <p className="text-[11px] leading-[15px] text-[rgba(0,0,0,0.58)] flex-1">
                    {suite.description}
                  </p>
                  <div className="flex flex-wrap gap-1 pt-1">
                    {suite.tags.map((tag) => (
                      <Badge key={tag} variant="neutral" className="font-mono">
                        {tag}
                      </Badge>
                    ))}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};

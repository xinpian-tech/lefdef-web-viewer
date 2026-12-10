// SPDX-License-Identifier: MIT

import React, { useRef } from 'react';
import {
  Cpu,
  FileUp,
  FolderOpen,
  Gauge,
  Layers,
  ShieldAlert,
  Sparkles,
} from 'lucide-react';
import { SAMPLE_SUITES } from '../samples/sampleDesigns';
import { useViewerStore } from '../store/useViewerStore';

export const EmptyStateHero: React.FC = () => {
  const { ingestBrowserFiles, loadSampleSuite, loadLargeBenchmark } = useViewerStore();
  const fileInputRef = useRef<HTMLInputElement>(null);

  return (
    <div
      data-testid="empty-state-hero"
      className="h-full w-full flex items-center justify-center p-6 overflow-y-auto bg-[radial-gradient(circle_at_top,_rgba(34,211,238,0.08),_transparent_55%),_linear-gradient(180deg,_#020617_0%,_#090d1a_100%)]"
    >
      <div className="max-w-3xl w-full flex flex-col gap-6">
        {/* Drop Card */}
        <div
          onClick={() => fileInputRef.current?.click()}
          className="group cursor-pointer rounded-2xl border-2 border-dashed border-slate-700/80 hover:border-cyan-400/70 bg-slate-900/60 hover:bg-slate-900/85 transition-all p-8 text-center shadow-xl"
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
          <div className="mx-auto w-14 h-14 rounded-2xl bg-cyan-500/10 border border-cyan-500/30 flex items-center justify-center text-cyan-300 group-hover:scale-105 transition-transform mb-4">
            <FileUp className="w-7 h-7" />
          </div>
          <h1 className="text-xl font-semibold text-slate-100 tracking-tight">
            Drag &amp; Drop LEF, DEF, Tech, or DRC Files Here
          </h1>
          <p className="text-sm text-slate-400 mt-1.5 max-w-xl mx-auto">
            100% client-side static EDA studio — parse multi-LEF libraries, DEF 5.8 routed designs,
            KLayout <code className="text-cyan-300">.lyp</code> / <code className="text-cyan-300">.tf</code>{' '}
            tech files, and DRC reports directly in your browser.
          </p>

          <div className="flex flex-wrap items-center justify-center gap-2 mt-4">
            {[
              '.lef / .tlef',
              '.def',
              '.lyp (KLayout)',
              '.tf / .layermap',
              '.rpt / .lyrdb (DRC)',
            ].map((ext) => (
              <span
                key={ext}
                className="px-2.5 py-1 rounded-md text-[11px] font-mono bg-slate-950/80 text-slate-300 border border-slate-800"
              >
                {ext}
              </span>
            ))}
          </div>

          <div className="mt-5">
            <span className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-medium text-xs shadow-lg shadow-cyan-500/20 transition-colors">
              <FolderOpen className="w-4 h-4" />
              Browse Local Files
            </span>
          </div>
        </div>

        {/* Sample Suites */}
        <div className="flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-cyan-400" />
              Quick Start Sample Designs
            </h2>
            <button
              type="button"
              data-testid="load-25k-benchmark-btn"
              onClick={() => void loadLargeBenchmark(25000)}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 border border-amber-500/30 transition-colors cursor-pointer"
            >
              <Gauge className="w-3.5 h-3.5" />
              25k-Cell Stress Benchmark
            </button>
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
                  className="text-left rounded-xl bg-slate-900/75 hover:bg-slate-800/80 border border-slate-800 hover:border-cyan-500/40 p-4 transition-all cursor-pointer flex flex-col gap-2"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-100 flex items-center gap-1.5">
                      <Icon className="w-4 h-4 text-cyan-400 shrink-0" />
                      {suite.name}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-400 leading-relaxed flex-1">
                    {suite.description}
                  </p>
                  <div className="flex flex-wrap gap-1 pt-1">
                    {suite.tags.map((tag) => (
                      <span
                        key={tag}
                        className="px-1.5 py-0.5 rounded bg-slate-950/70 text-[10px] font-mono text-slate-400 border border-slate-800/80"
                      >
                        {tag}
                      </span>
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

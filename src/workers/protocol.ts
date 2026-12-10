// SPDX-License-Identifier: MIT

import type {
  DefData,
  DrcRuleType,
  DrcViolation,
  LefData,
  LoadedDefFile,
  LoadedLefFile,
  TechData,
  TechLayerRule,
} from '@lefdef/core';

export interface WorkerInputFile {
  name: string;
  content: string;
  byteSize: number;
}

export type ParseStage =
  | 'detect'
  | 'parse-lef'
  | 'parse-def'
  | 'parse-tech'
  | 'parse-drc'
  | 'merge-tech'
  | 'done';

export interface WorkerProgressEvent {
  id: string;
  type: 'progress';
  stage: ParseStage;
  fileName: string;
  current: number;
  total: number;
  percent: number;
}

export interface SkippedWorkerFile {
  name: string;
  format: string;
  reason: string;
}

export interface ParseFilesResult {
  lefFiles: LoadedLefFile[];
  defFiles: LoadedDefFile[];
  tech: TechData | null;
  drcViolations: DrcViolation[];
  warnings: string[];
  skippedFiles: SkippedWorkerFile[];
}

export interface RunDrcOptions {
  lefFiles: LefData[];
  def?: DefData | null;
  tech?: TechData | null;
  ruleOverrides?: Record<string, Partial<TechLayerRule>>;
  enabledRules?: Partial<Record<DrcRuleType, boolean>>;
  useFallbackRules?: boolean;
  maxViolations?: number;
}

export type WorkerRequest =
  | {
      id: string;
      type: 'parse-files';
      files: WorkerInputFile[];
    }
  | {
      id: string;
      type: 'run-drc';
      payload: RunDrcOptions;
    };

export type WorkerResponse =
  | WorkerProgressEvent
  | {
      id: string;
      type: 'result';
      action: 'parse-files';
      result: ParseFilesResult;
    }
  | {
      id: string;
      type: 'result';
      action: 'run-drc';
      result: DrcViolation[];
    }
  | {
      id: string;
      type: 'error';
      error: string;
    };

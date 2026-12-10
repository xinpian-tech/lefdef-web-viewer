// SPDX-License-Identifier: MIT

import type {
  DrcViolation,
  LoadedDefFile,
  LoadedLefFile,
  TechData,
} from '@lefdef/core';
import {
  detectFileFormat,
  extractTechFromLef,
  mergeTechData,
  parseDef,
  parseDrcReport,
  parseKLayoutLyp,
  parseLayerMap,
  parseLef,
  parseTechFileTf,
  parseTechJson,
} from '@lefdef/parser';
import { runDrc } from '@lefdef/drc';
import type {
  ParseFilesResult,
  ParseStage,
  RunDrcOptions,
  SkippedWorkerFile,
  WorkerInputFile,
  WorkerProgressEvent,
} from './protocol';

type DetectedFormat = ReturnType<typeof detectFileFormat>;

interface ClassifiedFile {
  file: WorkerInputFile;
  format: DetectedFormat;
}

/**
 * Compute a deterministic 64-bit dual-lane FNV-1a hex digest for fast LEF/DEF
 * deduplication off the main thread.
 */
export function hashContent(content: string): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x84222325;
  for (let i = 0; i < content.length; i++) {
    const code = content.charCodeAt(i);
    h1 ^= code & 0xff;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= (code >>> 8) ^ (code & 0xff);
    h2 = Math.imul(h2, 0x010001b3);
  }
  return (h1 >>> 0).toString(16).padStart(8, '0') + (h2 >>> 0).toString(16).padStart(8, '0');
}

function makeProgress(
  id: string,
  stage: ParseStage,
  fileName: string,
  current: number,
  total: number,
): WorkerProgressEvent {
  const safeTotal = Math.max(1, total);
  const clampedCurrent = Math.min(safeTotal, Math.max(0, current));
  return {
    id,
    type: 'progress',
    stage,
    fileName,
    current: clampedCurrent,
    total: safeTotal,
    percent: Math.round((clampedCurrent / safeTotal) * 100),
  };
}

function parseTechByFormat(format: DetectedFormat, content: string): TechData | null {
  switch (format) {
    case 'lyp':
      return parseKLayoutLyp(content);
    case 'tf':
      return parseTechFileTf(content);
    case 'layermap':
      return parseLayerMap(content);
    case 'tech-json':
      return parseTechJson(content);
    default:
      return null;
  }
}

/**
 * Parse a batch of EDA files (LEF, DEF, tech/layer files, DRC reports),
 * deduplicate by content hash, merge technology data, and report progress.
 */
export function executeParseFiles(
  requestId: string,
  files: WorkerInputFile[],
  onProgress?: (event: WorkerProgressEvent) => void,
): ParseFilesResult {
  const total = Math.max(1, files.length);
  const classified: ClassifiedFile[] = [];

  for (let i = 0; i < files.length; i++) {
    const file = files[i];
    onProgress?.(makeProgress(requestId, 'detect', file.name, i, total * 2));
    classified.push({
      file,
      format: detectFileFormat(file.name, file.content),
    });
  }

  // Process LEFs first so extracted tech serves as base before explicit tech overrides,
  // followed by DEFs, tech files, and external DRC reports.
  const lefBatch = classified.filter((c) => c.format === 'lef');
  const defBatch = classified.filter((c) => c.format === 'def');
  const techBatch = classified.filter(
    (c) =>
      c.format === 'lyp' ||
      c.format === 'tf' ||
      c.format === 'layermap' ||
      c.format === 'tech-json',
  );
  const drcBatch = classified.filter(
    (c) => c.format === 'drc-rpt' || c.format === 'drc-lyrdb' || c.format === 'drc-json',
  );
  const unknownBatch = classified.filter((c) => c.format === 'unknown');

  const lefFiles: LoadedLefFile[] = [];
  const defFiles: LoadedDefFile[] = [];
  const drcViolations: DrcViolation[] = [];
  const warnings: string[] = [];
  const skippedFiles: SkippedWorkerFile[] = [];

  const seenLefHashes = new Set<string>();
  const seenDefHashes = new Set<string>();
  let tech: TechData | null = null;
  let processed = files.length;

  const advance = (stage: ParseStage, fileName: string) => {
    processed += 1;
    onProgress?.(makeProgress(requestId, stage, fileName, processed, total * 2));
  };

  for (const { file } of lefBatch) {
    const hash = hashContent(file.content);
    if (seenLefHashes.has(hash)) {
      warnings.push(`Skipped duplicate LEF file "${file.name}" (hash ${hash}).`);
      skippedFiles.push({
        name: file.name,
        format: 'lef',
        reason: 'Duplicate content hash',
      });
      advance('parse-lef', file.name);
      continue;
    }
    seenLefHashes.add(hash);

    const data = parseLef(file.content);
    lefFiles.push({
      id: `${file.name}:${hash}`,
      name: file.name,
      hash,
      byteSize: file.byteSize,
      data,
    });

    const extracted = extractTechFromLef(data, file.name);
    tech = mergeTechData(tech, extracted);
    advance('parse-lef', file.name);
  }

  for (const { file } of defBatch) {
    const hash = hashContent(file.content);
    if (seenDefHashes.has(hash)) {
      warnings.push(`Skipped duplicate DEF file "${file.name}" (hash ${hash}).`);
      skippedFiles.push({
        name: file.name,
        format: 'def',
        reason: 'Duplicate content hash',
      });
      advance('parse-def', file.name);
      continue;
    }
    seenDefHashes.add(hash);

    const data = parseDef(file.content);
    defFiles.push({
      name: file.name,
      hash,
      byteSize: file.byteSize,
      data,
    });
    advance('parse-def', file.name);
  }

  for (const { file, format } of techBatch) {
    const parsedTech = parseTechByFormat(format, file.content);
    if (parsedTech) {
      tech = mergeTechData(tech, parsedTech);
    }
    advance('parse-tech', file.name);
  }

  for (const { file } of drcBatch) {
    const violations = parseDrcReport(file.content, file.name);
    drcViolations.push(...violations);
    advance('parse-drc', file.name);
  }

  for (const { file, format } of unknownBatch) {
    warnings.push(`Unsupported or unrecognized file format for "${file.name}".`);
    skippedFiles.push({
      name: file.name,
      format,
      reason: 'Unrecognized file format',
    });
    advance('detect', file.name);
  }

  onProgress?.(makeProgress(requestId, 'done', files[files.length - 1]?.name ?? '', total * 2, total * 2));

  return {
    lefFiles,
    defFiles,
    tech,
    drcViolations,
    warnings,
    skippedFiles,
  };
}

/**
 * Execute DRC verification against loaded LEF/DEF/Tech data with progress updates.
 */
export function executeRunDrc(
  requestId: string,
  options: RunDrcOptions,
  onProgress?: (event: WorkerProgressEvent) => void,
): DrcViolation[] {
  const targetName = options.def?.designName ?? 'DRC';
  onProgress?.(makeProgress(requestId, 'parse-drc', targetName, 0, 2));

  const violations = runDrc(options);

  onProgress?.(makeProgress(requestId, 'done', targetName, 2, 2));
  return violations;
}

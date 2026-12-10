// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { generateLargeDesignBenchmark, SAMPLE_SUITES } from '../samples/sampleDesigns';
import {
  hashContent,
  parseFilesInWorker,
  runDrcInWorker,
  type WorkerProgressEvent,
} from './workerClient';

describe('workerClient (Node fallback + end-to-end sample verification)', () => {
  it('computes deterministic hashes for content deduplication', () => {
    const a = hashContent('MACRO INVX1 ; END INVX1');
    const b = hashContent('MACRO INVX1 ; END INVX1');
    const c = hashContent('MACRO INVX2 ; END INVX2');

    expect(a).toHaveLength(16);
    expect(a).toBe(b);
    expect(a).not.toBe(c);
  });

  it('parses all SAMPLE_SUITES via parseFilesInWorker and emits progress events', async () => {
    for (const suite of SAMPLE_SUITES) {
      const progressEvents: WorkerProgressEvent[] = [];
      const result = await parseFilesInWorker(
        suite.files.map((f) => ({
          name: f.name,
          content: f.content,
          byteSize: f.content.length,
        })),
        (evt) => progressEvents.push(evt),
      );

      expect(result.lefFiles).toHaveLength(1);
      expect(result.defFiles).toHaveLength(1);
      expect(result.tech).not.toBeNull();
      expect(result.skippedFiles).toHaveLength(0);
      expect(progressEvents.length).toBeGreaterThan(0);
      expect(progressEvents[progressEvents.length - 1].stage).toBe('done');
      expect(progressEvents[progressEvents.length - 1].percent).toBe(100);
    }
  });

  it('deduplicates identical LEF/DEF files in the same batch', async () => {
    const suite = SAMPLE_SUITES[0];
    const result = await parseFilesInWorker([
      ...suite.files.map((f) => ({ name: f.name, content: f.content, byteSize: f.content.length })),
      ...suite.files.map((f) => ({
        name: `copy_${f.name}`,
        content: f.content,
        byteSize: f.content.length,
      })),
    ]);

    expect(result.lefFiles).toHaveLength(1);
    expect(result.defFiles).toHaveLength(1);
    expect(result.skippedFiles).toHaveLength(2);
    expect(result.warnings).toHaveLength(2);
  });

  it('triggers all 7 intentional DRC rule types on drc_showcase via runDrcInWorker', async () => {
    const suite = SAMPLE_SUITES.find((s) => s.id === 'drc_showcase')!;
    const parsed = await parseFilesInWorker(
      suite.files.map((f) => ({ name: f.name, content: f.content, byteSize: f.content.length })),
    );

    const violations = await runDrcInWorker({
      lefFiles: parsed.lefFiles.map((l) => l.data),
      def: parsed.defFiles[0].data,
      tech: parsed.tech,
    });

    const rulesFound = new Set(violations.map((v) => v.rule));
    for (const expectedRule of [
      'MIN_WIDTH',
      'MIN_SPACING',
      'SHORT',
      'COMPONENT_OVERLAP',
      'OUT_OF_DIE',
      'MISSING_MACRO',
      'UNPLACED_COMPONENT',
    ] as const) {
      expect(rulesFound.has(expectedRule), `Expected DRC rule ${expectedRule}`).toBe(true);
    }
  });

  it('parses the generated 25,000-cell benchmark cleanly via parseFilesInWorker', async () => {
    const files = generateLargeDesignBenchmark(25000);
    const parsed = await parseFilesInWorker(
      files.map((f) => ({ name: f.name, content: f.content, byteSize: f.content.length })),
    );

    expect(parsed.lefFiles).toHaveLength(1);
    expect(parsed.defFiles).toHaveLength(1);
    expect(parsed.defFiles[0].data.components).toHaveLength(25000);
    expect(parsed.defFiles[0].data.nets).toHaveLength(2500);
    expect(parsed.defFiles[0].data.specialNets).toHaveLength(2);
  });
});

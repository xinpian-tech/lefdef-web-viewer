// SPDX-License-Identifier: MIT

import type { DrcViolation } from '@lefdef/core';
import type {
  ParseFilesResult,
  RunDrcOptions,
  WorkerInputFile,
  WorkerProgressEvent,
  WorkerRequest,
  WorkerResponse,
} from './protocol';
import { executeParseFiles, executeRunDrc, hashContent } from './tasks';

export { hashContent };
export type {
  ParseFilesResult,
  ParseStage,
  RunDrcOptions,
  SkippedWorkerFile,
  WorkerInputFile,
  WorkerProgressEvent,
  WorkerRequest,
  WorkerResponse,
} from './protocol';

interface PendingRequest<T = unknown> {
  resolve: (value: T) => void;
  reject: (reason: Error) => void;
  onProgress?: (event: WorkerProgressEvent) => void;
}

let workerInstance: Worker | null = null;
let workerUnavailable = false;
let nextRequestSeq = 1;
const pendingRequests = new Map<string, PendingRequest>();

function nextRequestId(): string {
  const id = `worker-req-${nextRequestSeq}`;
  nextRequestSeq += 1;
  return id;
}

function failAllPending(reason: Error): void {
  for (const pending of pendingRequests.values()) {
    pending.reject(reason);
  }
  pendingRequests.clear();
}

function getWorker(): Worker | null {
  if (workerUnavailable || typeof Worker === 'undefined') {
    return null;
  }
  if (workerInstance) {
    return workerInstance;
  }

  try {
    const worker = new Worker(new URL('./parser.worker.ts', import.meta.url), {
      type: 'module',
    });

    worker.onmessage = (event: MessageEvent<WorkerResponse>): void => {
      const msg = event.data;
      if (!msg || typeof msg !== 'object') return;

      const pending = pendingRequests.get(msg.id);
      if (!pending) return;

      if (msg.type === 'progress') {
        pending.onProgress?.(msg);
        return;
      }

      pendingRequests.delete(msg.id);
      if (msg.type === 'error') {
        pending.reject(new Error(msg.error));
      } else {
        pending.resolve(msg.result);
      }
    };

    worker.onerror = (event: ErrorEvent): void => {
      const message = event.message || 'Parser worker encountered an unhandled error';
      workerInstance = null;
      failAllPending(new Error(message));
    };

    worker.onmessageerror = (): void => {
      workerInstance = null;
      failAllPending(new Error('Failed to deserialize message from parser worker'));
    };

    workerInstance = worker;
    return worker;
  } catch {
    workerUnavailable = true;
    return null;
  }
}

function dispatchToWorker<T>(
  request: WorkerRequest,
  onProgress: ((event: WorkerProgressEvent) => void) | undefined,
  fallback: () => T,
): Promise<T> {
  const worker = getWorker();
  if (!worker) {
    return Promise.resolve().then(fallback);
  }

  return new Promise<T>((resolve, reject) => {
    pendingRequests.set(request.id, {
      resolve: resolve as (value: unknown) => void,
      reject,
      onProgress,
    });
    try {
      worker.postMessage(request);
    } catch (err) {
      pendingRequests.delete(request.id);
      const message = err instanceof Error ? err.message : String(err);
      reject(new Error(`Failed to post message to parser worker: ${message}`));
    }
  });
}

/**
 * Parse a batch of LEF/DEF/Tech/DRC files in a dedicated Web Worker,
 * automatically falling back to direct main-thread execution when Workers
 * are unavailable (e.g. Node/Vitest or restricted environments).
 */
export function parseFilesInWorker(
  files: WorkerInputFile[],
  onProgress?: (event: WorkerProgressEvent) => void,
): Promise<ParseFilesResult> {
  const id = nextRequestId();
  return dispatchToWorker<ParseFilesResult>(
    { id, type: 'parse-files', files },
    onProgress,
    () => executeParseFiles(id, files, onProgress),
  );
}

/**
 * Run DRC verification in a dedicated Web Worker, automatically falling back
 * to direct main-thread execution when Workers are unavailable.
 */
export function runDrcInWorker(
  options: RunDrcOptions,
  onProgress?: (event: WorkerProgressEvent) => void,
): Promise<DrcViolation[]> {
  const id = nextRequestId();
  return dispatchToWorker<DrcViolation[]>(
    { id, type: 'run-drc', payload: options },
    onProgress,
    () => executeRunDrc(id, options, onProgress),
  );
}

/**
 * Terminate the cached parser Web Worker instance and reject any in-flight tasks.
 */
export function terminateParserWorker(): void {
  if (workerInstance) {
    workerInstance.terminate();
    workerInstance = null;
  }
  failAllPending(new Error('Parser worker terminated'));
}

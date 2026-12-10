// SPDX-License-Identifier: MIT

import type { WorkerRequest, WorkerResponse } from './protocol';
import { executeParseFiles, executeRunDrc } from './tasks';

interface WorkerScope {
  onmessage: ((event: MessageEvent<WorkerRequest>) => void) | null;
  postMessage: (message: WorkerResponse) => void;
}

const workerScope = globalThis as unknown as WorkerScope;

function post(response: WorkerResponse): void {
  workerScope.postMessage(response);
}

workerScope.onmessage = (event: MessageEvent<WorkerRequest>): void => {
  const req = event.data;
  if (!req || typeof req !== 'object') return;

  try {
    switch (req.type) {
      case 'parse-files': {
        const result = executeParseFiles(req.id, req.files, (progress) => {
          post(progress);
        });
        post({
          id: req.id,
          type: 'result',
          action: 'parse-files',
          result,
        });
        break;
      }
      case 'run-drc': {
        const result = executeRunDrc(req.id, req.payload, (progress) => {
          post(progress);
        });
        post({
          id: req.id,
          type: 'result',
          action: 'run-drc',
          result,
        });
        break;
      }
      default: {
        const exhaustiveCheck: never = req;
        throw new Error(`Unsupported worker request: ${String(exhaustiveCheck)}`);
      }
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    post({
      id: req.id,
      type: 'error',
      error: message,
    });
  }
};

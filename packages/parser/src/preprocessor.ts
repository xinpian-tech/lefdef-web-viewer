// SPDX-License-Identifier: MIT

export interface LineMapping {
  logicalLine: number;
  originalStart: number;
  originalEnd: number;
}

export interface PreprocessedFile {
  lines: string[];
  mappings: LineMapping[];
}

const STANDALONE_SINGLE_KEYWORDS = new Set([
  'END',
  'PORT',
  'OBS',
  'UNITS',
  'PROPERTYDEFINITIONS',
  'ENDEXT',
]);

const STANDALONE_HEADER_KEYWORDS = new Set([
  'END',
  'DESIGN',
  'MACRO',
  'LAYER',
  'VIA',
  'VIARULE',
  'SITE',
  'PIN',
  'NONDEFAULTRULE',
  'BEGINEXT',
]);

/**
 * Strip `#` comments ONLY when `#` is at line start or preceded by space/tab
 * AND outside `"..."` string quotes (so identifiers like `net#123` survive intact).
 */
export function stripCommentOutsideQuotes(line: string): string {
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"' && (i === 0 || line[i - 1] !== '\\')) {
      inQuotes = !inQuotes;
      continue;
    }
    if (!inQuotes && ch === '#') {
      if (i === 0 || line[i - 1] === ' ' || line[i - 1] === '\t') {
        return line.slice(0, i);
      }
    }
  }
  return line;
}

/**
 * Split a comment-stripped line at unquoted `;` terminators.
 * Each chunk ending with `;` keeps its trailing `;`.
 */
function splitByUnquotedSemicolon(line: string): string[] {
  const result: string[] = [];
  let inQuotes = false;
  let start = 0;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"' && (i === 0 || line[i - 1] !== '\\')) {
      inQuotes = !inQuotes;
      continue;
    }
    if (!inQuotes && ch === ';') {
      const part = line.slice(start, i + 1).trim();
      if (part.length > 0) {
        result.push(part);
      }
      start = i + 1;
    }
  }

  const tail = line.slice(start).trim();
  if (tail.length > 0) {
    result.push(tail);
  }
  return result;
}

/**
 * Check whether a trimmed line without a trailing `;` is a standalone LEF/DEF
 * block header or terminator line (e.g. `MACRO INVX1`, `PIN A`, `PORT`, `OBS`,
 * `UNITS`, `LAYER M1`, `SITE core`, `VIA v1`, `VIARULE vr1`, `END`, `END A`).
 */
function isStandaloneHeaderLine(trimmed: string): boolean {
  if (!trimmed || trimmed.endsWith(';')) {
    return false;
  }

  // Extract first whitespace-delimited token
  const firstSpace = trimmed.search(/[\s\t]/);
  const firstWord = (firstSpace === -1 ? trimmed : trimmed.slice(0, firstSpace)).toUpperCase();

  if (firstSpace === -1) {
    return STANDALONE_SINGLE_KEYWORDS.has(firstWord);
  }

  return STANDALONE_HEADER_KEYWORDS.has(firstWord);
}

/**
 * Preprocess LEF/DEF content:
 * - Preserves identifiers with `#` (e.g. `net#123`) and `#` inside quotes
 * - Strips `#` comments at line start or preceded by space/tab
 * - Splits multiple `;`-terminated statements on the same line
 * - Merges multi-line statements (such as `POLYGON ... ;` or Innovus/Fusion Compiler
 *   split `;` lines) while keeping LEF block headers (`MACRO`, `PIN`, `PORT`, `OBS`,
 *   `UNITS`, `LAYER`, `SITE`, `VIA`, `VIARULE`, `END ...`) as separate logical lines.
 */
export function preprocess(content: string): PreprocessedFile {
  const rawLines = content.split(/\r?\n/);
  const lines: string[] = [];
  const mappings: LineMapping[] = [];

  let buffer = '';
  let bufferStart = 0;

  const flushBuffer = (endLine: number): void => {
    const trimmed = buffer.trim();
    if (trimmed.length > 0) {
      lines.push(trimmed);
      mappings.push({
        logicalLine: lines.length - 1,
        originalStart: bufferStart,
        originalEnd: endLine,
      });
    }
    buffer = '';
  };

  for (let i = 0; i < rawLines.length; i++) {
    const origLineNum = i + 1;
    const stripped = stripCommentOutsideQuotes(rawLines[i]).trim();
    if (stripped.length === 0) {
      continue;
    }

    const segments = splitByUnquotedSemicolon(stripped);
    for (const seg of segments) {
      if (seg.endsWith(';')) {
        if (buffer.length > 0) {
          buffer += ' ' + seg;
          flushBuffer(origLineNum);
        } else {
          lines.push(seg);
          mappings.push({
            logicalLine: lines.length - 1,
            originalStart: origLineNum,
            originalEnd: origLineNum,
          });
        }
      } else if (isStandaloneHeaderLine(seg)) {
        if (buffer.length > 0) {
          flushBuffer(origLineNum - 1);
        }
        lines.push(seg);
        mappings.push({
          logicalLine: lines.length - 1,
          originalStart: origLineNum,
          originalEnd: origLineNum,
        });
      } else {
        if (buffer.length === 0) {
          bufferStart = origLineNum;
          buffer = seg;
        } else {
          buffer += ' ' + seg;
        }
      }
    }
  }

  if (buffer.length > 0) {
    flushBuffer(rawLines.length);
  }

  return { lines, mappings };
}

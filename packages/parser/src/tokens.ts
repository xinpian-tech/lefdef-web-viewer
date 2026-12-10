// SPDX-License-Identifier: MIT

function isEscaped(str: string, idx: number): boolean {
  let backslashes = 0;
  for (let j = idx - 1; j >= 0 && str[j] === '\\'; j--) {
    backslashes++;
  }
  return backslashes % 2 === 1;
}

/**
 * Tokenize a preprocessed LEF/DEF logical statement while respecting `"..."` quotes.
 * Separates unescaped leading `(`, trailing `)`, and trailing `;` when attached to tokens.
 */
export function tokenizeStatement(line: string): string[] {
  const tokens: string[] = [];
  const n = line.length;
  let i = 0;

  while (i < n) {
    // Skip whitespace
    while (i < n && (line[i] === ' ' || line[i] === '\t' || line[i] === '\r' || line[i] === '\n')) {
      i++;
    }
    if (i >= n) break;

    if (line[i] === '"') {
      const start = i;
      i++;
      while (i < n) {
        if (line[i] === '"' && !isEscaped(line, i)) {
          i++;
          break;
        }
        i++;
      }
      tokens.push(line.slice(start, i));
      continue;
    }

    if (line[i] === '(' || line[i] === ')' || line[i] === ';') {
      tokens.push(line[i]);
      i++;
      continue;
    }

    const start = i;
    while (
      i < n &&
      line[i] !== ' ' &&
      line[i] !== '\t' &&
      line[i] !== '\r' &&
      line[i] !== '\n' &&
      line[i] !== '"'
    ) {
      i++;
    }
    let raw = line.slice(start, i);

    // Strip/separate trailing `;` or `)` and leading `(` if unescaped
    const trailing: string[] = [];
    while (
      raw.length > 1 &&
      (raw.endsWith(';') || raw.endsWith(')')) &&
      !isEscaped(raw, raw.length - 1)
    ) {
      trailing.unshift(raw[raw.length - 1]);
      raw = raw.slice(0, -1);
    }
    while (raw.length > 1 && raw.startsWith('(')) {
      tokens.push('(');
      raw = raw.slice(1);
    }
    if (raw.length > 0) {
      tokens.push(raw);
    }
    for (const t of trailing) {
      tokens.push(t);
    }
  }

  return tokens;
}

/**
 * Remove surrounding `"..."` quotes and unescape `\"` if present.
 */
export function unquote(token: string): string {
  if (token.length >= 2 && token.startsWith('"') && token.endsWith('"')) {
    return token.slice(1, -1).replace(/\\"/g, '"');
  }
  return token;
}

/**
 * Strip trailing `;` token if present at the end of a token array.
 */
export function stripTrailingSemicolon(tokens: string[]): string[] {
  if (tokens.length > 0 && tokens[tokens.length - 1] === ';') {
    return tokens.slice(0, -1);
  }
  return tokens;
}

/**
 * Parse a finite numeric token, or return undefined.
 */
export function parseNum(token: string | undefined): number | undefined {
  if (token === undefined) return undefined;
  const val = Number(token);
  return Number.isFinite(val) ? val : undefined;
}

/**
 * Compute signed polygon area using the shoelace formula.
 * Positive area corresponds to CCW mathematical / solid winding in LEF;
 * negative area indicates a hole (`isHole = true`).
 */
export function computeSignedPolygonArea(points: ReadonlyArray<readonly [number, number]>): number {
  if (points.length < 3) return 0;
  let sum = 0;
  for (let i = 0; i < points.length; i++) {
    const [x1, y1] = points[i];
    const [x2, y2] = points[(i + 1) % points.length];
    sum += x1 * y2 - x2 * y1;
  }
  return 0.5 * sum;
}

/**
 * Consume a `( x y )` coordinate pair starting at `idx`, returning `[x, y, nextIdx]`.
 */
export function readParenPoint(
  tokens: readonly string[],
  idx: number,
): { x: number; y: number; nextIdx: number } | null {
  if (tokens[idx] !== '(') return null;
  const x = parseNum(tokens[idx + 1]);
  const y = parseNum(tokens[idx + 2]);
  if (x === undefined || y === undefined || tokens[idx + 3] !== ')') {
    return null;
  }
  return { x, y, nextIdx: idx + 4 };
}

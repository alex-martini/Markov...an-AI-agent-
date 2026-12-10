import type { SheetRow } from '../types/agent';

export interface EvaluatedCell {
  raw: string;
  display: string;
  numericValue: number | null;
  isFormula: boolean;
  isError: boolean;
}

export function columnIndexToLetter(index: number): string {
  let n = index;
  let result = '';
  while (n >= 0) {
    result = String.fromCharCode((n % 26) + 65) + result;
    n = Math.floor(n / 26) - 1;
  }
  return result;
}

export function letterToColumnIndex(letters: string): number {
  let col = 0;
  const upper = letters.toUpperCase();
  for (let i = 0; i < upper.length; i++) {
    const code = upper.charCodeAt(i);
    if (code < 65 || code > 90) return -1;
    col = col * 26 + (code - 64);
  }
  return col - 1;
}

export function parseCellRef(ref: string): { row: number; col: number } | null {
  const match = /^([A-Za-z]+)([1-9][0-9]*)$/.exec(ref.trim());
  if (!match) return null;
  const col = letterToColumnIndex(match[1]);
  const row = parseInt(match[2], 10) - 1;
  if (col < 0 || row < 0) return null;
  return { row, col };
}

function expandRange(startRef: string, endRef: string): Array<{ row: number; col: number }> {
  const start = parseCellRef(startRef);
  const end = parseCellRef(endRef);
  if (!start || !end) return [];
  const rMin = Math.min(start.row, end.row);
  const rMax = Math.max(start.row, end.row);
  const cMin = Math.min(start.col, end.col);
  const cMax = Math.max(start.col, end.col);
  const coords: Array<{ row: number; col: number }> = [];
  for (let r = rMin; r <= rMax; r++) {
    for (let c = cMin; c <= cMax; c++) {
      coords.push({ row: r, col: c });
    }
  }
  return coords;
}

function parseNumeric(value: string): number | null {
  const trimmed = value.trim();
  if (!trimmed) return null;
  const cleaned = trimmed.replace(/[$,%]/g, '');
  if (!/^-?\d+(\.\d+)?$/.test(cleaned)) return null;
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : null;
}

type Token =
  | { type: 'num'; value: number }
  | { type: 'op'; value: '+' | '-' | '*' | '/' }
  | { type: 'lparen' }
  | { type: 'rparen' };

function tokenizeArithmetic(expr: string): Token[] | null {
  const tokens: Token[] = [];
  let i = 0;
  while (i < expr.length) {
    const ch = expr[i];
    if (ch === ' ' || ch === '\t') {
      i++;
      continue;
    }
    if (ch === '(') {
      tokens.push({ type: 'lparen' });
      i++;
      continue;
    }
    if (ch === ')') {
      tokens.push({ type: 'rparen' });
      i++;
      continue;
    }
    if (ch === '+' || ch === '-' || ch === '*' || ch === '/') {
      const prev = tokens[tokens.length - 1];
      const isUnaryMinus =
        ch === '-' && (!prev || prev.type === 'op' || prev.type === 'lparen');
      if (isUnaryMinus) {
        let j = i + 1;
        while (j < expr.length && expr[j] === ' ') j++;
        const numMatch = /^\d+(\.\d+)?/.exec(expr.slice(j));
        if (numMatch) {
          tokens.push({ type: 'num', value: -Number(numMatch[0]) });
          i = j + numMatch[0].length;
          continue;
        }
        tokens.push({ type: 'num', value: 0 });
        tokens.push({ type: 'op', value: '-' });
        i++;
        continue;
      }
      tokens.push({ type: 'op', value: ch });
      i++;
      continue;
    }
    const numMatch = /^\d+(\.\d+)?/.exec(expr.slice(i));
    if (numMatch) {
      tokens.push({ type: 'num', value: Number(numMatch[0]) });
      i += numMatch[0].length;
      continue;
    }
    return null;
  }
  return tokens;
}

function evaluateTokens(tokens: Token[]): number | 'DIV0' | null {
  let pos = 0;

  function parseExpression(): number | 'DIV0' | null {
    let left = parseTerm();
    if (left === null || left === 'DIV0') return left;
    while (pos < tokens.length) {
      const tok = tokens[pos];
      if (tok.type === 'op' && (tok.value === '+' || tok.value === '-')) {
        pos++;
        const right = parseTerm();
        if (right === null || right === 'DIV0') return right;
        left = tok.value === '+' ? left + right : left - right;
      } else {
        break;
      }
    }
    return left;
  }

  function parseTerm(): number | 'DIV0' | null {
    let left = parseFactor();
    if (left === null || left === 'DIV0') return left;
    while (pos < tokens.length) {
      const tok = tokens[pos];
      if (tok.type === 'op' && (tok.value === '*' || tok.value === '/')) {
        pos++;
        const right = parseFactor();
        if (right === null || right === 'DIV0') return right;
        if (tok.value === '/') {
          if (right === 0) return 'DIV0';
          left = left / right;
        } else {
          left = left * right;
        }
      } else {
        break;
      }
    }
    return left;
  }

  function parseFactor(): number | 'DIV0' | null {
    const tok = tokens[pos];
    if (!tok) return null;
    if (tok.type === 'num') {
      pos++;
      return tok.value;
    }
    if (tok.type === 'lparen') {
      pos++;
      const inner = parseExpression();
      if (inner === null || inner === 'DIV0') return inner;
      if (tokens[pos]?.type !== 'rparen') return null;
      pos++;
      return inner;
    }
    return null;
  }

  const result = parseExpression();
  if (pos !== tokens.length) return null;
  return result;
}

function formatNumber(n: number): string {
  if (Number.isInteger(n)) return String(n);
  return String(Number(n.toFixed(2)));
}

export function evaluateSheet(rows: SheetRow[]): EvaluatedCell[][] {
  const cache = new Map<string, EvaluatedCell>();

  function getCellRaw(row: number, col: number): string {
    return rows[row]?.cells[col] ?? '';
  }

  function evalCell(row: number, col: number, stack: Set<string>): EvaluatedCell {
    const key = `${row}:${col}`;
    const cached = cache.get(key);
    if (cached) return cached;

    const raw = getCellRaw(row, col);
    if (!raw.startsWith('=')) {
      const num = parseNumeric(raw);
      const cell: EvaluatedCell = {
        raw,
        display: raw,
        numericValue: num,
        isFormula: false,
        isError: false,
      };
      cache.set(key, cell);
      return cell;
    }

    if (stack.has(key)) {
      return {
        raw,
        display: '#CYCLE!',
        numericValue: null,
        isFormula: true,
        isError: true,
      };
    }

    const nextStack = new Set(stack);
    nextStack.add(key);

    const exprBody = raw.slice(1).trim();

    // Handle aggregate functions SUM, AVG, AVERAGE, MIN, MAX, COUNT
    const fnReplaced = exprBody.replace(
      /\b(SUM|AVERAGE|AVG|MIN|MAX|COUNT)\s*\(([^)]+)\)/gi,
      (_full, fnNameRaw: string, argsRaw: string) => {
        const fnName = fnNameRaw.toUpperCase();
        const parts = argsRaw.split(',').map((s) => s.trim());
        const nums: number[] = [];
        for (const part of parts) {
          if (part.includes(':')) {
            const [sRef, eRef] = part.split(':');
            for (const coord of expandRange(sRef, eRef)) {
              const target = evalCell(coord.row, coord.col, nextStack);
              if (target.isError) return 'NaN';
              if (target.numericValue !== null) nums.push(target.numericValue);
            }
          } else {
            const coord = parseCellRef(part);
            if (coord) {
              const target = evalCell(coord.row, coord.col, nextStack);
              if (target.isError) return 'NaN';
              if (target.numericValue !== null) nums.push(target.numericValue);
            } else {
              const lit = parseNumeric(part);
              if (lit !== null) nums.push(lit);
            }
          }
        }
        if (fnName === 'COUNT') return String(nums.length);
        if (nums.length === 0) return '0';
        if (fnName === 'SUM') return String(nums.reduce((a, b) => a + b, 0));
        if (fnName === 'AVG' || fnName === 'AVERAGE') {
          return String(nums.reduce((a, b) => a + b, 0) / nums.length);
        }
        if (fnName === 'MIN') return String(Math.min(...nums));
        if (fnName === 'MAX') return String(Math.max(...nums));
        return 'NaN';
      }
    );

    if (fnReplaced.includes('NaN')) {
      const errCell: EvaluatedCell = {
        raw,
        display: '#ERR!',
        numericValue: null,
        isFormula: true,
        isError: true,
      };
      cache.set(key, errCell);
      return errCell;
    }

    let cycleFound = false;
    const refsReplaced = fnReplaced.replace(/\b([A-Za-z]+[1-9][0-9]*)\b/g, (match) => {
      const coord = parseCellRef(match);
      if (!coord) return match;
      const target = evalCell(coord.row, coord.col, nextStack);
      if (target.display === '#CYCLE!') {
        cycleFound = true;
        return 'NaN';
      }
      if (target.isError) return 'NaN';
      return String(target.numericValue ?? 0);
    });

    if (cycleFound) {
      const cycleCell: EvaluatedCell = {
        raw,
        display: '#CYCLE!',
        numericValue: null,
        isFormula: true,
        isError: true,
      };
      cache.set(key, cycleCell);
      return cycleCell;
    }

    if (refsReplaced.includes('NaN')) {
      const errCell: EvaluatedCell = {
        raw,
        display: '#ERR!',
        numericValue: null,
        isFormula: true,
        isError: true,
      };
      cache.set(key, errCell);
      return errCell;
    }

    const tokens = tokenizeArithmetic(refsReplaced);
    const val = tokens ? evaluateTokens(tokens) : null;

    if (val === 'DIV0') {
      const divCell: EvaluatedCell = {
        raw,
        display: '#DIV/0!',
        numericValue: null,
        isFormula: true,
        isError: true,
      };
      cache.set(key, divCell);
      return divCell;
    }

    if (val === null || !Number.isFinite(val)) {
      const errCell: EvaluatedCell = {
        raw,
        display: '#ERR!',
        numericValue: null,
        isFormula: true,
        isError: true,
      };
      cache.set(key, errCell);
      return errCell;
    }

    const okCell: EvaluatedCell = {
      raw,
      display: formatNumber(val),
      numericValue: val,
      isFormula: true,
      isError: false,
    };
    cache.set(key, okCell);
    return okCell;
  }

  return rows.map((row, rIdx) =>
    row.cells.map((_, cIdx) => evalCell(rIdx, cIdx, new Set()))
  );
}

function escapeCsvField(field: string): string {
  if (/[",\n\r]/.test(field)) {
    return `"${field.replace(/"/g, '""')}"`;
  }
  return field;
}

export function sheetToCsv(columns: string[], rows: SheetRow[]): string {
  const evaluated = evaluateSheet(rows);
  const header = columns.map(escapeCsvField).join(',');
  const body = evaluated.map((row) =>
    row.map((cell) => escapeCsvField(cell.display)).join(',')
  );
  return [header, ...body].join('\n');
}

export function parseCsvToSheet(csvText: string): {
  columns: string[];
  rows: SheetRow[];
} {
  const lines = csvText
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l.length > 0);
  if (lines.length === 0) {
    return { columns: ['Column A', 'Column B'], rows: [{ cells: ['', ''] }] };
  }

  const parseLine = (line: string): string[] => {
    const out: string[] = [];
    let cur = '';
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (inQuotes) {
        if (ch === '"' && line[i + 1] === '"') {
          cur += '"';
          i++;
        } else if (ch === '"') {
          inQuotes = false;
        } else {
          cur += ch;
        }
      } else if (ch === '"') {
        inQuotes = true;
      } else if (ch === ',') {
        out.push(cur.trim());
        cur = '';
      } else {
        cur += ch;
      }
    }
    out.push(cur.trim());
    return out;
  };

  const columns = parseLine(lines[0]).slice(0, 20);
  const colCount = Math.max(1, columns.length);
  const rows: SheetRow[] = lines.slice(1, 101).map((line) => {
    const parsed = parseLine(line);
    const normalized = Array.from({ length: colCount }, (_, idx) => parsed[idx] ?? '');
    return { cells: normalized };
  });

  return { columns, rows };
}

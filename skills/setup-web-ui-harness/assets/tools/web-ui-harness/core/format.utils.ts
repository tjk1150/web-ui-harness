import { readFileSync } from 'node:fs';

import type { FormatProblem, JsonObject } from './format.types.ts';

export class FormatError extends Error {
  readonly problems: FormatProblem[];

  constructor(title: string, problems: FormatProblem[]) {
    super([title, ...problems.map(formatProblem)].join('\n'));
    this.name = 'FormatError';
    this.problems = problems;
  }
}

export function formatProblem(problem: FormatProblem): string {
  const policy = problem.policy ? ` (${problem.policy})` : '';
  const field = problem.field ? ` 칸 "${problem.field}"` : '';
  return `  ${problem.file}${field}: ${problem.message}${policy}`;
}

export function isRecord(value: unknown): value is JsonObject {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim() !== '';
}

export function joinField(parent: string, child: string | number): string {
  if (typeof child === 'number') return `${parent}[${child}]`;
  return parent === '' ? child : `${parent}.${child}`;
}

// Reads a JSON file. A missing or broken file becomes a problem instead of an exception.
export function readJsonFile(path: string, label: string, problems: FormatProblem[]): unknown {
  let text: string;
  try {
    text = readFileSync(path, 'utf8');
  } catch {
    problems.push({ file: label, field: '', message: '파일이 없습니다' });
    return undefined;
  }
  try {
    return JSON.parse(text);
  } catch (error) {
    problems.push({ file: label, field: '', message: `JSON 이 아닙니다: ${(error as Error).message}` });
    return undefined;
  }
}

export function checkKnownKeys(
  value: JsonObject,
  allowed: readonly string[],
  context: { file: string; field: string },
  problems: FormatProblem[],
): void {
  for (const key of Object.keys(value)) {
    if (!allowed.includes(key)) {
      problems.push({ file: context.file, field: joinField(context.field, key), message: `모르는 칸입니다. 쓸 수 있는 칸: ${allowed.join(', ')}` });
    }
  }
}

export function requireString(
  value: JsonObject,
  key: string,
  context: { file: string; field: string; policy?: string },
  problems: FormatProblem[],
): string | undefined {
  const field = joinField(context.field, key);
  if (!(key in value)) {
    problems.push({ file: context.file, field, message: '칸이 없습니다', policy: context.policy });
    return undefined;
  }
  const raw = value[key];
  if (!isNonEmptyString(raw)) {
    problems.push({ file: context.file, field, message: '빈 값이 아닌 글자여야 합니다', policy: context.policy });
    return undefined;
  }
  return raw;
}

export function requireRecord(
  value: JsonObject,
  key: string,
  context: { file: string; field: string; policy?: string },
  problems: FormatProblem[],
): JsonObject | undefined {
  const field = joinField(context.field, key);
  const raw = value[key];
  if (raw === undefined) {
    problems.push({ file: context.file, field, message: '칸이 없습니다', policy: context.policy });
    return undefined;
  }
  if (!isRecord(raw)) {
    problems.push({ file: context.file, field, message: '객체여야 합니다', policy: context.policy });
    return undefined;
  }
  return raw;
}

export function requireArray(
  value: JsonObject,
  key: string,
  context: { file: string; field: string; policy?: string },
  problems: FormatProblem[],
  options: { nonEmpty?: boolean } = {},
): unknown[] | undefined {
  const field = joinField(context.field, key);
  const raw = value[key];
  if (raw === undefined) {
    problems.push({ file: context.file, field, message: '칸이 없습니다', policy: context.policy });
    return undefined;
  }
  if (!Array.isArray(raw)) {
    problems.push({ file: context.file, field, message: '배열이어야 합니다', policy: context.policy });
    return undefined;
  }
  if (options.nonEmpty && raw.length === 0) {
    problems.push({ file: context.file, field, message: '하나 이상 있어야 합니다', policy: context.policy });
  }
  return raw;
}

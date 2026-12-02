import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { parseArgs } from 'node:util';

import {
  BLOCK_END,
  BLOCK_START,
  COPY_EXCLUDED_NAMES,
  ENGINE_EXCLUDED_DIRECTORIES,
  ENGINE_EXCLUDED_FILE_PATTERN,
  EXIT_BROKEN_FILE,
  INSTRUCTION_FILES,
  NEW_INSTRUCTIONS_TITLE,
  TOOLS,
} from './install.constants.ts';
import { InstallError } from './install.types.ts';
import type { FilePlan, InstallOptions, InstructionsFile, JsonObject, ToolName } from './install.types.ts';

export function readIfExists(path: string): Buffer | undefined {
  return existsSync(path) ? readFileSync(path) : undefined;
}

// A plan for writing the content, or undefined when the file already holds exactly those bytes.
export function planWrite(project: string, path: string, content: string | Buffer): FilePlan | undefined {
  const existing = readIfExists(join(project, path));
  const bytes = typeof content === 'string' ? Buffer.from(content, 'utf8') : content;
  if (existing && existing.equals(bytes)) return undefined;
  return { path, content, verb: existing ? 'updated' : 'added' };
}

export function compact<Item>(items: readonly (Item | undefined)[]): Item[] {
  return items.filter((item): item is Item => item !== undefined);
}

// Files under a folder as paths relative to it, in a stable order, leaving out names the filter rejects.
export function listFiles(folder: string, skip: (relativePath: string, isDirectory: boolean) => boolean = () => false): string[] {
  const walk = (current: string): string[] =>
    readdirSync(current, { withFileTypes: true })
      .sort((left, right) => left.name.localeCompare(right.name))
      .flatMap((entry) => {
        const full = join(current, entry.name);
        const inside = relative(folder, full).split(sep).join('/');
        if (COPY_EXCLUDED_NAMES.includes(entry.name) || skip(inside, entry.isDirectory())) return [];
        return entry.isDirectory() ? walk(full) : [inside];
      });
  return statSync(folder).isDirectory() ? walk(folder) : [];
}

export function skipEngineExtras(relativePath: string, isDirectory: boolean): boolean {
  const name = relativePath.split('/').at(-1) ?? relativePath;
  return isDirectory ? ENGINE_EXCLUDED_DIRECTORIES.includes(name) : ENGINE_EXCLUDED_FILE_PATTERN.test(name);
}

export function parseJsonFile(project: string, path: string): JsonObject | undefined {
  const bytes = readIfExists(join(project, path));
  if (!bytes) return undefined;
  try {
    const parsed: unknown = JSON.parse(bytes.toString('utf8'));
    if (typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed)) return parsed as JsonObject;
  } catch {
    // Reported below.
  }
  throw new InstallError(`${path} 는 올바른 JSON 객체가 아닙니다. 고친 뒤 다시 돌리십시오. 아무것도 쓰지 않았습니다.`, EXIT_BROKEN_FILE);
}

// The indent the file already uses (so a rewrite does not reformat it), and whether it ends with a newline.
export function detectJsonStyle(project: string, path: string): { readonly indent: string; readonly finalNewline: boolean } {
  const text = readIfExists(join(project, path))?.toString('utf8') ?? '';
  const indent = /^([ \t]+)"/m.exec(text)?.[1] ?? '  ';
  return { indent, finalNewline: text === '' || text.endsWith('\n') };
}

export function stringifyJson(value: unknown, style: { readonly indent: string; readonly finalNewline: boolean }): string {
  return `${JSON.stringify(value, null, style.indent)}${style.finalNewline ? '\n' : ''}`;
}

export function parseOptions(argv: readonly string[]): InstallOptions & { readonly help: boolean } {
  const { values, positionals } = parseArgs({
    args: [...argv],
    allowPositionals: true,
    options: {
      tool: { type: 'string', multiple: true },
      instructions: { type: 'string' },
      'dry-run': { type: 'boolean' },
      help: { type: 'boolean', short: 'h' },
    },
  });
  const tools = (values.tool ?? []).map((tool): ToolName => {
    if (!TOOLS.includes(tool as ToolName)) throw new InstallError(`--tool 은 ${TOOLS.join(', ')} 가운데 하나여야 합니다: ${tool}`, 1);
    return tool as ToolName;
  });
  if (values.instructions !== undefined && !INSTRUCTION_FILES.includes(values.instructions as InstructionsFile)) {
    throw new InstallError(`--instructions 는 ${INSTRUCTION_FILES.join(' 또는 ')} 이어야 합니다: ${values.instructions}`, 1);
  }
  if (positionals.length !== 1 && !values.help) throw new InstallError('대상 프로젝트 폴더를 하나 알려 주십시오.', 1);
  return {
    project: positionals[0] ?? '',
    tools,
    instructions: values.instructions as InstructionsFile | undefined,
    dryRun: values['dry-run'] === true,
    help: values.help === true,
  };
}

// '<file>:<line> <marker>' when the file holds the markers in any shape but one start followed by one end.
export function findUnpairedMarker(text: string, file: string): string | undefined {
  const found = text
    .split('\n')
    .map((line, index) => ({ line: index + 1, marker: line.trim() }))
    .filter((entry) => entry.marker === BLOCK_START || entry.marker === BLOCK_END);
  if (found.length === 0) return undefined;
  const expected = [BLOCK_START, BLOCK_END];
  if (found.length === expected.length && found.every((entry, index) => entry.marker === expected[index])) return undefined;
  const wrongAt = found.findIndex((entry, index) => entry.marker !== expected[index]);
  const bad = wrongAt >= 0 ? found[wrongAt] : found.at(-1);
  return bad ? `${file}:${bad.line} ${bad.marker}` : undefined;
}

// Replaces the text between the markers, or appends a new block. Everything outside the markers stays byte for byte.
export function applyInstructionsBlock(existing: string | undefined, blockBody: string): string {
  const block = `${BLOCK_START}\n${blockBody.trimEnd()}\n${BLOCK_END}\n`;
  if (existing === undefined) return `${NEW_INSTRUCTIONS_TITLE}\n\n${block}`;
  const start = existing.indexOf(BLOCK_START);
  const end = existing.indexOf(BLOCK_END);
  if (start < 0 || end < 0) return `${existing.trimEnd()}\n\n${block}`;
  const after = existing.slice(end + BLOCK_END.length).replace(/^\n/, '');
  return existing.slice(0, start) + block + after;
}

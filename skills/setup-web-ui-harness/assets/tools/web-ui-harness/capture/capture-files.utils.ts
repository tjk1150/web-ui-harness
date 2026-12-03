import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';

import { STATE_NAME_PATTERN } from '../config/config.constants.ts';
import { sameUrl } from '../config/config.utils.ts';
import { isRecord } from '../core/format.utils.ts';
import { TEMP_FILE_PATTERN } from './capture.constants.ts';
import type { FileOps, RecordChanges } from './capture.types.ts';

export const nodeFileOps: FileOps = {
  rename: (from, to) => renameSync(from, to),
  remove: (file) => rmSync(file),
  write: (file, data) => writeFileSync(file, data),
};

// The record of a config state beside the record of the page as it loads: states.json gives states.<name>.json.
export function stateRecordFile(defaultFile: string, stateName: string): string {
  return defaultFile.replace(/(\.json)?$/, `.${stateName}.json`);
}

function previousContent(file: string): Buffer | undefined {
  return existsSync(file) && statSync(file).isFile() ? readFileSync(file) : undefined;
}

// Writes and removes every record or none (BASE-01, D-041). Each record goes to a temporary file first, where a full
// disk fails; the temporary files then replace the records and the old records are removed. If any step fails, the
// files already changed get their earlier content back, so a failed run leaves the folder as it was. When even that
// fails, the error names the original failure and every file left changed.
export function applyAllOrNothing(changes: RecordChanges, ops: FileOps = nodeFileOps): void {
  const staged = changes.writes.map((record) => ({ ...record, temp: `${record.file}.tmp-${process.pid}` }));
  const removeTemps = () => staged.forEach(({ temp }) => rmSync(temp, { force: true }));
  try {
    for (const { file, temp, text } of staged) {
      mkdirSync(dirname(file), { recursive: true });
      writeFileSync(temp, text);
    }
  } catch (error) {
    removeTemps();
    throw new Error(`기록을 쓰지 못해 아무 기록도 바꾸지 않았습니다: ${(error as Error).message}`, { cause: error });
  }
  const changed: { file: string; previous: Buffer | undefined }[] = [];
  try {
    for (const { file, temp } of staged) {
      const previous = previousContent(file);
      ops.rename(temp, file);
      changed.push({ file, previous });
    }
    for (const file of changes.removals) {
      const previous = previousContent(file);
      ops.remove(file);
      changed.push({ file, previous });
    }
  } catch (error) {
    const unrestored = restore(changed, ops);
    removeTemps();
    const message = (error as Error).message;
    if (unrestored.length === 0) throw new Error(`기록을 바꾸지 못해 이번에 바꾼 기록을 되돌렸습니다: ${message}`, { cause: error });
    throw new Error(
      `기록을 바꾸지 못했고 되돌리기도 일부 실패했습니다. 원래 오류: ${message}. 되돌리지 못한 파일: ${unrestored.join(', ')}`,
      { cause: error },
    );
  }
}

// Puts back each changed file, latest change first, and returns "file (reason)" for each one it could not.
function restore(changed: readonly { file: string; previous: Buffer | undefined }[], ops: FileOps): string[] {
  const unrestored: string[] = [];
  for (const { file, previous } of [...changed].reverse()) {
    try {
      if (previous === undefined) rmSync(file, { force: true });
      else ops.write(file, previous);
    } catch (error) {
      unrestored.push(`${file} (${(error as Error).message})`);
    }
  }
  return unrestored;
}

function processIsAlive(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return (error as NodeJS.ErrnoException).code === 'EPERM';
  }
}

// Temporary files a run of this command left beside these records when it died before replacing them (BASE-01).
// Only <record>.tmp-<pid> files whose process is gone count, so a run still writing keeps its own.
export function leftoverTemps(files: readonly string[]): string[] {
  return files.flatMap((file) => {
    const folder = dirname(file);
    if (!existsSync(folder)) return [];
    return readdirSync(folder)
      .filter((name) => name.startsWith(`${basename(file)}.tmp-`))
      .filter((name) => {
        const pid = TEMP_FILE_PATTERN.exec(name.slice(basename(file).length))?.[1];
        return pid !== undefined && !processIsAlive(Number(pid));
      })
      .map((name) => join(folder, name));
  });
}

function readRecord(file: string): unknown {
  try {
    return JSON.parse(readFileSync(file, 'utf8'));
  } catch {
    return undefined;
  }
}

// The state names whose records sit beside the page record from an earlier run of this command for the same url
// (D-041). The page record lists them in stateRecords; a record from another url, or one without the list, has none.
export function previousStateRecords(defaultFile: string, url: string): string[] {
  const previous = readRecord(defaultFile);
  if (!isRecord(previous) || typeof previous.url !== 'string' || !sameUrl(previous.url, url) || !Array.isArray(previous.stateRecords)) {
    return [];
  }
  return previous.stateRecords.filter((name): name is string => typeof name === 'string' && STATE_NAME_PATTERN.test(name));
}

// State records this command wrote earlier for the same design url, whose state is no longer in the config (D-041).
// Only states the earlier page record lists count, and each file's own url and state fields must agree, so other
// designs' records, records written under another --out name, and people's files are left.
export function staleStateRecords(defaultFile: string, url: string, currentStates: readonly string[]): string[] {
  return previousStateRecords(defaultFile, url)
    .filter((name) => !currentStates.includes(name))
    .map((name) => ({ name, file: stateRecordFile(defaultFile, name) }))
    .filter(({ name, file }) => {
      const record = readRecord(file);
      return isRecord(record) && typeof record.url === 'string' && sameUrl(record.url, url) && record.state === name;
    })
    .map(({ file }) => file);
}

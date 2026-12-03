import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';

import { sameUrl } from '../config/config.utils.ts';
import { isRecord } from '../core/format.utils.ts';

export interface RecordFile {
  file: string;
  text: string;
}

// Writes every record or none (BASE-01). Each record goes to a temporary file first, where a full disk fails; the
// temporary files then replace the records. If a replacement fails, the ones already replaced get their earlier
// content back, so a failed run leaves the folder as it was.
export function writeAllOrNothing(records: readonly RecordFile[]): void {
  const staged = records.map((record) => ({ ...record, temp: `${record.file}.tmp-${process.pid}` }));
  const removeTemps = () => staged.forEach(({ temp }) => rmSync(temp, { force: true }));
  try {
    for (const { file, temp, text } of staged) {
      mkdirSync(dirname(file), { recursive: true });
      writeFileSync(temp, text);
    }
  } catch (error) {
    removeTemps();
    throw new Error(`기록을 쓰지 못해 아무 기록도 바꾸지 않았습니다: ${(error as Error).message}`);
  }
  const replaced: { file: string; previous: Buffer | undefined }[] = [];
  try {
    for (const { file, temp } of staged) {
      const previous = existsSync(file) && statSync(file).isFile() ? readFileSync(file) : undefined;
      renameSync(temp, file);
      replaced.push({ file, previous });
    }
  } catch (error) {
    for (const { file, previous } of replaced.reverse()) {
      if (previous === undefined) rmSync(file, { force: true });
      else writeFileSync(file, previous);
    }
    removeTemps();
    throw new Error(`기록을 쓰지 못해 이번에 쓴 기록을 되돌렸습니다: ${(error as Error).message}`);
  }
}

function readRecord(file: string): unknown {
  try {
    return JSON.parse(readFileSync(file, 'utf8'));
  } catch {
    return undefined;
  }
}

// State records this command wrote earlier for the same design url, whose state is no longer in the config (D-039).
// A file counts only when its own url and state fields say so and its name is exactly <record>.<state>.json, so other
// designs' records, records written under another --out name, and people's files are left.
export function staleStateRecords(defaultFile: string, url: string, currentStates: readonly string[]): string[] {
  const folder = dirname(defaultFile);
  const stem = basename(defaultFile).replace(/\.json$/, '');
  if (!existsSync(folder)) return [];
  return readdirSync(folder)
    .filter((name) => name.startsWith(`${stem}.`) && name.endsWith('.json'))
    .map((name) => join(folder, name))
    .filter((file) => {
      const record = readRecord(file);
      return (
        isRecord(record) &&
        typeof record.url === 'string' &&
        sameUrl(record.url, url) &&
        typeof record.state === 'string' &&
        basename(file) === `${stem}.${record.state}.json` &&
        !currentStates.includes(record.state)
      );
    });
}

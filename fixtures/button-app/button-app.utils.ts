import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { BUTTON_APP_ROOT, SPECIMENS_ROOT } from './button-app.constants.ts';
import type { SpecimenEntry } from './button-app.types.ts';

export function readJson<Value>(file: string): Value {
  return JSON.parse(readFileSync(file, 'utf8')) as Value;
}

export function readSpecimenList(): SpecimenEntry[] {
  return readJson<SpecimenEntry[]>(join(BUTTON_APP_ROOT, 'specimens.json'));
}

// Every file under a folder as a path relative to it, with forward slashes, sorted.
export function listFiles(folder: string, prefix = ''): string[] {
  const found: string[] = [];
  for (const entry of readdirSync(join(folder, prefix), { withFileTypes: true })) {
    const relative = prefix === '' ? entry.name : `${prefix}/${entry.name}`;
    if (entry.isDirectory()) found.push(...listFiles(folder, relative));
    else found.push(relative);
  }
  return found.sort();
}

export function specimenFolders(): string[] {
  return readdirSync(SPECIMENS_ROOT, { withFileTypes: true }).filter((entry) => entry.isDirectory()).map((entry) => entry.name).sort();
}

export function readSpecimenFile(id: string, file: string): string {
  return readFileSync(join(SPECIMENS_ROOT, id, file), 'utf8');
}

// "#2d5be3" to "rgb(45, 91, 227)", the form a browser reports computed colors in.
export function hexToRgb(hex: string): string {
  const value = hex.replace('#', '');
  const channels = [0, 2, 4].map((start) => parseInt(value.slice(start, start + 2), 16));
  return `rgb(${channels.join(', ')})`;
}

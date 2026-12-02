import { dirname, isAbsolute, join, resolve } from 'node:path';

import type { Rule } from 'eslint';

import type { LayerName } from '../../config/config.types.ts';
import type { LintSettings } from '../lint.types.ts';

const SCRIPT_EXTENSION = /\.(tsx?|jsx?|mjs|cjs)$/;

// The settings the harness hands every rule. A rule run outside the harness fails clearly instead of passing silently.
export function readUihSettings(context: Rule.RuleContext): LintSettings {
  const settings = context.settings?.uih as LintSettings | undefined;
  if (!settings || typeof settings.projectRoot !== 'string' || !settings.layers) {
    throw new Error('uih 규칙은 ESLint settings.uih 가 필요합니다. 하네스의 린트 실행기(runHarnessLint)로 돌리세요.');
  }
  return settings;
}

function dropScriptExtension(path: string): string {
  return path.replace(SCRIPT_EXTENSION, '');
}

// The absolute, extension-free form two paths are compared in, so `./button` and `./button.tsx` are the same file.
export function comparableSourcePath(path: string): string {
  return dropScriptExtension(resolve(path));
}

export function layerFilePaths(settings: LintSettings, layer: LayerName): string[] {
  return Object.values(settings.layers).flatMap((layers) => layers[layer].map((file) => join(settings.projectRoot, file)));
}

export function isLayerFile(settings: LintSettings, layer: LayerName, filename: string): boolean {
  const absolute = isAbsolute(filename) ? filename : resolve(settings.projectRoot, filename);
  return layerFilePaths(settings, layer).some((file) => resolve(file) === resolve(absolute));
}

// True when an import written in `fromFile` points at one of the layer's files.
export function importsLayerFile(settings: LintSettings, layer: LayerName, fromFile: string, importSource: string): boolean {
  if (!importSource.startsWith('.')) return false;
  const target = comparableSourcePath(join(dirname(fromFile), importSource));
  return layerFilePaths(settings, layer).some((file) => comparableSourcePath(file) === target);
}

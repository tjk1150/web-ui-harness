import { dirname, isAbsolute, normalize, posix, relative, sep } from 'node:path';

import type { Rule } from 'eslint';

import type { LayerName } from '../../config/config.types.ts';
import type { LintSettings } from '../lint.types.ts';
import {
  COLOR_FUNCTIONS,
  COLOR_FUNCTION_IN_TEXT,
  HEX_COLOR_IN_TEXT,
  IMPORT_EXTENSIONS,
  INDEX_FILES,
  LENGTH_IN_TEXT,
  LENGTH_UNITS,
} from './layers.constants.ts';
import type { FileLayer, LayerIndex, LayerOwner, LooseAstNode } from './layers.types.ts';

export function toPosix(path: string): string {
  return normalize(path).split(sep).join(posix.sep);
}

// The harness passes the settings; a missing one means the plugin was wired without it, so fail loudly.
export function readSettings(context: Rule.RuleContext): LintSettings {
  const settings = context.settings.uih as LintSettings | undefined;
  if (!settings || typeof settings.projectRoot !== 'string' || typeof settings.layers !== 'object') {
    throw new Error('ESLint settings.uih 에 projectRoot 와 layers 가 없다. 하네스 실행기를 거쳐 린트를 돌려야 한다 (CHECK-04)');
  }
  return settings;
}

export function buildLayerIndex(settings: LintSettings): LayerIndex {
  const index = new Map<string, LayerOwner>();
  for (const [component, layers] of Object.entries(settings.layers)) {
    for (const layer of Object.keys(layers) as LayerName[]) {
      for (const file of layers[layer]) {
        const key = toPosix(file);
        if (!index.has(key)) index.set(key, { component, layer });
      }
    }
  }
  return index;
}

export function projectPathOf(settings: LintSettings, absoluteFile: string): string {
  return toPosix(relative(settings.projectRoot, absoluteFile));
}

export function layerOfFile(index: LayerIndex, projectPath: string): FileLayer {
  return index.get(projectPath)?.layer ?? 'app';
}

// Resolves a relative import to the layer file it names, or undefined for packages and non-layer files.
export function resolveLayerImport(
  index: LayerIndex,
  importerProjectPath: string,
  source: string
): LayerOwner | undefined {
  if (!source.startsWith('.') && !isAbsolute(source)) return undefined;
  const cleanSource = source.replace(/[?#].*$/, '');
  const base = toPosix(posix.join(dirname(importerProjectPath), cleanSource));
  const candidates = [
    ...IMPORT_EXTENSIONS.map((extension) => `${base}${extension}`),
    ...INDEX_FILES.map((indexFile) => posix.join(base, indexFile)),
  ];
  for (const candidate of candidates) {
    const owner = index.get(candidate);
    if (owner) return owner;
  }
  return undefined;
}

// First length or color found in a string, or undefined. Zero lengths are not appearance values.
export function findAppearanceValue(text: string): string | undefined {
  for (const match of text.matchAll(LENGTH_IN_TEXT)) {
    if (Number(match[1]) !== 0) return match[0];
  }
  return [...text.matchAll(HEX_COLOR_IN_TEXT), ...text.matchAll(COLOR_FUNCTION_IN_TEXT)][0]?.[0];
}

export function isLengthUnit(unit: string): boolean {
  return LENGTH_UNITS.includes(unit.toLowerCase());
}

export function isColorFunction(name: string): boolean {
  return COLOR_FUNCTIONS.includes(name.toLowerCase());
}

export function reportAt(
  context: Rule.RuleContext,
  node: LooseAstNode,
  messageId: string,
  data: Record<string, string>
): void {
  context.report({ node: node as unknown as Rule.Node, messageId, data });
}

// The visitors take loosely typed nodes (see LooseAstNode), which ESLint's strict listener type does not accept.
export function toListener(visitors: Record<string, (node: LooseAstNode) => unknown>): Rule.RuleListener {
  return visitors as unknown as Rule.RuleListener;
}

import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

import type { FormatProblem, JsonObject } from '../core/format.types.ts';
import { checkKnownKeys, FormatError, isRecord, joinField, readJsonFile, requireArray, requireString } from '../core/format.utils.ts';
import {
  BEHAVIOR_DIR,
  BEHAVIOR_FILE_PATTERN,
  COMPONENT_FILE,
  LICENSE_KINDS,
  RELATIONS_FILE,
  RULES_FILE,
  SHARED_DIR,
  SOURCES_FILE,
} from './reference.constants.ts';
import { checkItems, checkSourceAndLicense } from './reference-item.utils.ts';
import type { ComponentEntry, ComponentFile, LicenseKind, ReferenceBundle, SourcedItem, SourcesFile } from './reference.types.ts';

function readObject(root: string, file: string, problems: FormatProblem[]): JsonObject | undefined {
  const value = readJsonFile(join(root, file), file, problems);
  if (value === undefined) return undefined;
  if (!isRecord(value)) {
    problems.push({ file, field: '', message: '객체여야 합니다' });
    return undefined;
  }
  return value;
}

function readSources(root: string, problems: FormatProblem[]): SourcesFile | undefined {
  const value = readObject(root, SOURCES_FILE, problems);
  if (!value) return undefined;
  const context = { file: SOURCES_FILE, field: '' };
  const before = problems.length;
  requireString(value, 'name', context, problems);
  requireString(value, 'repository', context, problems);
  requireString(value, 'commit', context, problems);
  const rows = requireArray(value, 'licenses', { ...context, policy: 'REF-02' }, problems, { nonEmpty: true }) ?? [];
  rows.forEach((row, index) => {
    const field = joinField('licenses', index);
    if (!isRecord(row)) {
      problems.push({ file: SOURCES_FILE, field, message: '객체여야 합니다' });
      return;
    }
    requireString(row, 'path', { file: SOURCES_FILE, field }, problems);
    if (!LICENSE_KINDS.includes(row.license as LicenseKind)) {
      problems.push({ file: SOURCES_FILE, field: joinField(field, 'license'), message: `${LICENSE_KINDS.join(', ')} 가운데 하나여야 합니다`, policy: 'REF-02' });
    }
  });
  return problems.length === before ? (value as unknown as SourcesFile) : undefined;
}

// A rules or relations file is optional; a missing one means the component has none yet.
function readItemFile(root: string, file: string, kind: 'rules' | 'relations', sources: SourcesFile, problems: FormatProblem[]): SourcedItem[] {
  if (!existsSync(join(root, file))) return [];
  const value = readObject(root, file, problems);
  if (!value) return [];
  checkKnownKeys(value, ['items'], { file, field: '' }, problems);
  return checkItems(value, kind, sources, file, problems);
}

function readComponent(root: string, name: string, sources: SourcesFile, problems: FormatProblem[]): ComponentEntry | undefined {
  const file = `${name}/${COMPONENT_FILE}`;
  const value = readObject(root, file, problems);
  if (!value) return undefined;
  const context = { file, field: '' };
  checkKnownKeys(value, ['component', 'summary', 'source', 'license', 'items'], context, problems);
  const declared = requireString(value, 'component', context, problems);
  if (declared !== undefined && declared !== name) {
    problems.push({ file, field: 'component', message: `폴더 이름 "${name}" 과 같아야 합니다: ${declared}` });
  }
  requireString(value, 'summary', context, problems);
  checkSourceAndLicense(value, sources, context, problems);
  const items = checkItems(value, 'component', sources, file, problems);
  const behaviorDir = join(root, name, BEHAVIOR_DIR);
  const behaviorFiles = existsSync(behaviorDir)
    ? readdirSync(behaviorDir).filter((entry) => BEHAVIOR_FILE_PATTERN.test(entry)).sort().map((entry) => `${name}/${BEHAVIOR_DIR}/${entry}`)
    : [];
  return {
    name,
    component: { ...(value as unknown as ComponentFile), items },
    rules: readItemFile(root, `${name}/${RULES_FILE}`, 'rules', sources, problems),
    relations: readItemFile(root, `${name}/${RELATIONS_FILE}`, 'relations', sources, problems),
    behaviorFiles,
  };
}

// Every folder in the bundle except shared/ is one component, so a new component needs no engine change (REF-01, D-022).
export function listComponentFolders(root: string): string[] {
  return readdirSync(root, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && entry.name !== SHARED_DIR && !entry.name.startsWith('.'))
    .map((entry) => entry.name)
    .sort();
}

export function loadReferenceBundle(root: string): ReferenceBundle {
  const problems: FormatProblem[] = [];
  const sources = readSources(root, problems);
  if (!sources) throw new FormatError(`정답지 묶음을 읽을 수 없습니다: ${root}`, problems);
  const sharedRelations = readItemFile(root, `${SHARED_DIR}/${RELATIONS_FILE}`, 'relations', sources, problems);
  const components = listComponentFolders(root)
    .map((name) => readComponent(root, name, sources, problems))
    .filter((entry): entry is ComponentEntry => entry !== undefined);
  if (problems.length > 0) throw new FormatError(`정답지 묶음을 읽을 수 없습니다: ${root}`, problems);
  return { root, sources, shared: { relations: sharedRelations }, components };
}

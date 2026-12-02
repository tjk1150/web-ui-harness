import type { FormatProblem, JsonObject } from '../core/format.types.ts';
import { isNonEmptyString, isRecord, joinField, requireArray, requireString } from '../core/format.utils.ts';
import { COMPONENT_ITEM_KINDS, ITEM_FIELDS, ITEM_ID_PATTERN, LICENSE_KINDS, LINE_PATTERN, MIN_COMMIT_LENGTH } from './reference.constants.ts';
import type { ItemFileKind, LicenseKind, SourcedItem, SourcesFile } from './reference.types.ts';

const POLICY = 'REF-02';

// The license of the most specific path row that holds the given path, or undefined when no row holds it.
export function licenseForPath(sources: SourcesFile, path: string): LicenseKind | undefined {
  let best: { length: number; license: LicenseKind } | undefined;
  for (const row of sources.licenses) {
    const holds = path === row.path || path.startsWith(`${row.path}/`);
    if (holds && (!best || row.path.length > best.length)) best = { length: row.path.length, license: row.license };
  }
  return best?.license;
}

function checkSourceRef(
  ref: unknown,
  sources: SourcesFile,
  context: { file: string; field: string },
  problems: FormatProblem[],
): LicenseKind | undefined {
  if (!isRecord(ref)) {
    problems.push({ file: context.file, field: context.field, message: '경로, 줄, 커밋을 담은 객체여야 합니다', policy: POLICY });
    return undefined;
  }
  const path = requireString(ref, 'path', { ...context, policy: POLICY }, problems);
  const commit = requireString(ref, 'commit', { ...context, policy: POLICY }, problems);
  if (ref.line !== undefined && !(typeof ref.line === 'string' && LINE_PATTERN.test(ref.line))) {
    problems.push({ file: context.file, field: joinField(context.field, 'line'), message: '"12" 나 "12-20" 꼴이어야 합니다', policy: POLICY });
  }
  if (commit !== undefined && (commit.length < MIN_COMMIT_LENGTH || !sources.commit.startsWith(commit))) {
    problems.push({ file: context.file, field: joinField(context.field, 'commit'), message: `묶음의 커밋 ${sources.commit} 과 다릅니다: ${commit}`, policy: POLICY });
  }
  if (path === undefined) return undefined;
  const license = licenseForPath(sources, path);
  if (license === undefined) {
    problems.push({ file: context.file, field: joinField(context.field, 'path'), message: `${'sources.json'} 의 라이선스 표에 없는 경로입니다: ${path}`, policy: POLICY });
  }
  return license;
}

// Checks the source and license fields that every item and every component.json carries (REF-02).
export function checkSourceAndLicense(
  value: JsonObject,
  sources: SourcesFile,
  context: { file: string; field: string },
  problems: FormatProblem[],
): void {
  const sourceField = joinField(context.field, 'source');
  const licenseField = joinField(context.field, 'license');
  const refLicenses: LicenseKind[] = [];
  if (value.source === undefined) {
    problems.push({ file: context.file, field: sourceField, message: '출처 칸이 없습니다', policy: POLICY });
  } else {
    const refs = Array.isArray(value.source) ? value.source : [value.source];
    if (refs.length === 0) problems.push({ file: context.file, field: sourceField, message: '출처가 하나 이상 있어야 합니다', policy: POLICY });
    refs.forEach((ref, index) => {
      const field = Array.isArray(value.source) ? joinField(sourceField, index) : sourceField;
      const license = checkSourceRef(ref, sources, { file: context.file, field }, problems);
      if (license !== undefined) refLicenses.push(license);
    });
  }
  if (value.license === undefined) {
    problems.push({ file: context.file, field: licenseField, message: '라이선스 칸이 없습니다', policy: POLICY });
    return;
  }
  if (!LICENSE_KINDS.includes(value.license as LicenseKind)) {
    problems.push({ file: context.file, field: licenseField, message: `${LICENSE_KINDS.join(', ')} 가운데 하나여야 합니다`, policy: POLICY });
    return;
  }
  const mismatched = [...new Set(refLicenses)].filter((license) => license !== value.license);
  if (mismatched.length > 0) {
    problems.push({ file: context.file, field: licenseField, message: `출처 경로의 라이선스(${mismatched.join(', ')})와 다릅니다`, policy: POLICY });
  }
}

// Reads the "items" array of a component, rules or relations file. Bad items are reported and dropped.
export function checkItems(
  value: JsonObject,
  kind: ItemFileKind,
  sources: SourcesFile,
  file: string,
  problems: FormatProblem[],
): SourcedItem[] {
  const items = requireArray(value, 'items', { file, field: '' }, problems) ?? [];
  const seen = new Set<string>();
  const good: SourcedItem[] = [];
  items.forEach((item, index) => {
    const field = joinField('items', index);
    if (!isRecord(item)) {
      problems.push({ file, field, message: '객체여야 합니다' });
      return;
    }
    const before = problems.length;
    const id = requireString(item, 'id', { file, field }, problems);
    if (id !== undefined && !ITEM_ID_PATTERN.test(id)) {
      problems.push({ file, field: joinField(field, 'id'), message: `소문자, 숫자, 붙임표만 씁니다: ${id}` });
    }
    if (id !== undefined && seen.has(id)) problems.push({ file, field: joinField(field, 'id'), message: `같은 id 가 이미 있습니다: ${id}` });
    if (id !== undefined) seen.add(id);
    for (const required of ITEM_FIELDS[kind]) requireString(item, required, { file, field }, problems);
    if (kind === 'component' && isNonEmptyString(item.kind) && !COMPONENT_ITEM_KINDS.includes(item.kind)) {
      problems.push({ file, field: joinField(field, 'kind'), message: `${COMPONENT_ITEM_KINDS.join(', ')} 가운데 하나여야 합니다` });
    }
    checkSourceAndLicense(item, sources, { file, field }, problems);
    if (problems.length === before) good.push(item as SourcedItem);
  });
  return good;
}

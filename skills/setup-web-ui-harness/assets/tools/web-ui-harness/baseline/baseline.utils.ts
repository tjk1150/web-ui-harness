import type { FormatProblem, JsonObject } from '../core/format.types.ts';
import { checkKnownKeys, isNonEmptyString, isRecord, joinField, requireArray, requireRecord, requireString } from '../core/format.utils.ts';
import {
  BASELINE_KEYS,
  BUTTON_NUMBER_FIELDS,
  BUTTON_TEXT_FIELDS,
  REASON_ORIGINS,
  ROLE_NUMBER_FIELDS,
  STATE_EVIDENCE_PATTERN,
  STATE_EVIDENCE_PREFIX,
} from './baseline.constants.ts';
import type { Baseline, Reason } from './baseline.types.ts';
import { checkRelation, type RefTargets } from './relation.utils.ts';

const POLICY = 'BASE-02';

interface Context {
  file: string;
  problems: FormatProblem[];
}

// Evidence is a non-empty list of non-empty strings: where the value was measured, or which answer-key item it follows.
function checkEvidence(value: JsonObject, field: string, context: Context): void {
  const evidenceField = joinField(field, 'evidence');
  const evidence = value.evidence;
  if (!Array.isArray(evidence) || evidence.length === 0) {
    context.problems.push({ file: context.file, field: evidenceField, message: '근거가 하나 이상 있어야 합니다', policy: POLICY });
    return;
  }
  evidence.forEach((item, index) => {
    if (!isNonEmptyString(item)) {
      context.problems.push({ file: context.file, field: joinField(evidenceField, index), message: '근거는 빈 글자일 수 없습니다', policy: POLICY });
    } else if (item.startsWith(STATE_EVIDENCE_PREFIX) && !STATE_EVIDENCE_PATTERN.test(item)) {
      context.problems.push({
        file: context.file,
        field: joinField(evidenceField, index),
        message: `상태 기록의 근거는 capture@<상태>:<선택자> 꼴이어야 합니다: ${item}`,
        policy: 'BASE-01',
      });
    }
  });
}

// Intent and reasons come from the planning records (with their location) or are the AI's guess (BASE-02).
function checkOrigin(value: JsonObject, field: string, context: Context): void {
  const origin = value.origin;
  if (!REASON_ORIGINS.includes(origin as (typeof REASON_ORIGINS)[number])) {
    context.problems.push({ file: context.file, field: joinField(field, 'origin'), message: `${REASON_ORIGINS.join(', ')} 가운데 하나여야 합니다`, policy: POLICY });
    return;
  }
  if (origin === 'planning' && !isNonEmptyString(value.ref)) {
    context.problems.push({ file: context.file, field: joinField(field, 'ref'), message: '기획 기록에서 온 것이면 기록 위치가 있어야 합니다', policy: POLICY });
  }
}

function checkNumbers(value: JsonObject, names: readonly string[], field: string, context: Context): void {
  for (const name of names) {
    const raw = value[name];
    if (typeof raw !== 'number' || !Number.isFinite(raw) || raw < 0) {
      context.problems.push({ file: context.file, field: joinField(field, name), message: '0 이상의 px 수여야 합니다' });
    }
  }
}

function eachRecord(list: unknown[] | undefined, name: string, context: Context, visit: (item: JsonObject, field: string) => void): void {
  list?.forEach((item, index) => {
    const field = joinField(name, index);
    if (isRecord(item)) visit(item, field);
    else context.problems.push({ file: context.file, field, message: '객체여야 합니다' });
  });
}

function checkUnique(seen: Set<string>, key: string, field: string, context: Context): void {
  if (seen.has(key)) context.problems.push({ file: context.file, field, message: `이미 있습니다: ${key}` });
  seen.add(key);
}

function collectTargets(value: JsonObject): RefTargets & { reasons: Set<string> } {
  const names = (list: unknown, pick: (item: JsonObject) => unknown) =>
    new Set((Array.isArray(list) ? list : []).filter(isRecord).map(pick).filter(isNonEmptyString));
  return {
    roles: names(value.roles, (item) => item.name),
    buttons: names(value.buttons, (item) => (isNonEmptyString(item.size) && isNonEmptyString(item.variant) ? `${item.size}/${item.variant}` : undefined)),
    reasons: names(value.reasons, (item) => item.id),
  };
}

// Checks a proposed or approved baseline. Returns every problem; an empty list means it is valid.
export function validateBaseline(value: unknown, file: string): FormatProblem[] {
  const context: Context = { file, problems: [] };
  const { problems } = context;
  if (!isRecord(value)) return [{ file, field: '', message: '객체여야 합니다' }];
  checkKnownKeys(value, BASELINE_KEYS, { file, field: '' }, problems);
  const targets = collectTargets(value);

  const design = requireRecord(value, 'design', { file, field: '' }, problems);
  if (design) requireString(design, 'url', { file, field: 'design' }, problems);

  const screen = requireRecord(value, 'screen', { file, field: '', policy: 'BASE-01' }, problems);
  if (screen) {
    requireString(screen, 'selector', { file, field: 'screen', policy: 'BASE-01' }, problems);
    checkEvidence(screen, 'screen', context);
  }

  const intent = requireRecord(value, 'intent', { file, field: '' }, problems);
  if (intent) {
    requireString(intent, 'text', { file, field: 'intent' }, problems);
    checkOrigin(intent, 'intent', context);
  }

  const roleNames = new Set<string>();
  eachRecord(requireArray(value, 'roles', { file, field: '' }, problems, { nonEmpty: true }), 'roles', context, (role, field) => {
    const name = requireString(role, 'name', { file, field }, problems);
    if (name) checkUnique(roleNames, name, joinField(field, 'name'), context);
    checkNumbers(role, ROLE_NUMBER_FIELDS, field, context);
    checkEvidence(role, field, context);
    const reasons = role.reasons === undefined ? [] : role.reasons;
    if (!Array.isArray(reasons)) problems.push({ file, field: joinField(field, 'reasons'), message: '이유 번호의 배열이어야 합니다' });
    else reasons.forEach((id, index) => {
      if (!isNonEmptyString(id) || !targets.reasons.has(id)) {
        problems.push({ file, field: joinField(joinField(field, 'reasons'), index), message: `제안에 없는 이유 번호입니다: ${String(id)}` });
      }
    });
  });

  const reasonIds = new Set<string>();
  eachRecord(requireArray(value, 'reasons', { file, field: '' }, problems), 'reasons', context, (reason, field) => {
    const id = requireString(reason, 'id', { file, field }, problems);
    if (id) checkUnique(reasonIds, id, joinField(field, 'id'), context);
    requireString(reason, 'text', { file, field }, problems);
    checkOrigin(reason, field, context);
    checkRelation(reason.relation, targets, { file, field: joinField(field, 'relation') }, problems);
  });

  const buttonKeys = new Set<string>();
  eachRecord(requireArray(value, 'buttons', { file, field: '' }, problems, { nonEmpty: true }), 'buttons', context, (button, field) => {
    const size = requireString(button, 'size', { file, field }, problems);
    const variant = requireString(button, 'variant', { file, field }, problems);
    if (size && variant) checkUnique(buttonKeys, `${size}/${variant}`, field, context);
    const role = requireString(button, 'role', { file, field }, problems);
    if (role && !targets.roles.has(role)) problems.push({ file, field: joinField(field, 'role'), message: `제안에 없는 글자 역할입니다: ${role}` });
    checkNumbers(button, BUTTON_NUMBER_FIELDS, field, context);
    for (const name of BUTTON_TEXT_FIELDS) requireString(button, name, { file, field }, problems);
    checkEvidence(button, field, context);
  });

  eachRecord(requireArray(value, 'relations', { file, field: '' }, problems), 'relations', context, (relation, field) => {
    requireString(relation, 'ref', { file, field, policy: 'REF-01' }, problems);
    checkEvidence(relation, field, context);
  });

  eachRecord(requireArray(value, 'exceptions', { file, field: '' }, problems), 'exceptions', context, (exception, field) => {
    requireString(exception, 'what', { file, field }, problems);
    requireString(exception, 'reason', { file, field, policy: POLICY }, problems);
    checkEvidence(exception, field, context);
  });

  return problems;
}

// Reasons recorded but not judged (D-029). The approve command shows them apart from the judged ones.
export function listUnjudgedReasons(baseline: Pick<Baseline, 'reasons'>): Reason[] {
  return baseline.reasons.filter((reason) => reason.relation.kind === 'none');
}

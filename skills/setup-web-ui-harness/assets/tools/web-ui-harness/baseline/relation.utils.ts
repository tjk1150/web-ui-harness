import type { FormatProblem, JsonObject } from '../core/format.types.ts';
import { isNonEmptyString, isRecord, joinField } from '../core/format.utils.ts';
import {
  BUTTON_NUMBER_FIELDS,
  BUTTON_VALUE_REF_PATTERN,
  RELATION_FIELDS,
  RELATION_KINDS,
  ROLE_NUMBER_FIELDS,
  ROLE_REF_PATTERN,
  ROLE_VALUE_REF_PATTERN,
} from './baseline.constants.ts';

export interface RefTargets {
  roles: Set<string>;
  // "<size>/<variant>"
  buttons: Set<string>;
}

const POLICY = 'BASE-02';

function checkValueRef(ref: string, targets: RefTargets): string | undefined {
  const role = ref.match(ROLE_VALUE_REF_PATTERN);
  if (role) {
    if (!targets.roles.has(role[1])) return `제안에 없는 역할입니다: ${role[1]}`;
    if (!(ROLE_NUMBER_FIELDS as readonly string[]).includes(role[2])) return `역할 값은 ${ROLE_NUMBER_FIELDS.join(', ')} 가운데 하나입니다: ${ref}`;
    return undefined;
  }
  const button = ref.match(BUTTON_VALUE_REF_PATTERN);
  if (button) {
    if (!targets.buttons.has(`${button[1]}/${button[2]}`)) return `제안에 없는 버튼입니다: ${button[1]}/${button[2]}`;
    if (!(BUTTON_NUMBER_FIELDS as readonly string[]).includes(button[3])) return `버튼 값은 ${BUTTON_NUMBER_FIELDS.join(', ')} 가운데 하나입니다: ${ref}`;
    return undefined;
  }
  return `"role:<역할>.<값>" 이나 "button:<크기>/<변형>.<값>" 꼴이어야 합니다: ${ref}`;
}

function checkRoleRef(ref: string, targets: RefTargets): string | undefined {
  const role = ref.match(ROLE_REF_PATTERN);
  if (!role) return `단계 관계는 글자 역할끼리만 잽니다. "role:<역할>" 꼴이어야 합니다: ${ref}`;
  if (!targets.roles.has(role[1])) return `제안에 없는 역할입니다: ${role[1]}`;
  return undefined;
}

// A reason must carry either a complete relation in one of the four forms or the explicit "none" mark (D-029).
export function checkRelation(relation: unknown, targets: RefTargets, context: { file: string; field: string }, problems: FormatProblem[]): void {
  const { file, field } = context;
  if (relation === undefined) {
    problems.push({ file, field, message: '관계식이나 판정 없음 표시({"kind": "none"})가 있어야 합니다', policy: POLICY });
    return;
  }
  if (!isRecord(relation)) {
    problems.push({ file, field, message: '객체여야 합니다', policy: POLICY });
    return;
  }
  const kind = relation.kind as (typeof RELATION_KINDS)[number];
  if (!RELATION_KINDS.includes(kind)) {
    problems.push({ file, field: joinField(field, 'kind'), message: `${RELATION_KINDS.join(', ')} 가운데 하나여야 합니다`, policy: POLICY });
    return;
  }
  for (const side of RELATION_FIELDS[kind]) {
    const sideField = joinField(field, side);
    const ref = (relation as JsonObject)[side];
    if (!isNonEmptyString(ref)) {
      problems.push({ file, field: sideField, message: '관계의 대상이 없습니다', policy: POLICY });
      continue;
    }
    const message = kind === 'step' ? checkRoleRef(ref, targets) : checkValueRef(ref, targets);
    if (message) problems.push({ file, field: sideField, message, policy: POLICY });
  }
  if (kind === 'step' && !(Number.isInteger(relation.steps) && (relation.steps as number) >= 1)) {
    problems.push({ file, field: joinField(field, 'steps'), message: '1 이상의 정수여야 합니다', policy: POLICY });
  }
  if (kind === 'ratio' && !(typeof relation.value === 'number' && relation.value > 0)) {
    problems.push({ file, field: joinField(field, 'value'), message: '0 보다 큰 수여야 합니다', policy: POLICY });
  }
}

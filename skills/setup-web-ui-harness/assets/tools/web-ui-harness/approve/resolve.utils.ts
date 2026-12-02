import type { Baseline, ButtonValues } from '../baseline/baseline.types.ts';
import { expectedHeight } from '../contract/calculators.utils.ts';
import { computeContract, expectButtonValues } from '../contract/contract.ts';
import type { CalcEvaluator, Conflict } from '../contract/contract.types.ts';
import { buttonKey } from '../contract/values.utils.ts';
import type { ReferenceBundle } from '../reference/reference.types.ts';
import { CONFLICT_FIELDS, EXCEPTION_EVIDENCE, MESSAGES } from './approve.constants.ts';
import type { ConflictOption, ResolveOutcome } from './approve.types.ts';

const BUTTON_FIELD_LABELS: Readonly<Record<string, string>> = { paddingBlock: '세로 여백', paddingInline: '가로 여백', height: '높이' };

// What a person may do about one conflict. A conflict with no option here has to be fixed in the proposal (missing role, unknown relation).
export function optionsFor(conflict: Conflict): ConflictOption[] {
  const decline: ConflictOption = { kind: 'decline', label: MESSAGES.decline };
  if (conflict.kind === 'reason') {
    return [{ kind: 'release', label: `새 값을 받아들이고 이전 이유 ${conflict.relation} 를 놓는다` }, decline];
  }
  const field = CONFLICT_FIELDS[conflict.relation];
  if (!field || (conflict.kind !== 'coefficient' && conflict.kind !== 'height')) return [];
  const fieldLabel = BUTTON_FIELD_LABELS[field];
  const subjects = [...conflict.subjects].sort();
  return [
    ...subjects.flatMap<ConflictOption>((subject) => [
      { kind: 'follow', subject, field, label: `${subject} 의 ${fieldLabel}을 관계식에 맞춘다` },
      { kind: 'exception', subject, field, label: `${subject} 의 ${fieldLabel} 시안 값을 예외로 두고 까닭을 적는다` },
    ]),
    decline,
  ];
}

export function withException(baseline: Baseline, subject: string, field: string, reason: string): Baseline {
  const what = `button:${subject}.${field}`;
  const kept = baseline.exceptions.filter((entry) => entry.what !== what);
  return { ...baseline, exceptions: [...kept, { what, reason, evidence: [EXCEPTION_EVIDENCE] }] };
}

function withButtonValue(baseline: Baseline, subject: string, field: string, value: number): Baseline {
  return { ...baseline, buttons: baseline.buttons.map((button) => (buttonKey(button) === subject ? ({ ...button, [field]: value } as ButtonValues) : button)) };
}

// Sets one button value to what the answer-key relation gives. The coefficient is fitted from the other buttons, so the button being changed is left out of the fit.
export async function followRelation(
  baseline: Baseline,
  subject: string,
  field: string,
  context: { reference: ReferenceBundle; evaluate: CalcEvaluator },
): Promise<ResolveOutcome> {
  const target = baseline.buttons.find((button) => buttonKey(button) === subject);
  const role = baseline.roles.find((entry) => entry.name === target?.role);
  if (!target || !role) return { ok: false, message: `${subject} 의 글자 역할을 찾을 수 없어 관계식을 따를 수 없습니다` };

  if (field === 'height') {
    return { ok: true, baseline: withButtonValue(baseline, subject, field, expectedHeight(role.lineHeight, target.paddingBlock, target.borderWidth)) };
  }
  const without = withException(baseline, subject, field, '');
  const contract = await computeContract({ baseline: without, approvedReasons: [], reference: context.reference, evaluate: context.evaluate });
  const expected = await expectButtonValues(
    contract,
    { fontSize: role.fontSize, lineHeight: role.lineHeight, borderWidth: target.borderWidth, fontFamily: target.fontFamily },
    context.evaluate,
  );
  const value = expected[field as keyof typeof expected];
  if (value === undefined) return { ok: false, message: `${subject} 의 ${BUTTON_FIELD_LABELS[field]}을 관계식으로 계산할 수 없습니다` };
  return { ok: true, baseline: withButtonValue(baseline, subject, field, value) };
}


import type { ContractRule } from '../../contract/contract.types.ts';
import { checkRule, refsOf } from '../../contract/rule.utils.ts';
import { BUTTON_NUMBER_FIELDS, ROLE_NUMBER_FIELDS } from '../../baseline/baseline.constants.ts';
import { CHECK_REASON_RELATION, POLICY_ROLE, POLICY_VALUES } from '../render.constants.ts';
import type { Comparator, MeasuredButton, RenderContext } from '../render.types.ts';
import { finding } from '../render.utils.ts';
import { markedButtons } from './marked-button.utils.ts';

const BUTTON_MEASURE: Record<(typeof BUTTON_NUMBER_FIELDS)[number], (button: MeasuredButton) => number> = {
  height: (button) => button.height,
  paddingBlock: (button) => button.paddingTop,
  paddingInline: (button) => button.paddingLeft,
  radius: (button) => button.radius,
  borderWidth: (button) => button.borderWidth,
};

// The measured numbers of one screen at one width, under the names a reason's relation uses (the first of each kind wins).
export function measuredValues(context: RenderContext): Record<string, number> {
  const values: Record<string, number> = {};
  const keep = (key: string, value: number) => {
    if (!(key in values)) values[key] = value;
  };
  for (const text of context.measurement.texts) {
    if (text.role === null) continue;
    for (const field of ROLE_NUMBER_FIELDS) keep(`role:${text.role}.${field}`, text[field]);
  }
  for (const button of markedButtons(context)) {
    for (const field of BUTTON_NUMBER_FIELDS) keep(`button:${button.size}/${button.variant}.${field}`, BUTTON_MEASURE[field](button));
  }
  return values;
}

// A step relation names roles ("role:title"); the others name values.
function valueKeysOf(rule: ContractRule): string[] {
  return rule.relation.kind === 'step' ? refsOf(rule.relation).map((ref) => `${ref}.fontSize`) : refsOf(rule.relation);
}

// CHECK-01, CHECK-02: each approved relation holds on this screen at this width, even when the values themselves change
// with the width. A relation about values this screen does not show is not judged here.
export const compareReasonRelation: Comparator = (context) => {
  const values = measuredValues(context);
  return context.contract.rules
    .filter((rule) => valueKeysOf(rule).every((key) => key in values))
    .flatMap((rule) => {
      const violation = checkRule(rule, values);
      if (!violation) return [];
      return [
        finding(context, {
          rule: CHECK_REASON_RELATION,
          policies: [POLICY_ROLE, POLICY_VALUES],
          message: `이유 ${rule.reasonId} 가 ${context.width}px 너비에서 깨졌습니다. ${violation.message}`,
          fix: `승인한 이유(${rule.reasonId})가 모든 볼 너비에서 지켜지도록 값이나 미디어 쿼리를 고치세요`,
        }),
      ];
    });
};

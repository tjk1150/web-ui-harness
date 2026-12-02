import type { Reason } from '../baseline/baseline.types.ts';
import { FONT_SIZE_REF, LENGTH_TOLERANCE_PX, MESSAGE_DIGITS } from './contract.constants.ts';
import type { ContractRule, JudgedRelation, RuleViolation, ValueMap } from './contract.types.ts';
import { formatNumber } from './values.utils.ts';

// D-028: a reason with a relation becomes a rule; a reason marked "none" is recorded only (D-029).
export function rulesFromReasons(reasons: readonly Reason[]): ContractRule[] {
  return reasons.flatMap((reason) =>
    reason.relation.kind === 'none' ? [] : [{ reasonId: reason.id, text: reason.text, relation: reason.relation as JudgedRelation }],
  );
}

// The text steps of a value set: distinct font sizes from large to small, sizes within the tolerance count as one (CHECK-06).
function stepLadder(values: ValueMap): number[] {
  const sizes = Object.entries(values)
    .filter(([ref]) => FONT_SIZE_REF.test(ref))
    .map(([, size]) => size)
    .sort((left, right) => right - left);
  return sizes.reduce<number[]>((ladder, size) => (ladder.length > 0 && ladder[ladder.length - 1] - size <= LENGTH_TOLERANCE_PX ? ladder : [...ladder, size]), []);
}

function stepOf(ladder: readonly number[], size: number): number {
  return ladder.findIndex((rung) => Math.abs(rung - size) <= LENGTH_TOLERANCE_PX);
}

function fail(rule: ContractRule, message: string): RuleViolation {
  return { reasonId: rule.reasonId, message: `${rule.text}: ${message}` };
}

// Judges one rule against a set of values: the baseline's, or those measured on a screen at one width (architecture 6.2).
// Returns undefined when the relation holds.
export function checkRule(rule: ContractRule, values: ValueMap): RuleViolation | undefined {
  const { relation } = rule;
  const num = (value: number) => formatNumber(value, MESSAGE_DIGITS);

  if (relation.kind === 'step') {
    const upper = values[`${relation.upper}.fontSize`];
    const lower = values[`${relation.lower}.fontSize`];
    if (upper === undefined || lower === undefined) return fail(rule, `잰 값이 없습니다: ${upper === undefined ? relation.upper : relation.lower}`);
    const ladder = stepLadder(values);
    const gap = stepOf(ladder, lower) - stepOf(ladder, upper);
    return gap === relation.steps ? undefined : fail(rule, `${relation.upper} 는 ${relation.lower} 보다 ${relation.steps} 단계 위여야 하는데 ${gap} 단계입니다(${num(upper)}px, ${num(lower)}px)`);
  }

  const refs = refsOf(relation);
  const [first, second] = refs.map((ref) => values[ref]);
  if (first === undefined || second === undefined) return fail(rule, `잰 값이 없습니다: ${first === undefined ? refs[0] : refs[1]}`);

  if (relation.kind === 'order') {
    return first - second > LENGTH_TOLERANCE_PX ? undefined : fail(rule, `${relation.greater}(${num(first)}px) 가 ${relation.lesser}(${num(second)}px) 보다 커야 합니다`);
  }
  if (relation.kind === 'ratio') {
    return Math.abs(first - relation.value * second) <= LENGTH_TOLERANCE_PX
      ? undefined
      : fail(rule, `${relation.numerator} / ${relation.denominator} 가 ${relation.value} 여야 하는데 ${num(first / second)} 입니다`);
  }
  return Math.abs(first - second) <= LENGTH_TOLERANCE_PX ? undefined : fail(rule, `${relation.a}(${num(first)}px) 와 ${relation.b}(${num(second)}px) 가 같아야 합니다`);
}

export function refsOf(relation: JudgedRelation): string[] {
  if (relation.kind === 'order') return [relation.greater, relation.lesser];
  if (relation.kind === 'step') return [relation.upper, relation.lower];
  if (relation.kind === 'ratio') return [relation.numerator, relation.denominator];
  return [relation.a, relation.b];
}

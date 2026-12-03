import {
  BUTTON_FIELD_HEIGHT,
  EMPTY_FIT,
  BUTTON_FIELD_PADDING_BLOCK,
  BUTTON_FIELD_PADDING_INLINE,
  COEFFICIENT_PADDING_BLOCK,
  COEFFICIENT_PADDING_INLINE,
  LENGTH_TOLERANCE_PX,
  LINE_CAP_GAP_EXPRESSION,
  MESSAGE_DIGITS,
  PADDING_ROUND_STEP_PX,
  RELATION_HEIGHT,
  RELATION_PADDING_BLOCK,
  RELATION_PADDING_INLINE,
} from './contract.constants.ts';
import type {
  ButtonSample,
  CalcEvaluator,
  Conflict,
  ContractWarning,
  FitContext,
  FitOutcome,
  FittedCoefficient,
  KeyedInterval,
  RelationCalculator,
} from './contract.types.ts';
import { intersectIntervals } from './interval.utils.ts';
import { exceptionKey, formatNumber } from './values.utils.ts';

function num(value: number): string {
  return formatNumber(value, MESSAGE_DIGITS);
}

function usable(context: FitContext, field: string): ButtonSample[] {
  return context.buttons.filter((sample) => !context.excluded.has(exceptionKey(sample.values, field)));
}

// Finds the one coefficient that explains every button's value, or the pair of buttons that disagree.
function fitCoefficient(
  relation: string,
  name: string,
  samples: ButtonSample[],
  intervalOf: (sample: ButtonSample) => { min: number; max: number },
  describe: (sample: ButtonSample) => string,
): FitOutcome {
  if (samples.length === 0) return EMPTY_FIT;
  const intervals: KeyedInterval[] = samples.map((sample) => ({ key: sample.key, ...intervalOf(sample) }));
  const result = intersectIntervals(intervals);
  if (result.ok) {
    const fitted: FittedCoefficient = { name, value: (result.min + result.max) / 2, min: result.min, max: result.max, fittedFrom: samples.map((sample) => sample.key) };
    return { coefficients: { [relation]: fitted }, conflicts: [], warnings: [] };
  }
  const pair = [result.first, result.second].map((key) => samples.find((sample) => sample.key === key)!);
  const conflict: Conflict = {
    kind: 'coefficient',
    relation,
    subjects: [result.first, result.second],
    message: `${pair.map(describe).join(' 와 ')} 는 같은 ${name} 로 맞지 않습니다. 관계식을 따르거나 한쪽을 예외로 두고 까닭을 적어야 합니다`,
    policy: 'REF-01',
  };
  return { coefficients: {}, conflicts: [conflict], warnings: [] };
}

// k_py = 0 explains buttons whose vertical padding is 0, such as fixed-height buttons, without any conflict. The relation
// then predicts no padding at every size, so the person is told before approving (REF-01).
function zeroPaddingWarnings(outcome: FitOutcome): ContractWarning[] {
  const fitted = outcome.coefficients[RELATION_PADDING_BLOCK];
  if (!fitted || fitted.min > 0) return [];
  return [
    {
      relation: RELATION_PADDING_BLOCK,
      subjects: fitted.fittedFrom,
      message: `${fitted.name} 가 0 이어도 맞습니다(허용 ${num(fitted.min)} ~ ${num(fitted.max)}). 맞춘 버튼 ${fitted.fittedFrom.join(', ')} 의 세로 여백이 0 이라, 이 관계는 어느 글자 크기에서나 세로 여백 0 을 예상하고 크기 사이 관계를 설명하지 못합니다. 고정 높이 버튼이면 이 관계를 빼고, 아니면 시안의 세로 여백을 확인하세요`,
      policy: 'REF-01',
    },
  ];
}

// py = round(k_py * font_size, 1px): each button allows k_py within half a step of its padding over its font size.
const paddingBlock: RelationCalculator = {
  id: RELATION_PADDING_BLOCK,
  async fit(context) {
    const half = PADDING_ROUND_STEP_PX / 2;
    const outcome = fitCoefficient(
      RELATION_PADDING_BLOCK,
      COEFFICIENT_PADDING_BLOCK,
      usable(context, BUTTON_FIELD_PADDING_BLOCK),
      (sample) => ({ min: (sample.values.paddingBlock - half) / sample.fontSize, max: (sample.values.paddingBlock + half) / sample.fontSize }),
      (sample) => `${sample.key}(글자 ${num(sample.fontSize)}px, 세로 여백 ${num(sample.values.paddingBlock)}px)`,
    );
    return { ...outcome, warnings: zeroPaddingWarnings(outcome) };
  },
};

// The browser measures 1lh - 1cap for each button's font, so the font metrics are the ones the browser really uses (D-026).
export async function measureLineCapGaps(samples: readonly ButtonSample[], evaluate: CalcEvaluator): Promise<number[]> {
  return evaluate(
    samples.map((sample) => ({ expression: LINE_CAP_GAP_EXPRESSION, fontFamily: sample.values.fontFamily, fontSize: sample.fontSize, lineHeight: sample.lineHeight })),
  );
}

// px = py + (1lh - 1cap) * s: each button allows s within the tolerance of its extra padding over the line-cap gap.
const paddingInline: RelationCalculator = {
  id: RELATION_PADDING_INLINE,
  async fit(context) {
    const samples = usable(context, BUTTON_FIELD_PADDING_INLINE);
    if (samples.length === 0) return EMPTY_FIT;
    const gaps = await measureLineCapGaps(samples, context.evaluate);
    const gapOf = new Map(samples.map((sample, index) => [sample.key, gaps[index]]));
    return fitCoefficient(
      RELATION_PADDING_INLINE,
      COEFFICIENT_PADDING_INLINE,
      samples,
      (sample) => {
        const gap = gapOf.get(sample.key)!;
        const extra = sample.values.paddingInline - sample.values.paddingBlock;
        return { min: (extra - LENGTH_TOLERANCE_PX) / gap, max: (extra + LENGTH_TOLERANCE_PX) / gap };
      },
      (sample) => `${sample.key}(가로 여백 ${num(sample.values.paddingInline)}px, 세로 여백 ${num(sample.values.paddingBlock)}px)`,
    );
  },
};

export function expectedHeight(lineHeight: number, paddingBlockPx: number, borderWidth: number): number {
  return lineHeight + 2 * paddingBlockPx + 2 * borderWidth;
}

// height = 1lh + 2*py + 2*border. No coefficient: each button's approved height must follow from its own values.
const height: RelationCalculator = {
  id: RELATION_HEIGHT,
  async fit(context) {
    const conflicts: Conflict[] = usable(context, BUTTON_FIELD_HEIGHT).flatMap((sample) => {
      const expected = expectedHeight(sample.lineHeight, sample.values.paddingBlock, sample.values.borderWidth);
      if (Math.abs(expected - sample.values.height) <= LENGTH_TOLERANCE_PX) return [];
      return [
        {
          kind: 'height' as const,
          relation: RELATION_HEIGHT,
          subjects: [sample.key],
          message: `${sample.key} 의 높이 ${num(sample.values.height)}px 가 줄 높이 ${num(sample.lineHeight)}px + 세로 여백 ${num(sample.values.paddingBlock)}px × 2 + 테두리 ${num(sample.values.borderWidth)}px × 2 = ${num(expected)}px 와 다릅니다`,
          policy: 'REF-01' as const,
        },
      ];
    });
    return { coefficients: {}, conflicts, warnings: [] };
  },
};

// One calculator per answer-key relation (strategy). A new relation id gets a calculator here, not a change in contract.ts.
export const CALCULATORS: readonly RelationCalculator[] = [paddingBlock, paddingInline, height];

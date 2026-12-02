import { CHECK_SIZE_RELATION, POLICY_REFERENCE, POLICY_VALUES } from '../render.constants.ts';
import type { Comparator } from '../render.types.ts';
import { buttonLabel, finding } from '../render.utils.ts';
import { markedButtons } from './marked-button.utils.ts';
import { describeDifference, LENGTH_COMPARER } from './property.utils.ts';

// CHECK-02, REF-01: a button of any size keeps the relations of the answer key, so its values follow from its own font.
// Only the values the contract can compute are judged; a relation the contract does not have is not (architecture 5.3).
export const compareSizeRelation: Comparator = async (context) => {
  const findings = [];
  for (const button of markedButtons(context)) {
    const expected = await context.expectedValues({
      fontSize: button.fontSize,
      lineHeight: button.lineHeight,
      borderWidth: button.borderWidth,
      fontFamily: button.fontFamily,
    });
    const differences = [
      expected.paddingBlock === undefined ? undefined : describeDifference('위 여백', LENGTH_COMPARER, button.paddingTop, expected.paddingBlock),
      expected.paddingBlock === undefined ? undefined : describeDifference('아래 여백', LENGTH_COMPARER, button.paddingBottom, expected.paddingBlock),
      expected.paddingInline === undefined ? undefined : describeDifference('왼쪽 여백', LENGTH_COMPARER, button.paddingLeft, expected.paddingInline),
      expected.paddingInline === undefined ? undefined : describeDifference('오른쪽 여백', LENGTH_COMPARER, button.paddingRight, expected.paddingInline),
      expected.height === undefined ? undefined : describeDifference('높이', LENGTH_COMPARER, button.height, expected.height),
    ].filter((difference): difference is string => difference !== undefined);
    if (differences.length === 0) continue;
    findings.push(
      finding(context, {
        rule: CHECK_SIZE_RELATION,
        policies: [POLICY_VALUES, POLICY_REFERENCE],
        selector: button.selector,
        message: `버튼 ${buttonLabel(button.size, button.variant)} 이 글자 크기 ${button.fontSize}px 에서 계약이 기대하는 값과 다릅니다: ${differences.join(', ')}`,
        fix: '크기마다 같은 관계(세로 여백은 글자 크기에 비례, 높이는 줄 높이와 여백의 합)가 유지되도록 그 크기의 토큰을 고치세요',
      }),
    );
  }
  return findings;
};

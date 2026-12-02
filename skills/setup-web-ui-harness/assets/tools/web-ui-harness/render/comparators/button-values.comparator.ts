import { CHECK_BUTTON_VALUES, POLICY_TOLERANCE, POLICY_VALUES } from '../render.constants.ts';
import type { Comparator } from '../render.types.ts';
import { buttonLabel, finding } from '../render.utils.ts';
import { approvedValuesOf, markedButtons } from './marked-button.utils.ts';
import { COLOR_COMPARER, describeDifference, LENGTH_COMPARER } from './property.utils.ts';

// CHECK-02, CHECK-06: height, padding, radius, border and colors equal the approved values of the button's size and variant.
// The font is judged apart (font.comparator.ts) and the text size with its role (role-size.comparator.ts).
export const compareButtonValues: Comparator = (context) =>
  markedButtons(context).flatMap((button) => {
    const label = buttonLabel(button.size, button.variant);
    const approved = approvedValuesOf(context, button);
    if (!approved) {
      return [
        finding(context, {
          rule: CHECK_BUTTON_VALUES,
          policies: [POLICY_VALUES],
          selector: button.selector,
          message: `버튼 ${label} 은 승인 기준에 없는 크기와 변형입니다`,
          fix: '승인 기준에 있는 크기와 변형을 쓰거나, 새 크기를 승인 기준에 더해 사람이 승인하게 하세요',
        }),
      ];
    }
    const differences = [
      describeDifference('높이', LENGTH_COMPARER, button.height, approved.height),
      describeDifference('위 여백', LENGTH_COMPARER, button.paddingTop, approved.paddingBlock),
      describeDifference('아래 여백', LENGTH_COMPARER, button.paddingBottom, approved.paddingBlock),
      describeDifference('왼쪽 여백', LENGTH_COMPARER, button.paddingLeft, approved.paddingInline),
      describeDifference('오른쪽 여백', LENGTH_COMPARER, button.paddingRight, approved.paddingInline),
      describeDifference('반경', LENGTH_COMPARER, button.radius, approved.radius),
      describeDifference('테두리 두께', LENGTH_COMPARER, button.borderWidth, approved.borderWidth),
      describeDifference('글자 색', COLOR_COMPARER, button.color, approved.color),
      describeDifference('배경 색', COLOR_COMPARER, button.background, approved.background),
    ].filter((difference): difference is string => difference !== undefined);
    if (differences.length === 0) return [];
    return [
      finding(context, {
        rule: CHECK_BUTTON_VALUES,
        policies: [POLICY_VALUES, POLICY_TOLERANCE],
        selector: button.selector,
        message: `버튼 ${label} 이 승인 값과 다릅니다: ${differences.join(', ')}`,
        fix: '화면이나 모양 층에서 값을 덮어쓰지 말고 승인된 토큰을 쓰세요. 값을 바꾸려면 사람이 승인 기준을 고쳐 승인해야 합니다',
      }),
    ];
  });

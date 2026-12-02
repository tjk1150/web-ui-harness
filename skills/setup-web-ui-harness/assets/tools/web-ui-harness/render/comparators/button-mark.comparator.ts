import { BUTTON_PART, CHECK_BUTTON_MARK, PART_ATTRIBUTE, POLICY_BUTTON_MARK, SIZE_ATTRIBUTE, VARIANT_ATTRIBUTE } from '../render.constants.ts';
import type { Comparator } from '../render.types.ts';
import { finding } from '../render.utils.ts';

// CHECK-04: a `button` or `role="button"` element carries the part mark and a size and variant mark.
export const compareButtonMark: Comparator = (context) =>
  context.measurement.buttons.flatMap((button) => {
    const missing = [
      button.part === BUTTON_PART ? undefined : `${PART_ATTRIBUTE}="${BUTTON_PART}"`,
      button.size ? undefined : SIZE_ATTRIBUTE,
      button.variant ? undefined : VARIANT_ATTRIBUTE,
    ].filter((name): name is string => name !== undefined);
    if (missing.length === 0) return [];
    return [
      finding(context, {
        rule: CHECK_BUTTON_MARK,
        policies: [POLICY_BUTTON_MARK],
        selector: button.selector,
        message: `버튼 "${button.text}" 에 표시가 없습니다: ${missing.join(', ')}`,
        fix: '버튼은 제품 층의 버튼 컴포넌트로 쓰세요. 직접 만든 button 에는 모양 층이 없어 승인 값이 적용되지 않습니다',
      }),
    ];
  });

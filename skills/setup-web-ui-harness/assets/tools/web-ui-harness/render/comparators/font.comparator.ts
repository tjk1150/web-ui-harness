import { CHECK_FONT, POLICY_VALUES } from '../render.constants.ts';
import type { Comparator } from '../render.types.ts';
import { buttonLabel, finding } from '../render.utils.ts';
import { approvedValuesOf, markedButtons } from './marked-button.utils.ts';
import { FONT_COMPARER } from './property.utils.ts';

// Architecture 5.3: 1lh and 1cap depend on the font, so a different font is reported before any value that follows from it.
export const compareFont: Comparator = (context) =>
  markedButtons(context).flatMap((button) => {
    const approved = approvedValuesOf(context, button);
    if (!approved || FONT_COMPARER.matches(button.fontFamily, approved.fontFamily)) return [];
    return [
      finding(context, {
        rule: CHECK_FONT,
        policies: [POLICY_VALUES],
        selector: button.selector,
        message: `버튼 ${buttonLabel(button.size, button.variant)} 의 글꼴이 ${button.fontFamily} 입니다(기준 ${approved.fontFamily}). 글꼴이 다르면 줄 높이와 글자 높이가 달라 다른 값도 믿을 수 없습니다`,
        fix: `버튼이 글꼴 토큰(${approved.fontFamily})을 쓰도록 모양 층을 고치세요`,
      }),
    ];
  });

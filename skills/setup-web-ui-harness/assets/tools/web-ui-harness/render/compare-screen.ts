import { compareButtonMark } from './comparators/button-mark.comparator.ts';
import { compareButtonValues } from './comparators/button-values.comparator.ts';
import { compareFont } from './comparators/font.comparator.ts';
import { compareReasonRelation } from './comparators/reason-relation.comparator.ts';
import { compareRolePresent } from './comparators/role-present.comparator.ts';
import { compareRoleSize } from './comparators/role-size.comparator.ts';
import { compareSizeRelation } from './comparators/size-relation.comparator.ts';
import { CHECK_SCREEN, POLICY_ROLE_PRESENT } from './render.constants.ts';
import type { Comparator } from './render.types.ts';
import { finding } from './render.utils.ts';
import type { HarnessFinding } from '../report/report.types.ts';
import type { RenderContext } from './render.types.ts';

// The font comes first: a different font changes every metric that follows (architecture 5.3).
const COMPARATORS: readonly Comparator[] = [
  compareFont,
  compareRolePresent,
  compareRoleSize,
  compareButtonMark,
  compareButtonValues,
  compareSizeRelation,
  compareReasonRelation,
];

// Judges one screen at one width with every comparator, in a fixed order.
export async function compareScreen(context: RenderContext): Promise<HarnessFinding[]> {
  if (!context.measurement.found) {
    return [
      finding(context, {
        rule: CHECK_SCREEN,
        policies: [POLICY_ROLE_PRESENT],
        message: '승인 기준의 화면 영역을 이 화면에서 찾지 못했습니다',
        fix: '승인 기준의 screen.selector 가 이 화면에 있는지 확인하세요',
      }),
    ];
  }
  const found: HarnessFinding[] = [];
  for (const comparator of COMPARATORS) found.push(...(await comparator(context)));
  return found;
}

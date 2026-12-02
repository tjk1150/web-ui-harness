import { CHECK_ROLE_PRESENT, POLICY_ROLE, POLICY_ROLE_PRESENT, ROLE_ATTRIBUTE } from '../render.constants.ts';
import type { Comparator } from '../render.types.ts';
import { finding } from '../render.utils.ts';

// CHECK-01, CHECK-05: every text on the screen sits under an element that names its role.
export const compareRolePresent: Comparator = (context) =>
  context.measurement.texts
    .filter((text) => text.role === null)
    .map((text) =>
      finding(context, {
        rule: CHECK_ROLE_PRESENT,
        policies: [POLICY_ROLE, POLICY_ROLE_PRESENT],
        selector: text.selector,
        message: `글자 "${text.text}" 에 글자 역할 표시(${ROLE_ATTRIBUTE})가 없습니다`,
        fix: `이 글자나 가까운 조상 요소에 ${ROLE_ATTRIBUTE}="역할 이름" 을 달고, 승인 기준에 있는 역할을 쓰세요`,
      }),
    );

import { CHECK_ROLE_SIZE, POLICY_ROLE, POLICY_TOLERANCE } from '../render.constants.ts';
import type { Comparator } from '../render.types.ts';
import { finding } from '../render.utils.ts';
import { describeDifference, LENGTH_COMPARER } from './property.utils.ts';

// CHECK-01, CHECK-06: the font size and line height of a text equal those of its role in the approved baseline.
export const compareRoleSize: Comparator = (context) => {
  const roles = new Map(context.contract.roles.map((role) => [role.name, role]));
  return context.measurement.texts.flatMap((text) => {
    if (text.role === null) return [];
    const role = roles.get(text.role);
    if (!role) {
      return [
        finding(context, {
          rule: CHECK_ROLE_SIZE,
          policies: [POLICY_ROLE],
          selector: text.selector,
          message: `글자 "${text.text}" 의 역할 "${text.role}" 이 승인 기준에 없습니다`,
          fix: '승인 기준에 있는 역할 이름을 쓰거나, 새 역할을 승인 기준에 더해 사람이 승인하게 하세요',
        }),
      ];
    }
    const differences = [
      describeDifference('글자 크기', LENGTH_COMPARER, text.fontSize, role.fontSize),
      describeDifference('줄 높이', LENGTH_COMPARER, text.lineHeight, role.lineHeight),
    ].filter((difference): difference is string => difference !== undefined);
    if (differences.length === 0) return [];
    return [
      finding(context, {
        rule: CHECK_ROLE_SIZE,
        policies: [POLICY_ROLE, POLICY_TOLERANCE],
        selector: text.selector,
        message: `글자 "${text.text}" 이 역할 "${text.role}" 의 값과 다릅니다: ${differences.join(', ')}`,
        fix: `이 글자가 역할 "${text.role}" 의 토큰(글자 크기와 줄 높이)을 쓰도록 하세요`,
      }),
    ];
  });
};

import type { BehaviorFailure, BehaviorTest } from '../../../../behavior/behavior.types.ts';
import { tabReached } from '../../../../behavior/behavior.utils.ts';

export const tests: BehaviorTest[] = [
  {
    id: 'B-03',
    title: '네이티브가 아닌 버튼의 role 과 tabindex',
    needs: ['state-non-native'],
    async run(context) {
      const selector = context.selectors['state-non-native'];
      if (selector === undefined) return [];
      const element = await context.probe.snapshot(selector);
      const problems: string[] = [];
      if (element?.role !== 'button') problems.push(`role="button" 이 없습니다(지금 ${element?.role ?? '없음'})`);
      if (element?.tabindex !== '0') problems.push(`tabindex="0" 이 없습니다(지금 ${element?.tabindex ?? '없음'})`);
      if (!tabReached(context.focusLog, 'state-non-native')) problems.push('Tab 으로 닿지 않습니다');
      const failures: BehaviorFailure[] = problems.map((problem) => ({
        message: `네이티브가 아닌 버튼: ${problem}`,
        fix: '네이티브가 아닌 요소로 버튼을 만들 때는 role="button" 과 tabindex="0" 을 달거나 네이티브 button 을 쓰세요',
        selector,
      }));
      return failures;
    },
  },
];

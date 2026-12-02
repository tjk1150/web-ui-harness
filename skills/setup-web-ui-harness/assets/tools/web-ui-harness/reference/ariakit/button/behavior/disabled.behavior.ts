import type { BehaviorFailure, BehaviorTest } from '../../../../behavior/behavior.types.ts';
import { tabReached } from '../../../../behavior/behavior.utils.ts';

export const tests: BehaviorTest[] = [
  {
    id: 'B-04',
    title: '네이티브 비활성 버튼',
    needs: ['state-native-disabled'],
    async run(context) {
      const selector = context.selectors['state-native-disabled'];
      if (selector === undefined) return [];
      const failures: BehaviorFailure[] = [];
      if (tabReached(context.focusLog, 'state-native-disabled')) {
        failures.push({ message: '네이티브 비활성 버튼에 Tab 이 멈춥니다. 건너뛰어야 합니다', fix: '비활성 버튼에는 disabled 속성을 쓰세요', selector });
      }
      await context.probe.resetClickCount(selector);
      await context.probe.scriptClick(selector);
      const clicks = await context.probe.clickCount(selector);
      if (clicks !== 0) {
        failures.push({ message: `네이티브 비활성 버튼의 클릭 처리기가 ${clicks} 번 불렸습니다. 반응이 없어야 합니다`, fix: '비활성 버튼에는 disabled 속성을 쓰세요', selector });
      }
      return failures;
    },
  },
  {
    id: 'B-05',
    title: '포커스 가능한 비활성 버튼',
    needs: ['state-focusable-disabled'],
    async run(context) {
      const selector = context.selectors['state-focusable-disabled'];
      if (selector === undefined) return [];
      const failures: BehaviorFailure[] = [];
      const element = await context.probe.snapshot(selector);
      if (element?.ariaDisabled !== 'true') {
        failures.push({ message: 'aria-disabled="true" 가 없습니다', fix: '포커스 가능한 비활성 버튼에 aria-disabled="true" 를 다세요', selector });
      }
      if (!tabReached(context.focusLog, 'state-focusable-disabled')) {
        failures.push({ message: '포커스 가능한 비활성 버튼에 Tab 이 멈추지 않습니다', fix: 'disabled 속성 대신 aria-disabled 를 쓰고 Tab 순서에 남기세요', selector });
      }
      await context.probe.resetClickCount(selector);
      await context.probe.focus(selector);
      await context.browser.press('Enter');
      await context.browser.press('Space');
      await context.probe.scriptClick(selector);
      const clicks = await context.probe.clickCount(selector);
      if (clicks !== 0) {
        failures.push({
          message: `포커스 가능한 비활성 버튼의 클릭 처리기가 Enter, Space, 클릭으로 ${clicks} 번 불렸습니다. 반응이 없어야 합니다`,
          fix: '동작 층이 aria-disabled="true" 인 버튼의 클릭과 키 입력을 막게 하세요',
          selector,
        });
      }
      return failures;
    },
  },
];

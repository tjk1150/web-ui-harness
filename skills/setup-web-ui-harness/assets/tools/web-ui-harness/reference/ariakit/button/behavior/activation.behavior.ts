import type { BehaviorContext, BehaviorFailure, BehaviorTest } from '../../../../behavior/behavior.types.ts';

// Presses one key on the focused button and returns how many times its click handler ran.
async function clicksAfter(context: BehaviorContext, selector: string, key: string): Promise<number> {
  await context.probe.resetClickCount(selector);
  await context.probe.focus(selector);
  await context.browser.press(key);
  return context.probe.clickCount(selector);
}

const ACTIVATION_FIX = '네이티브 button 으로 만들거나, 네이티브가 아니면 Enter 와 Space 를 눌렀을 때 클릭이 한 번 일어나도록 동작 층에 키 처리를 더하세요';

export const tests: BehaviorTest[] = [
  {
    id: 'B-01',
    title: 'Enter 와 Space 로 작동',
    needs: ['state-enabled', 'state-non-native'],
    async run(context) {
      const failures: BehaviorFailure[] = [];
      const targets = [
        { label: '네이티브 버튼', selector: context.selectors['state-enabled'] },
        { label: '네이티브가 아닌 버튼', selector: context.selectors['state-non-native'] },
      ];
      for (const { label, selector } of targets) {
        if (selector === undefined) continue;
        for (const [key, name, expected] of [['Enter', 'Enter', '누를 때'], ['Space', 'Space', '뗄 때']] as const) {
          const count = await clicksAfter(context, selector, key);
          if (count !== 1) {
            failures.push({
              message: `${label}에서 ${name} 를 ${expected} 클릭 처리기가 ${count} 번 불렸습니다. 한 번이어야 합니다`,
              fix: ACTIVATION_FIX,
              selector,
            });
          }
        }
      }
      return failures;
    },
  },
  {
    id: 'B-02',
    title: '네이티브 버튼의 type 기본값',
    needs: ['state-enabled'],
    async run(context) {
      const buttons = await context.probe.nativeButtons();
      return buttons
        .filter((button) => button.type === null)
        .map((button) => ({
          message: 'type 을 정하지 않은 네이티브 버튼이 있습니다. form 안에서 제출 버튼으로 동작합니다',
          fix: '동작 층이 button 에 type="button" 을 기본으로 달게 하세요',
          selector: button.selector,
        }));
    },
  },
];

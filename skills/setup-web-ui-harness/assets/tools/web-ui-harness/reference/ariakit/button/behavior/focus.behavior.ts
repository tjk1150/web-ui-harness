import type { BehaviorTest } from '../../../../behavior/behavior.types.ts';
import { hasVisibleFocusMark } from '../../../../behavior/behavior.utils.ts';
import type { SampleStateId } from '../../../../behavior/behavior.types.ts';

const FOCUSABLE_STATES: SampleStateId[] = ['state-enabled', 'state-focusable-disabled', 'state-non-native'];

export const tests: BehaviorTest[] = [
  {
    id: 'B-06',
    title: '키보드 포커스 표시',
    needs: ['state-enabled'],
    async run(context) {
      // Only buttons Tab reached are judged here. A button Tab cannot reach is B-03 or B-04's finding.
      return context.focusLog
        .filter((record) => FOCUSABLE_STATES.includes(record.state as SampleStateId) && !hasVisibleFocusMark(record))
        .map((record) => ({
          message: `Tab 으로 포커스를 받은 버튼(${record.state})에 보이는 외곽선이 없습니다. 키보드 사용자가 위치를 알 수 없습니다`,
          fix: '모양 층에서 :focus-visible 외곽선을 지우지 말고, 지운다면 대체 표시를 두세요',
          selector: `[data-uih-test-state="${record.state}"]`,
        }));
    },
  },
  {
    id: 'B-07',
    title: '눌림 표시 풀림',
    needs: ['state-non-native'],
    async run(context) {
      const selector = context.selectors['state-non-native'];
      if (selector === undefined) return [];
      const result = await context.probe.holdSpaceThenBlur(selector);
      // A button that shows no pressed mark has nothing to release; whether it reacts to Space at all is B-01's finding.
      if (result === null || !result.markedAfterBlur) return [];
      return [
        {
          message: 'Space 를 누른 채 포커스가 떠났는데 눌림 표시가 남아 있습니다',
          fix: '동작 층이 포커스를 잃을 때(blur) 눌림 표시를 지우게 하세요',
          selector,
        },
      ];
    },
  },
];

import { fileURLToPath } from 'node:url';

import type { SampleStateId } from './behavior.types.ts';

export const BUTTON_COMPONENT = 'button';
// The answer-key bundle that holds the behavior tests (architecture 7).
export const DEFAULT_BUNDLE_ROOT = fileURLToPath(new URL('../reference/ariakit/', import.meta.url));

export const BEHAVIOR_POLICY = 'REF-03';
export const MISSING_SAMPLE_RULE = '견본 부족';

export const BUTTON_PART_SELECTOR = '[data-uih-part="button"]';
// The runner marks the first button of each sample state with this attribute so tests can find it again.
export const TEST_STATE_ATTRIBUTE = 'data-uih-test-state';
// Attributes a button may use to show it is pressed (a Space press that has not been released).
export const PRESSED_MARKS = ['data-pressed', 'data-active'];

export const STATE_IDS: Record<'enabled' | 'nativeDisabled' | 'focusableDisabled' | 'nonNative', SampleStateId> = {
  enabled: 'state-enabled',
  nativeDisabled: 'state-native-disabled',
  focusableDisabled: 'state-focusable-disabled',
  nonNative: 'state-non-native',
};

// How the sample states are named to the person who has to add the missing one.
export const STATE_LABELS: Record<SampleStateId, string> = {
  'state-enabled': '사용 가능한 네이티브 버튼',
  'state-native-disabled': '네이티브 비활성 버튼',
  'state-focusable-disabled': '포커스 가능한 비활성 버튼',
  'state-non-native': '네이티브가 아닌 버튼',
};

export const FOCUSABLE_SELECTOR = 'a[href],button,input,select,textarea,[tabindex]';

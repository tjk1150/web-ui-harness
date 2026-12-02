import { LENGTH_TOLERANCE_PX } from '../contract/contract.constants.ts';

// CHECK-06: lengths within 0.5px are the same length; colors must be exactly the same.
export const RENDER_LENGTH_TOLERANCE_PX = LENGTH_TOLERANCE_PX;

// The check names of architecture 6.2, used as the `rule` of a finding.
export const CHECK_ROLE_PRESENT = '역할 있음';
export const CHECK_ROLE_SIZE = '역할 크기';
export const CHECK_REASON_RELATION = '이유의 관계';
export const CHECK_BUTTON_MARK = '버튼 표시';
export const CHECK_BUTTON_VALUES = '버튼 값';
export const CHECK_SIZE_RELATION = '크기 사이 관계';
// Architecture 5.3: a different font is caught on its own, because 1lh and 1cap depend on it.
export const CHECK_FONT = '글꼴';
// The screen's root element is missing, so nothing on it can be judged.
export const CHECK_SCREEN = '화면 찾기';

export const POLICY_ROLE = 'CHECK-01';
export const POLICY_VALUES = 'CHECK-02';
export const POLICY_BUTTON_MARK = 'CHECK-04';
export const POLICY_ROLE_PRESENT = 'CHECK-05';
export const POLICY_TOLERANCE = 'CHECK-06';
export const POLICY_REFERENCE = 'REF-01';

// The marks the specimen app puts on text and buttons (D-025).
export const ROLE_ATTRIBUTE = 'data-uih-role';
export const PART_ATTRIBUTE = 'data-uih-part';
export const SIZE_ATTRIBUTE = 'data-uih-size';
export const VARIANT_ATTRIBUTE = 'data-uih-variant';
export const BUTTON_PART = 'button';
export const BUTTON_SELECTOR = `button, [role="button"], [${PART_ATTRIBUTE}="${BUTTON_PART}"]`;
export const IGNORED_TAGS = ['script', 'style', 'noscript', 'template', 'head'];

// The viewport height has no effect on the values; widths come from the config.
export const MEASURE_HEIGHT_PX = 800;

export const MESSAGE_DIGITS = 3;

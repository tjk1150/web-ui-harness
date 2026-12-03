import type { FitOutcome } from './contract.types.ts';

export const COMPONENT_BUTTON = 'button';
export const SHARED_REFERENCE_DIR = 'shared';

// CHECK-06: lengths within 0.5px are the same length.
export const LENGTH_TOLERANCE_PX = 0.5;
// REF-01: the vertical padding relation is `round(k_py * font_size, 1px)`, so px values are whole.
export const PADDING_ROUND_STEP_PX = 1;

export const RELATION_PADDING_BLOCK = 'padding-block';
export const RELATION_PADDING_INLINE = 'padding-inline';
export const RELATION_HEIGHT = 'height';

// REF-01: the gap between line height and cap height, the extra inline padding's unit (architecture 5.3).
export const LINE_CAP_GAP_EXPRESSION = 'calc(1lh - 1cap)';

export const BUTTON_FIELD_PADDING_BLOCK = 'paddingBlock';
export const BUTTON_FIELD_PADDING_INLINE = 'paddingInline';
export const BUTTON_FIELD_HEIGHT = 'height';

export const COEFFICIENT_PADDING_BLOCK = 'k_py';
export const COEFFICIENT_PADDING_INLINE = 's';

// Page the browser-side calc evaluator runs on; it needs only a document body.
export const CALC_PAGE_URL = 'about:blank';

export const MESSAGE_DIGITS = 3;

// kb: 규칙 아님 (계산기가 맞출 것이 없을 때 돌려주는 빈 결과)
export const EMPTY_FIT: FitOutcome = { coefficients: {}, conflicts: [], warnings: [] };

// A value key for a text role's font size, as in role:title.fontSize.
export const FONT_SIZE_REF = /^role:([^.\s]+)\.fontSize$/;

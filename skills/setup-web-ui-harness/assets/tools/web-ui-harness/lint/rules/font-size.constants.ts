// CSS-wide keywords that carry no size of their own, so they are not a raw value.
export const CSS_WIDE_KEYWORDS = ['inherit', 'initial', 'unset', 'revert', 'revert-layer'];

// Style object keys that set a font size, in JSX `style={{ ... }}`.
export const FONT_SIZE_STYLE_KEYS = ['fontSize', 'font-size'];
export const FONT_SIZE_CSS_PROPERTY = 'font-size';

// `var(--name)` with no fallback. A fallback is a raw value in disguise, so it does not match.
export const VAR_REFERENCE_PATTERN = /^var\(\s*(--[\w-]+)\s*\)$/;

// A number with an optional unit, the form of a Tailwind arbitrary text-size value (`text-[15px]`, `text-[1.5rem]`).
export const LENGTH_VALUE_PATTERN = /^-?\d*\.?\d+[a-z%]*$/i;
export const LENGTH_HINT_PREFIX = 'length:';
// `text-[...]` as a class, after nothing, whitespace, a variant colon, or an important mark.
export const ARBITRARY_TEXT_PATTERN = /(?:^|[\s:!])text-\[([^\]]+)\]/g;

export const FONT_SIZE_MESSAGES = {
  rawValue:
    'CHECK-01 위반: 글자 크기를 값 "{{value}}" 로 직접 썼습니다. 글자 크기는 값이 아니라 역할이 정합니다. ' +
    '고치는 법: 글자에 역할(data-uih-role 이나 역할 컴포넌트)을 주고, 크기는 승인 기준의 역할 토큰 var(--...) 로 정하세요.',
  notRoleToken:
    'CHECK-01 위반: 모양 층에서 글자 크기를 "{{value}}" 로 썼지만, 승인 기준의 역할 토큰이 아닙니다. ' +
    '고치는 법: 승인 기준에 있는 역할 토큰(예: var(--text-label))으로 바꾸세요. 크기를 바꾸고 싶으면 기준 변경을 제안하고 사람이 승인합니다.',
};

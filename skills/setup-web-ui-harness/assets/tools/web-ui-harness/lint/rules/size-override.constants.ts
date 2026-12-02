// Style keys that override a button's height, padding, font size, or radius, in camelCase and kebab-case.
// Margin is not here: it places the button on the screen and is not a value of the button contract.
export const OVERRIDE_STYLE_KEYS = [
  'height',
  'minHeight',
  'maxHeight',
  'padding',
  'paddingTop',
  'paddingRight',
  'paddingBottom',
  'paddingLeft',
  'paddingBlock',
  'paddingInline',
  'paddingBlockStart',
  'paddingBlockEnd',
  'paddingInlineStart',
  'paddingInlineEnd',
  'fontSize',
  'borderRadius',
  'borderTopLeftRadius',
  'borderTopRightRadius',
  'borderBottomLeftRadius',
  'borderBottomRightRadius',
  'borderStartStartRadius',
  'borderStartEndRadius',
  'borderEndStartRadius',
  'borderEndEndRadius',
];

export const STYLE_ATTRIBUTE = 'style';
export const CLASS_ATTRIBUTES = ['className', 'class'];

// A Tailwind utility after its variants (`md:`, `[&>svg]:`) and an important mark: height, padding, radius.
export const SIZE_UTILITY_PATTERN =
  /^(?:(?:[\w-]+|\[[^\]]+\]):)*!?(?:min-h|max-h|h|p|px|py|pt|pr|pb|pl|ps|pe|rounded(?:-(?:t|r|b|l|s|e|tl|tr|bl|br|ss|se|ee|es))?)(?:-[^\s]+)?$/;
// `text-lg`, `text-2xl`, `text-[15px]`: a size. `text-red-500` and `text-center` are not.
export const TEXT_SIZE_UTILITY_PATTERN =
  /^(?:(?:[\w-]+|\[[^\]]+\]):)*!?text-(?:xs|sm|base|lg|xl|[2-9]xl|\[(?:length:)?-?\d*\.?\d+[a-z%]*\])$/i;

export const SIZE_OVERRIDE_MESSAGE =
  'CHECK-02 위반: 제품 층 버튼 <{{name}}> 에서 {{what}} 을(를) {{how}} 로 덮어썼습니다. ' +
  '높이, 여백, 글자 크기, 반경은 승인한 시안의 값이어야 합니다. ' +
  '고치는 법: 덮어쓰기를 지우고 size 와 variant 로 고르세요. 맞는 크기가 없으면 크기를 새로 제안하고 사람이 승인합니다.';

import type { CheckStage } from './report.types.ts';

// Policy numbers inside a lint message, such as "CHECK-02 위반: ...".
export const POLICY_PATTERN = /\b(?:CHECK|REF|BASE)-\d{2}\b/g;
// Rules write their fix after this marker when the fix is a separate sentence.
export const FIX_MARKER = '고치는 법:';

// A file the parser could not read has no rule id. The harness cannot judge its layers, so it counts under CHECK-04.
export const PARSE_ERROR_RULE = '구문 오류';
export const PARSE_ERROR_POLICIES: readonly string[] = ['CHECK-04'];
export const PARSE_ERROR_FIX = '파일의 문법 오류를 고친 뒤 다시 검사하세요';

// What a lint rule says when its own message names no policy or fix. Judgement: layer rules are CHECK-04 (policy/check.md).
export const DEFAULT_LINT_POLICIES: readonly string[] = ['CHECK-04'];
export const DEFAULT_LINT_FIX = '메시지의 안내대로 고친 뒤 다시 검사하세요. 기준을 바꾸고 싶으면 사람이 approve 명령으로 승인합니다';
export const LINT_RULE_FIXES: Readonly<Record<string, string>> = {
  'uih/no-raw-button': '화면에서는 제품 층 버튼을 가져와 쓰세요',
  'uih/layer-imports': '제품 층이 모양·동작 층을 가져오고, 앱 코드는 제품 층만 가져오게 import 를 고치세요',
  'uih/layer-values': '길이·색 값은 모양 층의 토큰으로 옮기세요',
};

export const STAGE_LABELS: Readonly<Record<CheckStage, string>> = {
  hash: '승인 해시 대조',
  contract: '계약 계산',
  lint: '정적 검사',
  render: '렌더 값 검사',
  behavior: '동작 시험',
};

export const NO_LOCATION_LABEL = '(위치 없음)';
export const SEVERITY_LABEL = 'error';

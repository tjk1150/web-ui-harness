// kb: 규칙 아님 (승인 화면의 문구와 칸 이름. 정책이 정한 값은 없고 가장 단순한 것을 골랐다)
export const APPROVE_PHRASE_PREFIX = '승인';
export const APPROVE_PHRASE_HASH_LENGTH = 8;
export const MAX_RESOLVE_ROUNDS = 5;
export const EXCEPTION_EVIDENCE = 'approve:승인 화면에서 사람이 골랐다';

// The answer-key relation id of a conflict mapped to the button field it is about.
export const CONFLICT_FIELDS: Readonly<Record<string, string>> = {
  'padding-block': 'paddingBlock',
  'padding-inline': 'paddingInline',
  height: 'height',
};

export const MESSAGES = {
  notInteractive: '승인은 사람이 대화형 터미널에서만 할 수 있습니다. 아무것도 쓰지 않았습니다(CHECK-03)',
  noProposal: '기준 제안이 없습니다: ui-harness/baseline.proposed.json',
  firstApproval: '처음 승인합니다. 지난 승인 기준이 없습니다.',
  noChange: '지난 승인 기준과 달라진 값이 없습니다.',
  noUnjudged: '판정 없는 이유가 없습니다.',
  noConflict: '관계 충돌이 없습니다.',
  unresolved: '고르지 않은 관계 충돌이 있어 승인하지 않았습니다. 아무것도 쓰지 않았습니다(CHECK-01)',
  tooManyRounds: '충돌을 고르는 일이 끝나지 않아 승인하지 않았습니다. 제안을 고친 뒤 다시 돌려 주세요',
  wrongPhrase: '확인 문구가 맞지 않아 승인하지 않았습니다. 아무것도 쓰지 않았습니다',
  decline: '승인하지 않는다',
} as const;

export const PROPOSED_BASELINE_PATH = 'ui-harness/baseline.proposed.json';
export const APPROVED_BASELINE_PATH = 'ui-harness/baseline.approved.json';
export const APPROVAL_PATH = 'ui-harness/approval.json';
export const HASH_ALGORITHM = 'sha256';

export const BASELINE_KEYS = ['design', 'screen', 'intent', 'roles', 'reasons', 'buttons', 'relations', 'exceptions'] as const;
export const REASON_ORIGINS = ['planning', 'ai-guess'] as const;
export const RELATION_KINDS = ['order', 'step', 'ratio', 'equal', 'none'] as const;
// The fields each relation kind needs, in the order a reader names them.
export const RELATION_FIELDS = {
  order: ['greater', 'lesser'],
  step: ['upper', 'lower'],
  ratio: ['numerator', 'denominator'],
  equal: ['a', 'b'],
  none: [],
} as const;

export const ROLE_NUMBER_FIELDS = ['fontSize', 'lineHeight'] as const;
export const BUTTON_NUMBER_FIELDS = ['height', 'paddingBlock', 'paddingInline', 'radius', 'borderWidth'] as const;
export const BUTTON_TEXT_FIELDS = ['color', 'background', 'fontFamily'] as const;

// role:<name> names a text role (step relations), role:<name>.<field> and button:<size>/<variant>.<field> name one value.
export const ROLE_REF_PATTERN = /^role:([^.\s]+)$/;
export const ROLE_VALUE_REF_PATTERN = /^role:([^.\s]+)\.([A-Za-z]+)$/;
// BASE-01: evidence measured in a config state names it, as in capture@menu-open:#menu li.
export const STATE_EVIDENCE_PREFIX = 'capture@';
export const STATE_EVIDENCE_PATTERN = /^capture@([\p{L}\p{N}_-]+):\s*\S/u;
export const BUTTON_VALUE_REF_PATTERN = /^button:([^/\s]+)\/([^.\s]+)\.([A-Za-z]+)$/;

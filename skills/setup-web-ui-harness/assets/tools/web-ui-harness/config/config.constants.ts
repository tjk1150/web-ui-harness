import type { LayerName } from './config.types.ts';

export const CONFIG_PATH = 'ui-harness/config.json';
export const CONFIG_KEYS = ['design', 'screens', 'specimen', 'layers'] as const;
// The three button layers of CHECK-04.
export const LAYER_NAMES: readonly LayerName[] = ['behavior', 'appearance', 'product'];
export const ALLOWED_URL_PROTOCOLS = ['http:', 'https:', 'file:'];

// BASE-01: a state name becomes part of a capture file name, so it is letters, digits, "-" and "_" only.
export const STATE_NAME_PATTERN = /^[\p{L}\p{N}_-]+$/u;
// The fields of each state action kind, the kind's own field first.
export const STATE_ACTION_FIELDS = {
  click: ['click'],
  addClass: ['addClass', 'class'],
  setAttribute: ['setAttribute', 'name', 'value'],
} as const;

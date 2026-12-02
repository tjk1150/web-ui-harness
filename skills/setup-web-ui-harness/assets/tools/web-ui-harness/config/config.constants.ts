import type { LayerName } from './config.types.ts';

export const CONFIG_PATH = 'ui-harness/config.json';
export const CONFIG_KEYS = ['design', 'screens', 'specimen', 'layers'] as const;
// The three button layers of CHECK-04.
export const LAYER_NAMES: readonly LayerName[] = ['behavior', 'appearance', 'product'];
export const ALLOWED_URL_PROTOCOLS = ['http:', 'https:', 'file:'];

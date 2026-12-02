import type { FileLayer } from './layers.types.ts';

// What each kind of file may import (CHECK-04, architecture 6.1). App code and screens are specimens too.
export const ALLOWED_IMPORT_LAYERS: Readonly<Record<FileLayer, readonly string[]>> = {
  app: ['product'],
  product: ['appearance', 'behavior'],
  appearance: ['appearance'],
  behavior: ['behavior'],
};

export const IMPORT_EXTENSIONS: readonly string[] = ['', '.ts', '.tsx', '.js', '.jsx', '.mjs', '.css'];
export const INDEX_FILES: readonly string[] = ['index.ts', 'index.tsx', 'index.js', 'index.jsx'];

export const RAW_BUTTON_TAG = 'button';
export const RAW_BUTTON_ROLE = 'button';

export const LENGTH_UNITS: readonly string[] = [
  'px', 'rem', 'em', 'ex', 'ch', 'pt', 'pc', 'cm', 'mm', 'in', 'vh', 'vw', 'vmin', 'vmax', 'svh', 'dvh', 'lvh', 'lh', 'rlh',
];
export const COLOR_FUNCTIONS: readonly string[] = ['rgb', 'rgba', 'hsl', 'hsla', 'hwb', 'lab', 'lch', 'oklab', 'oklch', 'color'];

// A number with a length unit, inside a string. The lookbehind keeps names such as "h2px" and "a-1px" out.
export const LENGTH_IN_TEXT = new RegExp(`(?<![\\w.-])-?(\\d*\\.?\\d+)(?:${LENGTH_UNITS.join('|')})\\b`, 'gi');
export const HEX_COLOR_IN_TEXT = /(?<![\w&])#(?:[0-9a-f]{8}|[0-9a-f]{6}|[0-9a-f]{4}|[0-9a-f]{3})\b/gi;
export const COLOR_FUNCTION_IN_TEXT = new RegExp(`\\b(?:${COLOR_FUNCTIONS.join('|')})\\(`, 'gi');

export const POLICY = 'CHECK-04';

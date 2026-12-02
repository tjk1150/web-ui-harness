import { fileURLToPath } from 'node:url';

export const BUTTON_APP_ROOT = fileURLToPath(new URL('./', import.meta.url));
export const SPECIMENS_ROOT = `${BUTTON_APP_ROOT}specimens`;
export const GOOD_SPECIMEN_ID = 'good';
// The two pages every specimen serves: the app screen and the behavior specimen screen (config.json).
export const SCREEN_PAGE = 'index.html';
export const SPECIMEN_PAGE = 'uih-specimen.html';
// Lengths match when they are within 0.5px (CHECK-06).
export const LENGTH_TOLERANCE = 0.5;

import type { BrowserName } from './browser.types.ts';

export const BROWSER_NAMES: readonly BrowserName[] = ['ego', 'playwright'];
export const EGO_COMMAND = 'ego-browser';
// ego-browser scripts print their result on one line after this marker, so notices on the same stream do not break parsing.
export const EGO_RESULT_MARKER = '__WEB_UI_HARNESS_RESULT__';
export const EGO_TASK_SPACE_PREFIX = 'web-ui-harness';
export const EGO_PAGE_LABEL = 'p1';
// Fixed so both adapters lay pages out the same way.
export const VIEWPORT = { width: 1280, height: 800 };

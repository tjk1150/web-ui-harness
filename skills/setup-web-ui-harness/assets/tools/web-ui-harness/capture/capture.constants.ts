import type { PageScriptOptions } from './capture.types.ts';

export const CAPTURE_DIR = 'ui-harness/capture';

export const PAGE_SCRIPT_OPTIONS: PageScriptOptions = {
  ignoredTags: ['script', 'style', 'link', 'meta', 'template', 'noscript', 'title', 'head', 'br'],
  // Pictures inside the screen are not measured (BASE-01).
  imageTags: ['img', 'picture', 'svg', 'canvas', 'video', 'object', 'embed', 'iframe'],
  proseTags: ['p', 'li', 'dd', 'dt', 'pre', 'code', 'blockquote', 'td', 'th', 'figcaption'],
  controlSelector: 'button, input, select, textarea, a[href], [role="button"]',
  // Computed values recorded for each element (architecture 5.1 step 3).
  styleProperties: [
    'font-size', 'line-height', 'font-weight', 'font-family',
    'padding-top', 'padding-right', 'padding-bottom', 'padding-left',
    'row-gap', 'column-gap',
    'border-top-left-radius', 'border-top-right-radius', 'border-bottom-right-radius', 'border-bottom-left-radius',
    'border-top-width', 'border-right-width', 'border-bottom-width', 'border-left-width',
    'color', 'background-color', 'border-top-color',
  ],
  // A token named like --text-title proposes the role "title" (BASE-01, D-020).
  rolePattern: '^--(?:[a-z0-9]+-)*?text-([a-z0-9]+(?:-[a-z0-9]+)*)$',
};

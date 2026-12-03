import type { PageScriptOptions } from './capture.types.ts';

export const CAPTURE_DIR = 'ui-harness/capture';

export const PAGE_SCRIPT_OPTIONS: PageScriptOptions = {
  ignoredTags: ['script', 'style', 'link', 'meta', 'template', 'noscript', 'title', 'head', 'br'],
  // Pictures inside the screen are not measured (BASE-01).
  imageTags: ['img', 'picture', 'svg', 'canvas', 'video', 'object', 'embed', 'iframe'],
  proseTags: ['p', 'li', 'dd', 'dt', 'pre', 'code', 'blockquote', 'td', 'th', 'figcaption'],
  controlSelector: 'button, input, select, textarea, a[href], [role="button"]',
  // Button candidates by class name are only proposals; a person picks the buttons for the baseline (BASE-01).
  buttonClassPattern: '^(?:[a-z0-9]+-)*(?:btn|button)(?:-{1,2}[a-z0-9]+)*$',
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
  // CHECK-06: lengths within 0.5px are the same length.
  sizeTolerancePx: 0.5,
};

// Text style properties whose tokens a text style group lists.
export const TEXT_STYLE_TOKEN_PROPERTIES = ['font-size', 'line-height', 'font-weight', 'font'];

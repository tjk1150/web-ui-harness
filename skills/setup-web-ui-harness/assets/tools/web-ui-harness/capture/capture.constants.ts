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
  // Rules that need one of these interaction states record their token uses per state, apart from the default (D-049).
  stateClasses: ['hover', 'focus', 'focus-visible', 'active'],
};

// BASE-01 (D-036): a token that a screen element's font-size or font reads proposes a role named after what is left
// once these size prefixes are taken off the front. Longer prefixes come first so "font-size" wins over "font".
export const ROLE_SIZE_PREFIXES = ['font-size', 'typography', 'text', 'font', 'type', 'size', 'fs'];
export const ROLE_TOKEN_PROPERTIES = ['font-size', 'font'];
// BASE-01 (D-037): only a token whose value is a length proposes a role, so a font name, weight or unitless line
// height that the font shorthand reads does not. A length is a number with a unit, or a calc, clamp, min or max form.
export const LENGTH_VALUE_PATTERN = /^(?:-?(?:\d+\.?\d*|\.\d+)[a-z%]+|(?:calc|clamp|min|max)\(.*\))$/i;

// Text style properties whose tokens a text style group lists.
export const TEXT_STYLE_TOKEN_PROPERTIES = ['font-size', 'line-height', 'font-weight', 'font'];

// The end of a temporary record file this command writes before replacing a record: <record>.tmp-<pid> (BASE-01).
export const TEMP_FILE_PATTERN = /^\.tmp-(\d+)$/;

// How many times capture stops new animations before measuring anyway: the end of one can start another (D-045).
export const SETTLE_PASSES = 5;

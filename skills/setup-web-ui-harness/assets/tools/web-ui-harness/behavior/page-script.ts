import type { ElementSnapshot, FocusRecord, PressProbeResult, SampleStateId } from './behavior.types.ts';

// Functions that run inside the page. Each must be self-contained: ego-browser sends its source text, so it
// cannot use anything from this module. Everything it needs arrives through its one JSON argument.

export interface TagArg {
  partSelector: string;
  attribute: string;
  ids: { enabled: SampleStateId; nativeDisabled: SampleStateId; focusableDisabled: SampleStateId; nonNative: SampleStateId };
}

// Sorts every button into a sample state, marks the first of each state, and returns how many there are per state.
export const tagStatesInPage = (arg: TagArg): Record<string, number> => {
  const counts: Record<string, number> = {};
  for (const id of Object.values(arg.ids)) counts[id] = 0;
  for (const element of Array.from(document.querySelectorAll<HTMLElement>(arg.partSelector))) {
    element.removeAttribute(arg.attribute);
    let state: string;
    if (element.tagName === 'A' || element.tagName === 'INPUT') continue;
    if (element.tagName !== 'BUTTON') state = arg.ids.nonNative;
    else if ((element as HTMLButtonElement).disabled) state = arg.ids.nativeDisabled;
    else if (element.getAttribute('aria-disabled') === 'true') state = arg.ids.focusableDisabled;
    else state = arg.ids.enabled;
    counts[state] += 1;
    if (!document.querySelector(`[${arg.attribute}="${state}"]`)) element.setAttribute(arg.attribute, state);
  }
  return counts;
};

// Starts recording every focus change and returns how many Tab presses walk the whole page.
export const startFocusLogInPage = (arg: { attribute: string; focusable: string }): number => {
  const log: unknown[] = [];
  (window as unknown as { uihFocusLog: unknown[] }).uihFocusLog = log;
  document.addEventListener(
    'focusin',
    (event) => {
      const target = event.target as HTMLElement;
      const style = getComputedStyle(target);
      log.push({
        state: target.getAttribute(arg.attribute) ?? '',
        tag: target.tagName.toLowerCase(),
        outlineStyle: style.outlineStyle,
        outlineWidth: parseFloat(style.outlineWidth),
        boxShadow: style.boxShadow,
      });
    },
    true
  );
  (document.activeElement as HTMLElement | null)?.blur?.();
  return document.querySelectorAll(arg.focusable).length + 1;
};

export const readFocusLogInPage = (): FocusRecord[] => (window as unknown as { uihFocusLog: FocusRecord[] }).uihFocusLog;

export const snapshotInPage = (arg: { selector: string }): ElementSnapshot | null => {
  const element = document.querySelector(arg.selector);
  if (!element) return null;
  return {
    tag: element.tagName.toLowerCase(),
    type: element.getAttribute('type'),
    role: element.getAttribute('role'),
    tabindex: element.getAttribute('tabindex'),
    ariaDisabled: element.getAttribute('aria-disabled'),
    disabled: (element as HTMLButtonElement).disabled === true,
  };
};

// Every native button of the part, each with a selector that finds it again (a position mark the runner adds).
export const nativeButtonsInPage = (arg: { partSelector: string }): (ElementSnapshot & { selector: string })[] =>
  Array.from(document.querySelectorAll<HTMLElement>(arg.partSelector))
    .map((element, index) => ({ element, index }))
    .filter((item) => item.element.tagName === 'BUTTON')
    .map((item) => {
      item.element.setAttribute('data-uih-test-index', String(item.index));
      return item;
    })
    .map((item) => ({
      selector: `[data-uih-test-index="${item.index}"]`,
      tag: 'button',
      type: item.element.getAttribute('type'),
      role: item.element.getAttribute('role'),
      tabindex: item.element.getAttribute('tabindex'),
      ariaDisabled: item.element.getAttribute('aria-disabled'),
      disabled: (item.element as HTMLButtonElement).disabled === true,
    }));

// The counter lives on the element, so it never clashes with the page's own code.
export const resetClickCountInPage = (arg: { selector: string }): void => {
  const element = document.querySelector<HTMLElement & { uihClicks?: number; uihCounting?: boolean }>(arg.selector);
  if (!element) return;
  element.uihClicks = 0;
  if (!element.uihCounting) {
    element.uihCounting = true;
    element.addEventListener('click', () => {
      element.uihClicks = (element.uihClicks ?? 0) + 1;
    });
  }
};

export const clickCountInPage = (arg: { selector: string }): number =>
  document.querySelector<HTMLElement & { uihClicks?: number }>(arg.selector)?.uihClicks ?? 0;

// ego-browser refuses to focus an aria-disabled element through its own focus call, so tests focus by script.
export const focusInPage = (arg: { selector: string }): void => {
  document.querySelector<HTMLElement>(arg.selector)?.focus();
};

export const scriptClickInPage = (arg: { selector: string }): void => {
  document.querySelector<HTMLElement>(arg.selector)?.click();
};

export const holdSpaceThenBlurInPage = (arg: { selector: string; marks: string[] }): PressProbeResult | null => {
  const element = document.querySelector<HTMLElement>(arg.selector);
  if (!element) return null;
  const isMarked = () => arg.marks.some((mark) => element.hasAttribute(mark)) || element.matches(':active');
  element.focus();
  element.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', code: 'Space', bubbles: true, cancelable: true }));
  const marked = isMarked();
  element.blur();
  return { marked, markedAfterBlur: isMarked() };
};

import type { BrowserPort } from '../browser/browser.types.ts';
import { BUTTON_PART_SELECTOR, FOCUSABLE_SELECTOR, PRESSED_MARKS, STATE_IDS, TEST_STATE_ATTRIBUTE } from './behavior.constants.ts';
import type { BehaviorContext, FocusRecord, PageProbe, SampleStateId } from './behavior.types.ts';
import {
  clickCountInPage,
  focusInPage,
  holdSpaceThenBlurInPage,
  nativeButtonsInPage,
  readFocusLogInPage,
  resetClickCountInPage,
  scriptClickInPage,
  snapshotInPage,
  startFocusLogInPage,
  tagStatesInPage,
} from './page-script.ts';

export function createProbe(browser: BrowserPort): PageProbe {
  return {
    snapshot: (selector) => browser.evaluate(snapshotInPage, { selector }),
    nativeButtons: () => browser.evaluate(nativeButtonsInPage, { partSelector: BUTTON_PART_SELECTOR }),
    resetClickCount: (selector) => browser.evaluate(resetClickCountInPage, { selector }),
    clickCount: (selector) => browser.evaluate(clickCountInPage, { selector }),
    focus: (selector) => browser.evaluate(focusInPage, { selector }),
    scriptClick: (selector) => browser.evaluate(scriptClickInPage, { selector }),
    holdSpaceThenBlur: (selector) => browser.evaluate(holdSpaceThenBlurInPage, { selector, marks: PRESSED_MARKS }),
  };
}

export function stateSelector(state: SampleStateId): string {
  return `[${TEST_STATE_ATTRIBUTE}="${state}"]`;
}

// Marks the first button of each sample state in the open page. The selectors cover only the states the page has.
export async function tagSampleStates(browser: BrowserPort): Promise<Partial<Record<SampleStateId, string>>> {
  const counts = await browser.evaluate(tagStatesInPage, { partSelector: BUTTON_PART_SELECTOR, attribute: TEST_STATE_ATTRIBUTE, ids: STATE_IDS });
  const selectors: Partial<Record<SampleStateId, string>> = {};
  for (const [state, count] of Object.entries(counts)) {
    if (count > 0) selectors[state as SampleStateId] = stateSelector(state as SampleStateId);
  }
  return selectors;
}

// Presses Tab through the whole page from the start and returns what got focus, in order.
export async function walkTabOrder(browser: BrowserPort): Promise<FocusRecord[]> {
  const presses = await browser.evaluate(startFocusLogInPage, { attribute: TEST_STATE_ATTRIBUTE, focusable: FOCUSABLE_SELECTOR });
  for (let count = 0; count < presses; count += 1) await browser.press('Tab');
  return browser.evaluate(readFocusLogInPage, null);
}

export async function createContext(browser: BrowserPort, specimenUrl: string): Promise<BehaviorContext> {
  const selectors = await tagSampleStates(browser);
  const focusLog = await walkTabOrder(browser);
  return { browser, specimenUrl, selectors, focusLog, probe: createProbe(browser) };
}

// Whether Tab reached the first button of this state while walking the page.
export function tabReached(focusLog: readonly FocusRecord[], state: SampleStateId): boolean {
  return focusLog.some((record) => record.state === state);
}

// A focus mark is visible when the outline is drawn or a shadow stands in for it.
export function hasVisibleFocusMark(record: FocusRecord): boolean {
  const outline = record.outlineStyle !== 'none' && record.outlineWidth > 0;
  return outline || (record.boxShadow !== '' && record.boxShadow !== 'none');
}

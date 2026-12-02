import type { BrowserPort } from '../browser/browser.types.ts';
import { evaluateCalcInPage } from './calc-page-script.ts';
import { CALC_PAGE_URL } from './contract.constants.ts';
import type { CalcEvaluator } from './contract.types.ts';

// Evaluates CSS calc() expressions in a real browser through the connection (ego or Playwright).
export function createBrowserCalc(browser: BrowserPort): CalcEvaluator {
  let ready: Promise<void> | undefined;
  return async (requests) => {
    if (requests.length === 0) return [];
    ready ??= browser.goto(CALC_PAGE_URL);
    await ready;
    return browser.evaluate(evaluateCalcInPage, requests);
  };
}

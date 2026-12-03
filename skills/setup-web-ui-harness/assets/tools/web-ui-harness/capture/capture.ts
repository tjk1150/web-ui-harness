import { setTimeout as delay } from 'node:timers/promises';

import type { BrowserPort } from '../browser/browser.types.ts';
import type { DesignState } from '../config/config.types.ts';
import { PAGE_SCRIPT_OPTIONS, SETTLE_PASSES } from './capture.constants.ts';
import type { CaptureOptions, CaptureResult, PageInspection } from './capture.types.ts';
import {
  animationWarnings,
  groupTextStyles,
  mixedRegionWarnings,
  rankRegions,
  scaledWarnings,
  tokenValueWarnings,
  withRolesFromUse,
} from './capture.utils.ts';
import { animatedElements, applyStateAction, missingSelectors, settleAnimations, waitForFrames } from './state-page-script.ts';
import { inspectPage } from './page-script.ts';

// Does the state's actions in order. Each selector is checked just before its action, so a later action may point at
// what an earlier one opened, and a wrong selector fails at once instead of waiting for an element that never comes (BASE-01).
async function enterState(browser: BrowserPort, state: DesignState): Promise<void> {
  for (const action of state.actions) {
    const missing = await browser.evaluate(missingSelectors, [action]);
    if (missing.length > 0) throw new Error(`상태 ${state.name} 의 동작이 가리키는 요소가 없습니다: ${missing.join(', ')}`);
    if ('click' in action) await browser.click(action.click);
    else await browser.evaluate(applyStateAction, action);
  }
  await browser.evaluate(waitForFrames, null);
}

// Animations change sizes from moment to moment, so they are stopped before anything is measured (D-045). The end of
// one can start another (an animationend handler opening a panel with a transition), so stopping repeats until a pass
// finds nothing new, at most SETTLE_PASSES times. `moving` is true when animations were still starting at the last pass.
// The counts are of elements with a CSS animation, which stay the same whenever the design is measured.
async function settle(browser: BrowserPort): Promise<{ elements: number; endless: number; moving: boolean }> {
  for (let pass = 0; pass < SETTLE_PASSES; pass += 1) {
    const settled = await browser.evaluate(settleAnimations, null);
    await browser.evaluate(waitForFrames, null);
    if (settled.finished + settled.held === 0) return { ...(await browser.evaluate(animatedElements, null)), moving: false };
  }
  return { ...(await browser.evaluate(animatedElements, null)), moving: true };
}

// The fixed capture flow (architecture 5.1): open the design, list region candidates and tokens, pick the screen,
// measure only the screen. Pictures in the screen are reported as unmeasurable, never guessed (BASE-01).
export async function captureDesign(browser: BrowserPort, url: string, options: CaptureOptions = {}): Promise<CaptureResult> {
  await browser.goto(url);
  if (options.state) await enterState(browser, options.state);
  if (options.waitMs) await delay(options.waitMs);
  const settled = await settle(browser);
  const overview = await browser.evaluate(inspectPage, { options: PAGE_SCRIPT_OPTIONS, screenSelector: null });
  const ranked = rankRegions(overview.regions);
  const screenSelector = options.screenSelector ?? ranked[0]?.selector;
  if (screenSelector === undefined) throw new Error(`시안에서 영역 후보를 찾지 못했습니다: ${url}`);
  const detail: PageInspection = await browser.evaluate(inspectPage, { options: PAGE_SCRIPT_OPTIONS, screenSelector });
  if (!detail.measurement?.found) throw new Error(`화면 선택자에 맞는 요소가 없습니다: ${screenSelector}`);
  const { elements, unmeasurable } = detail.measurement;
  return {
    url,
    state: options.state?.name ?? null,
    regions: ranked.map((region) => ({ ...region, chosen: region.selector === screenSelector ? 'screen' : 'doc' })),
    screen: { selector: screenSelector, source: options.screenSelector === undefined ? 'candidate' : 'argument' },
    status: elements.some((element) => element.text !== '') ? 'measured' : 'unmeasurable',
    elements,
    unmeasurable,
    tokens: withRolesFromUse(overview.tokens, elements),
    textStyles: groupTextStyles(elements),
    warnings: [
      ...overview.warnings,
      ...animationWarnings(settled),
      ...mixedRegionWarnings(ranked, screenSelector),
      ...scaledWarnings(elements),
      ...tokenValueWarnings(elements, overview.tokens),
    ],
    meta: { browser: browser.name, capturedAt: new Date().toISOString() },
  };
}

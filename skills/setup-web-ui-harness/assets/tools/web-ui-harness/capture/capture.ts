import type { BrowserPort } from '../browser/browser.types.ts';
import type { DesignState } from '../config/config.types.ts';
import { PAGE_SCRIPT_OPTIONS } from './capture.constants.ts';
import type { CaptureOptions, CaptureResult, PageInspection } from './capture.types.ts';
import { groupTextStyles, mixedRegionWarnings, rankRegions, scaledWarnings, tokenValueWarnings, withRolesFromUse } from './capture.utils.ts';
import { applyStateAction, missingSelectors, waitForFrames } from './state-page-script.ts';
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

// The fixed capture flow (architecture 5.1): open the design, list region candidates and tokens, pick the screen,
// measure only the screen. Pictures in the screen are reported as unmeasurable, never guessed (BASE-01).
export async function captureDesign(browser: BrowserPort, url: string, options: CaptureOptions = {}): Promise<CaptureResult> {
  await browser.goto(url);
  if (options.state) await enterState(browser, options.state);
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
      ...mixedRegionWarnings(ranked, screenSelector),
      ...scaledWarnings(elements),
      ...tokenValueWarnings(elements, overview.tokens),
    ],
    meta: { browser: browser.name, capturedAt: new Date().toISOString() },
  };
}

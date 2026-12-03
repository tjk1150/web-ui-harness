import type { BrowserPort } from '../browser/browser.types.ts';
import { PAGE_SCRIPT_OPTIONS } from './capture.constants.ts';
import type { CaptureOptions, CaptureResult, PageInspection } from './capture.types.ts';
import { groupTextStyles, mixedRegionWarnings, rankRegions, scaledWarnings, tokenValueWarnings } from './capture.utils.ts';
import { inspectPage } from './page-script.ts';

// The fixed capture flow (architecture 5.1): open the design, list region candidates and tokens, pick the screen,
// measure only the screen. Pictures in the screen are reported as unmeasurable, never guessed (BASE-01).
export async function captureDesign(browser: BrowserPort, url: string, options: CaptureOptions = {}): Promise<CaptureResult> {
  await browser.goto(url);
  const overview = await browser.evaluate(inspectPage, { options: PAGE_SCRIPT_OPTIONS, screenSelector: null });
  const ranked = rankRegions(overview.regions);
  const screenSelector = options.screenSelector ?? ranked[0]?.selector;
  if (screenSelector === undefined) throw new Error(`시안에서 영역 후보를 찾지 못했습니다: ${url}`);
  const detail: PageInspection = await browser.evaluate(inspectPage, { options: PAGE_SCRIPT_OPTIONS, screenSelector });
  if (!detail.measurement?.found) throw new Error(`화면 선택자에 맞는 요소가 없습니다: ${screenSelector}`);
  const { elements, unmeasurable } = detail.measurement;
  return {
    url,
    regions: ranked.map((region) => ({ ...region, chosen: region.selector === screenSelector ? 'screen' : 'doc' })),
    screen: { selector: screenSelector, source: options.screenSelector === undefined ? 'candidate' : 'argument' },
    status: elements.some((element) => element.text !== '') ? 'measured' : 'unmeasurable',
    elements,
    unmeasurable,
    tokens: overview.tokens,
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

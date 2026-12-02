import { createBrowserCalc } from '../contract/calc.ts';
import { expectButtonValues } from '../contract/contract.ts';
import type { ExpectedButtonValues, SizeSpec } from '../contract/contract.types.ts';
import type { HarnessFinding } from '../report/report.types.ts';
import { compareScreen } from './compare-screen.ts';
import { measureScreenInPage } from './measure-page-script.ts';
import {
  BUTTON_SELECTOR,
  IGNORED_TAGS,
  MEASURE_HEIGHT_PX,
  PART_ATTRIBUTE,
  ROLE_ATTRIBUTE,
  SIZE_ATTRIBUTE,
  VARIANT_ATTRIBUTE,
} from './render.constants.ts';
import type { RenderContext, RenderInput, ScreenMeasurement } from './render.types.ts';

// Opens every screen of the config once per viewport width, measures it in the browser, and judges the numbers against
// the approved baseline and the contract (architecture 5.5 step 4, 6.2). Returns every problem found, in config order.
export async function checkRender(input: RenderInput): Promise<HarnessFinding[]> {
  const { config, baseline, contract, browser } = input;
  const measured: { url: string; width: number; measurement: ScreenMeasurement }[] = [];
  for (const screen of config.screens) {
    await browser.goto(screen.url);
    for (const width of screen.widths) {
      const measurement = await browser.evaluate(measureScreenInPage, {
        width,
        height: MEASURE_HEIGHT_PX,
        screenSelector: baseline.screen.selector,
        buttonSelector: BUTTON_SELECTOR,
        roleAttribute: ROLE_ATTRIBUTE,
        partAttribute: PART_ATTRIBUTE,
        sizeAttribute: SIZE_ATTRIBUTE,
        variantAttribute: VARIANT_ATTRIBUTE,
        ignoredTags: IGNORED_TAGS,
      });
      measured.push({ url: screen.url, width, measurement });
    }
  }

  // The contract's expected values need the browser's font metrics. That page replaces the screen, so it comes after
  // every measurement.
  const evaluate = createBrowserCalc(browser);
  const expectations = new Map<string, Promise<ExpectedButtonValues>>();
  const expectedValues = (spec: SizeSpec): Promise<ExpectedButtonValues> => {
    const key = JSON.stringify(spec);
    const known = expectations.get(key);
    if (known) return known;
    const created = expectButtonValues(contract, spec, evaluate);
    expectations.set(key, created);
    return created;
  };

  const findings: HarnessFinding[] = [];
  for (const entry of measured) {
    const context: RenderContext = { ...entry, contract, expectedValues };
    findings.push(...(await compareScreen(context)));
  }
  return findings;
}

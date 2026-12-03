import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { openBrowser } from '../browser/select.utils.ts';
import { serveFolder, type StaticServer } from '../browser/static-server.utils.ts';
import { measureScreenInPage } from './measure-page-script.ts';
import {
  BUTTON_SELECTOR,
  IGNORED_TAGS,
  MEASURE_HEIGHT_PX,
  PART_ATTRIBUTE,
  RENDER_LENGTH_TOLERANCE_PX,
  ROLE_ATTRIBUTE,
  SIZE_ATTRIBUTE,
  VARIANT_ATTRIBUTE,
} from './render.constants.ts';
import type { ScreenMeasurement } from './render.types.ts';

// A synthetic screen with the same text and button drawn plainly, under transform: scale(0.5) and under zoom: 0.5.
const fixtureRoot = fileURLToPath(new URL('../../../../../../fixtures/render-limits', import.meta.url));
const fixtureSkip = existsSync(fixtureRoot) ? false : '하네스 저장소의 fixtures/render-limits 가 없어 렌더 배율 시험을 건너뜁니다';

describe('렌더 검사는 길이를 스타일 값과 같은 배율 전 값으로 잰다(CHECK-02, CHECK-06)', { skip: fixtureSkip }, () => {
  let server: StaticServer;
  let measurement: ScreenMeasurement;
  before(async () => {
    server = await serveFolder(fixtureRoot);
    const browser = await openBrowser('playwright');
    try {
      await browser.goto(`${server.url}/scaled.html`);
      measurement = await browser.evaluate(measureScreenInPage, {
        width: 1280,
        height: MEASURE_HEIGHT_PX,
        screenSelector: '#screen',
        buttonSelector: BUTTON_SELECTOR,
        roleAttribute: ROLE_ATTRIBUTE,
        partAttribute: PART_ATTRIBUTE,
        sizeAttribute: SIZE_ATTRIBUTE,
        variantAttribute: VARIANT_ATTRIBUTE,
        ignoredTags: IGNORED_TAGS,
      });
    } finally {
      await browser.close();
    }
  });
  after(() => server.close());

  const near = (actual: number, expected: number, label: string) =>
    assert.ok(Math.abs(actual - expected) <= RENDER_LENGTH_TOLERANCE_PX, `${label}: ${actual} 이 ${expected} 와 다릅니다`);

  test('transform 이나 zoom 안의 버튼 높이도 배율 전 40px 로 잰다', () => {
    const heights = Object.fromEntries(measurement.buttons.map((button) => [button.selector, button.height]));
    near(heights['#plain-btn'], 40, '#plain-btn');
    near(heights['#scaled-btn'], 40, '#scaled-btn');
    near(heights['#zoomed-btn'], 40, '#zoomed-btn');
  });

  test('줄 높이가 normal 인 글자도 배율과 상관없이 같은 줄 높이로 잰다', () => {
    const lineHeights = Object.fromEntries(measurement.texts.map((text) => [text.selector, text.lineHeight]));
    const plain = lineHeights['#plain-text'];
    assert.ok(plain > 15, String(plain));
    near(lineHeights['#scaled-text'], plain, '#scaled-text');
    // Under zoom the browser lays out a "normal" line from the shrunk font (7.5px gives 9px, so 18px before zoom), and
    // its own computed height says 18px. That 1px is the layout, not the measurement; the defect was reading 9px.
    const zoomed = lineHeights['#zoomed-text'];
    assert.ok(Math.abs(zoomed - plain) <= 1, `#zoomed-text: ${zoomed} 이 ${plain} 와 1px 넘게 다릅니다`);
  });
});

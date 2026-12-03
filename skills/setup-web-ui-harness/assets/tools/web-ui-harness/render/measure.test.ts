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
  // The painted height of the plain inline button on the page itself, where nothing scales it.
  let inlinePainted = 0;
  before(async () => {
    server = await serveFolder(fixtureRoot);
    const browser = await openBrowser('playwright');
    try {
      await browser.goto(`${server.url}/scaled.html`);
      inlinePainted = await browser.evaluate(() => document.getElementById('plain-inline-btn')!.getBoundingClientRect().height, null);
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

  test('줄 높이가 normal 인 버튼도 zoom 안에서 같은 높이로 잰다', () => {
    const heights = Object.fromEntries(measurement.buttons.map((button) => [button.selector, button.height]));
    near(heights['#zoomed-normal-btn'], heights['#plain-normal-btn'], '#zoomed-normal-btn');
  });

  test('높이가 auto 인 inline 버튼은 정수로 깎지 않고, 배율과 상관없이 같은 높이로 잰다', () => {
    assert.notEqual(inlinePainted, Math.round(inlinePainted), `시험 화면의 inline 버튼 높이가 정수입니다: ${inlinePainted}`);
    const heights = Object.fromEntries(measurement.buttons.map((button) => [button.selector, button.height]));
    for (const id of ['#plain-inline-btn', '#scaled-inline-btn', '#zoomed-inline-btn']) {
      assert.ok(Math.abs(heights[id] - inlinePainted) <= 0.01, `${id}: ${heights[id]} 이 ${inlinePainted} 와 다릅니다`);
    }
  });

  test('SVG 버튼도 transform 안에서 배율 전 높이로 잰다', () => {
    const heights = Object.fromEntries(measurement.buttons.map((button) => [button.selector, button.height]));
    near(heights['#plain-svg'], 40, '#plain-svg');
    near(heights['#scaled-svg'], 40, '#scaled-svg');
  });

  test('줄 높이가 normal 인 글자도 배율과 상관없이 같은 줄 높이로 잰다', () => {
    const lineHeights = Object.fromEntries(measurement.texts.map((text) => [text.selector, text.lineHeight]));
    const plain = lineHeights['#plain-text'];
    assert.ok(plain > 15, String(plain));
    near(lineHeights['#scaled-text'], plain, '#scaled-text');
    near(lineHeights['#zoomed-text'], plain, '#zoomed-text');
  });

  test('줄 높이가 normal 인 글자가 여러 줄로 감겨도 한 줄의 높이를 잰다', () => {
    const lineHeights = Object.fromEntries(measurement.texts.map((text) => [text.selector, text.lineHeight]));
    near(lineHeights['#wrapped-text'], lineHeights['#plain-text'], '#wrapped-text');
  });
});

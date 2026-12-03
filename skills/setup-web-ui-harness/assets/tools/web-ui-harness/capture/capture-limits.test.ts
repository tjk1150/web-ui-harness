import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { openBrowser } from '../browser/select.utils.ts';
import { serveFolder, type StaticServer } from '../browser/static-server.utils.ts';
import type { CaptureResult, MeasuredElement } from './capture.types.ts';
import { captureDesign } from './capture.ts';

// Synthetic designs that reproduce the limits found when a real design was measured (wave 7). Each page holds one case.
const fixtureRoot = fileURLToPath(new URL('../../../../../../fixtures/capture-limits', import.meta.url));
const fixtureSkip = existsSync(fixtureRoot) ? false : '하네스 저장소의 fixtures/capture-limits 가 없어 재기 한계 시험을 건너뜁니다';

function byId(result: CaptureResult, id: string): MeasuredElement {
  const element = result.elements.find((candidate) => candidate.selector === `#${id}`);
  assert.ok(element, `${id} 를 재지 않았습니다: ${result.elements.map((item) => item.selector).join(', ')}`);
  return element;
}

describe('시안 재기의 한계 고침(BASE-01)', { skip: fixtureSkip }, () => {
  let server: StaticServer;
  const capture = async (page: string, screenSelector?: string): Promise<CaptureResult> => {
    const browser = await openBrowser('playwright');
    try {
      return await captureDesign(browser, `${server.url}/${page}`, { screenSelector });
    } finally {
      await browser.close();
    }
  };
  before(async () => {
    server = await serveFolder(fixtureRoot);
  });
  after(() => server.close());

  test('transform 이나 zoom 이 걸려도 상자 크기를 글자, 여백과 같은 배율 전 값으로 적는다', async () => {
    const result = await capture('scaled.html');
    const scaled = byId(result, 'scaled-btn');
    assert.equal(scaled.style.fontSize, '15px');
    assert.equal(scaled.box.height, 56);
    assert.equal(scaled.rendered?.height, 28);
    const zoomed = byId(result, 'zoomed-btn');
    assert.ok(Math.abs(zoomed.box.height - 56) <= 0.5, JSON.stringify(zoomed.box));
    assert.ok(zoomed.rendered && Math.abs(zoomed.rendered.height - 28) <= 0.5, JSON.stringify(zoomed.rendered));
    const plain = byId(result, 'plain-btn');
    assert.equal(plain.box.height, 56);
    assert.equal(plain.rendered, undefined);
    // The two wrappers and the two buttons inside them are painted at half size.
    assert.ok(result.warnings.some((warning) => warning.includes('배율') && warning.includes('4개')), result.warnings.join('\n'));
  });

  test('span 으로 만든 버튼도 버튼 후보로 적고, 요소마다 클래스 이름을 적는다', async () => {
    const result = await capture('span-button.html');
    assert.equal(result.screen.selector, '#screen');
    const button = result.elements.find((element) => element.classes.includes('c-button'));
    assert.ok(button);
    assert.deepEqual(button.classes, ['c-button', 'c-button--primary']);
    assert.deepEqual(button.buttonSignals, ['class', 'pointer']);
    const label = result.elements.find((element) => element.text === '보내기');
    assert.ok(label);
    assert.deepEqual(label.classes, ['c-button__label']);
    assert.deepEqual(label.buttonSignals, []);
    assert.ok(!result.elements.some((element) => element.text === '예시 단추'));
    const controls = Object.fromEntries(result.regions.map((region) => [region.selector, region.evidence.controls]));
    assert.equal(controls['#screen'], 1);
  });

  test('설명과 화면이 한 블록에 섞이면 안쪽 블록을 후보로 내고, 설명 글을 재지 않는다', async () => {
    const result = await capture('mixed-block.html');
    const page = result.regions.find((region) => region.selector.endsWith('section:nth-of-type(1)'));
    assert.ok(page, JSON.stringify(result.regions));
    assert.equal(page.chosen, 'doc');
    const inner = result.regions.filter((region) => region.inside === page.selector);
    assert.equal(inner.length, 3, JSON.stringify(result.regions));
    assert.equal(result.screen.selector, `${page.selector} > div:nth-of-type(1)`);
    assert.ok(result.elements.some((element) => element.text === '받은 편지'));
    assert.ok(!result.elements.some((element) => element.text.includes('설명 글')));
  });

  test('섞인 블록이 화면으로 뽑히면 안쪽 화면 후보를 알리는 경고를 낸다', async () => {
    const result = await capture('mixed-styled-block.html');
    const page = result.regions.find((region) => region.selector.endsWith('section:nth-of-type(1)'));
    assert.ok(page);
    assert.equal(result.screen.selector, page.selector);
    const inner = `${page.selector} > div:nth-of-type(1)`;
    assert.ok(result.warnings.some((warning) => warning.includes(page.selector) && warning.includes(inner)), result.warnings.join('\n'));
    const rerun = await capture('mixed-styled-block.html', inner);
    assert.ok(!rerun.elements.some((element) => element.text.includes('설명 글')));
    assert.ok(!rerun.warnings.some((warning) => warning.includes(inner) && warning.includes('섞여')));
  });

  test('토큰의 선언을 모두 적고, 요소가 쓰는 값이 기록 값과 다르면 경고한다', async () => {
    const result = await capture('scoped-token.html');
    const token = result.tokens.find((item) => item.name === '--button-bg');
    assert.ok(token);
    assert.equal(token.selector, ':root');
    assert.equal(token.declared, 'var(--blue-500)');
    assert.equal(token.resolved, '#3366ff');
    assert.deepEqual(token.declarations, [
      { selector: ':root', value: 'var(--blue-500)' },
      { selector: '.theme-dark', value: '#102030' },
    ]);
    assert.equal(byId(result, 'light-btn').tokenValues['--button-bg'], '#3366ff');
    assert.equal(byId(result, 'dark-btn').tokenValues['--button-bg'], '#102030');
    const tokenWarnings = result.warnings.filter((warning) => warning.includes('--button-bg'));
    assert.equal(tokenWarnings.length, 1, result.warnings.join('\n'));
    assert.match(tokenWarnings[0], /#102030/);
    assert.match(tokenWarnings[0], /#dark-btn/);
    // --btn-gap is declared only on .btn and every button reads the same 8px: nothing to warn about.
    assert.equal(byId(result, 'light-btn').tokenValues['--btn-gap'], '8px');
    assert.ok(!result.warnings.some((warning) => warning.includes('--btn-gap')), result.warnings.join('\n'));
  });

  test('글자 크기, 줄 높이, 굵기 조합을 반복 횟수와 위치로 묶는다', async () => {
    const result = await capture('scoped-token.html');
    const label = result.textStyles.find((group) => group.fontSize === '15px' && group.lineHeight === '20px');
    assert.ok(label, JSON.stringify(result.textStyles));
    assert.equal(label.count, 2);
    assert.deepEqual(label.selectors, ['#light-btn', '#dark-btn']);
    assert.deepEqual(label.tokens, ['--text-label']);
  });
});

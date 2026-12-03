import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';

import { openBrowser } from '../browser/select.utils.ts';
import { serveFolder, type StaticServer } from '../browser/static-server.utils.ts';
import type { CaptureResult, MeasuredElement } from './capture.types.ts';
import { captureDesign } from './capture.ts';

// Synthetic designs that reproduce the limits found when a real design was measured (wave 7). Each page holds one case.
const fixtureRoot = fileURLToPath(new URL('../../../../../../fixtures/capture-limits', import.meta.url));
const entry = fileURLToPath(new URL('../cli/index.mjs', import.meta.url));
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
    assert.equal(zoomed.box.height, 56);
    assert.ok(zoomed.rendered && Math.abs(zoomed.rendered.height - 28) <= 0.5, JSON.stringify(zoomed.rendered));
    const plain = byId(result, 'plain-btn');
    assert.equal(plain.box.height, 56);
    assert.equal(plain.rendered, undefined);
    // The two wrappers and the button and inline text inside each are painted at half size. Without zoom the zoomed
    // wrapper takes its full height, so the screen holding it is taller than the page shows: seven in all.
    assert.ok(result.warnings.some((warning) => warning.includes('배율') && warning.includes('7개')), result.warnings.join('\n'));
  });

  test('inline 요소의 크기는 정수로 깎지 않고, transform 이나 zoom 과 상관없이 같은 값으로 적는다', async () => {
    const result = await capture('scaled.html');
    const plain = byId(result, 'plain-inline');
    assert.notEqual(plain.box.width, Math.round(plain.box.width), JSON.stringify(plain.box));
    for (const id of ['scaled-inline', 'zoomed-inline']) {
      const other = byId(result, id);
      assert.ok(
        Math.abs(other.box.width - plain.box.width) <= 0.01 && Math.abs(other.box.height - plain.box.height) <= 0.01,
        `${id}: ${JSON.stringify(other.box)} 이 ${JSON.stringify(plain.box)} 와 다릅니다`,
      );
    }
  });

  test('화면의 font-size 나 font 선언이 읽는 토큰도 이름에서 크기 앞 마디를 떼어 역할 후보로 낸다', async () => {
    const result = await capture('role-tokens.html');
    assert.equal(result.screen.selector, '#screen');
    const role = (name: string) => result.tokens.find((token) => token.name === name)?.roleCandidate;
    assert.equal(role('--fs-heading'), 'heading');
    assert.equal(role('--font-size-body'), 'body');
    assert.equal(role('--text-title'), 'title');
    // Only a number is left once "size" is taken off.
    assert.equal(role('--size-15'), null);
    // Read only by the explanation, outside the screen.
    assert.equal(role('--fs-doc'), null);
    assert.equal(role('--color-ink'), null);
    // Read by the font shorthand, but a font name, not a size (D-037).
    assert.equal(role('--font-family-base'), null);
  });

  test('상태의 동작을 한 뒤 숨겨진 화면을 재고, 기록에 상태 이름을 적는다', async () => {
    const plain = await capture('states.html');
    assert.equal(plain.state, null);
    assert.ok(!plain.elements.some((element) => element.text === '이름 바꾸기'));
    const browser = await openBrowser('playwright');
    try {
      const url = `${server.url}/states.html`;
      const menu = await captureDesign(browser, url, { state: { name: 'menu-open', actions: [{ click: '#menu-button' }] } });
      assert.equal(menu.state, 'menu-open');
      assert.ok(menu.elements.some((element) => element.text === '이름 바꾸기'));
      const dialog = await captureDesign(browser, url, {
        state: { name: 'dialog', actions: [{ setAttribute: '#dialog', name: 'data-open', value: '' }, { addClass: '#screen', class: 'dimmed' }] },
      });
      assert.ok(dialog.elements.some((element) => element.text === '삭제할까요?'));
      assert.equal(byId(dialog, 'screen').style.backgroundColor, 'rgb(238, 238, 238)');
      // A later action may point at what an earlier one opened.
      const chained = await captureDesign(browser, url, {
        state: { name: 'menu-item', actions: [{ click: '#menu-button' }, { addClass: '.menu.open .menu-item', class: 'picked' }] },
      });
      assert.ok(chained.elements.some((element) => element.text === '이름 바꾸기' && element.classes.includes('picked')));
      await assert.rejects(
        captureDesign(browser, url, { state: { name: 'broken', actions: [{ click: '#nope' }] } }),
        /broken.*#nope|#nope.*broken/,
      );
    } finally {
      await browser.close();
    }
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

  // The static server runs in this process, so the command must run without blocking it.
  test('capture 명령은 상태 하나라도 실패하면 아무 기록도 쓰지 않는다', async () => {
    const root = mkdtempSync(join(tmpdir(), 'uih-states-'));
    mkdirSync(join(root, 'ui-harness'));
    const url = `${server.url}/states.html`;
    const states = [{ name: 'menu-open', actions: [{ click: '#menu-button' }] }, { name: 'broken', actions: [{ click: '#nope' }] }];
    writeFileSync(join(root, 'ui-harness/config.json'), JSON.stringify({ design: { url, states } }));
    await assert.rejects(
      promisify(execFile)(process.execPath, [entry, 'capture', url, '--browser', 'playwright'], { cwd: root, encoding: 'utf8' }),
      (error: { code?: number; stderr?: string }) => error.code === 1 && /broken/.test(error.stderr ?? ''),
    );
    assert.equal(existsSync(join(root, 'ui-harness/capture')), false);
  });

  test('capture 명령은 설정과 다른 시안 주소면 설정의 상태를 재지 않았다고 알린다', async () => {
    const root = mkdtempSync(join(tmpdir(), 'uih-states-'));
    mkdirSync(join(root, 'ui-harness'));
    const config = { design: { url: `${server.url}/other.html`, states: [{ name: 'menu-open', actions: [{ click: '#menu-button' }] }] } };
    writeFileSync(join(root, 'ui-harness/config.json'), JSON.stringify(config));
    const url = `${server.url}/states.html`;
    const result = await promisify(execFile)(process.execPath, [entry, 'capture', url, '--browser', 'playwright'], { cwd: root, encoding: 'utf8' });
    assert.match(result.stdout, /상태 1개/);
    assert.match(result.stdout, /other\.html/);
    assert.equal(existsSync(join(root, 'ui-harness/capture/states.menu-open.json')), false);
  });

  test('capture 명령은 설정의 시안 주소면 기본 상태와 설정의 상태마다 따로 기록한다', async () => {
    const root = mkdtempSync(join(tmpdir(), 'uih-states-'));
    mkdirSync(join(root, 'ui-harness'));
    const url = `${server.url}/states.html`;
    const config = { design: { url, states: [{ name: 'menu-open', actions: [{ click: '#menu-button' }] }] } };
    writeFileSync(join(root, 'ui-harness/config.json'), JSON.stringify(config));
    const result = await promisify(execFile)(process.execPath, [entry, 'capture', url, '--browser', 'playwright'], { cwd: root, encoding: 'utf8' });
    const read = (name: string) => JSON.parse(readFileSync(join(root, 'ui-harness/capture', name), 'utf8')) as CaptureResult;
    assert.equal(read('states.json').state, null);
    assert.equal(read('states.menu-open.json').state, 'menu-open');
    assert.ok(read('states.menu-open.json').elements.some((element) => element.text === '이름 바꾸기'));
    assert.match(result.stdout, /states\.menu-open\.json/);
  });
});

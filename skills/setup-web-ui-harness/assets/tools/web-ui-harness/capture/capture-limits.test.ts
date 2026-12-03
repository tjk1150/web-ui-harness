import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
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

  // A long design file holds every screen: thousands of elements and rules. Matching each rule against each element
  // again for every region candidate took over a minute here and many minutes on real designs.
  test('요소와 규칙이 많은 시안도 규칙을 요소마다 되풀이해 맞춰 보지 않아 빨리 잰다', async () => {
    const start = performance.now();
    const result = await capture('large.html');
    const elapsed = performance.now() - start;
    assert.ok(result.regions.length > 40, `후보 ${result.regions.length}개`);
    assert.ok(result.elements.some((element) => element.tokenRefs.color?.length === 1), '토큰 쓰임을 잃었습니다');
    assert.ok(elapsed < 8000, `${Math.round(elapsed)}ms 걸렸습니다`);
  });

  test('끝이 있는 애니메이션은 끝난 상태로, 끝없이 도는 것은 시작 상태로 멈춰 재고 경고한다(D-045)', async () => {
    const first = await capture('animated.html', '#screen');
    assert.deepEqual(byId(first, 'bar').box, { width: 120, height: 8 });
    assert.equal(byId(first, 'pulse').rendered, undefined);
    // The flash ends and starts a five-second transition; that one is stopped at its end too.
    assert.deepEqual(byId(first, 'follow').box, { width: 200, height: 4 });
    assert.ok(first.warnings.some((warning) => /애니메이션이 걸린 요소가 3개.*끝없이 도는 것이 걸린 1개/.test(warning)), first.warnings.join('\n'));
    const again = await capture('animated.html', '#screen');
    assert.deepEqual(again.warnings, first.warnings);
    assert.deepEqual(
      again.elements.map((element) => [element.selector, element.box, element.rendered]),
      first.elements.map((element) => [element.selector, element.box, element.rendered]),
    );
  });

  test('중첩 규칙의 토큰 쓰임은 부모 선택자와 합쳐 브라우저가 적용하는 요소에만 적는다(D-046)', async () => {
    const result = await capture('nested.html', '#screen');
    assert.deepEqual(byId(result, 'inside').tokenRefs, { color: ['--tone-main'] });
    assert.deepEqual(byId(result, 'outside').tokenRefs, {});
    assert.deepEqual(byId(result, 'note').tokenRefs, { 'font-size': ['--size-body'] });
    assert.deepEqual(byId(result, 'loose').tokenRefs, {});
    assert.deepEqual(byId(result, 'panel').tokenRefs, { 'border-color': ['--tone-mark'] });
    assert.deepEqual(byId(result, 'amp').tokenRefs, { 'background-color': ['--tone-mark'] });
    // Rules under a media or supports condition the page does not meet apply to nothing; their tokens stay declared.
    const toneMain = result.tokens.find((token) => token.name === '--tone-main');
    assert.equal(toneMain?.declarations.length, 2);
    assert.equal(toneMain?.declared, '#222222');
    // The top-level :scope rule applies to the root only, which is not on the screen.
    assert.ok(result.elements.every((element) => element.tokenRefs['outline-color'] === undefined));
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

  // A project folder whose config names `configUrl` and these states.
  const project = (configUrl: string, states: unknown) => {
    const root = mkdtempSync(join(tmpdir(), 'uih-states-'));
    mkdirSync(join(root, 'ui-harness'));
    writeFileSync(join(root, 'ui-harness/config.json'), JSON.stringify({ design: { url: configUrl, states } }));
    return root;
  };
  const runCapture = (root: string, url: string) =>
    promisify(execFile)(process.execPath, [entry, 'capture', url, '--browser', 'playwright'], { cwd: root, encoding: 'utf8' });
  const menuOpen = { name: 'menu-open', actions: [{ click: '#menu-button' }] };

  test('capture 명령은 설정과 다른 시안 주소면 설정의 상태를 재지 않았다고 표준 오류에 경고하고 0 으로 끝난다(D-038)', async () => {
    const root = project(`${server.url}/other.html`, [menuOpen]);
    const result = await runCapture(root, `${server.url}/states.html`);
    assert.match(result.stderr, /경고: .*상태 1개.*other\.html/);
    assert.doesNotMatch(result.stdout, /상태 1개/);
    assert.equal(existsSync(join(root, 'ui-harness/capture/states.menu-open.json')), false);
  });

  test('capture 명령은 주소가 달라도 설정의 상태 목록이 틀리면 설정 오류로 끝난다', async () => {
    const root = project(`${server.url}/other.html`, [{ name: 'a/b', actions: [] }]);
    await assert.rejects(runCapture(root, `${server.url}/states.html`), (error: { code?: number; stderr?: string }) => error.code === 1 && /design\.states\[0\]/.test(error.stderr ?? ''));
  });

  test('capture 명령은 쓰다가 하나라도 실패하면 이번에 쓴 기록을 되돌린다', async () => {
    const url = `${server.url}/states.html`;
    const root = project(url, [menuOpen]);
    // A folder where the state record should go makes that one write fail after the default record is in place.
    mkdirSync(join(root, 'ui-harness/capture/states.menu-open.json'), { recursive: true });
    await assert.rejects(runCapture(root, url), (error: { code?: number }) => error.code === 1);
    assert.deepEqual(readdirSync(join(root, 'ui-harness/capture')), ['states.menu-open.json']);
  });

  test('capture 명령은 되돌릴 때 전에 있던 기록을 그대로 돌려놓는다', async () => {
    const url = `${server.url}/states.html`;
    const root = project(url, [menuOpen]);
    const captureDir = join(root, 'ui-harness/capture');
    mkdirSync(captureDir, { recursive: true });
    writeFileSync(join(captureDir, 'states.json'), '전에 있던 기록');
    mkdirSync(join(captureDir, 'states.menu-open.json'));
    await assert.rejects(runCapture(root, url), (error: { code?: number }) => error.code === 1);
    assert.equal(readFileSync(join(captureDir, 'states.json'), 'utf8'), '전에 있던 기록');
  });

  test('capture 명령은 다른 기록 묶음(--out)의 상태 기록과, 설정이 없을 때의 상태 기록은 지우지 않는다(D-039)', async () => {
    const url = `${server.url}/states.html`;
    const root = project(url, [menuOpen]);
    const captureDir = join(root, 'ui-harness/capture');
    mkdirSync(captureDir, { recursive: true });
    // Same url, written under another --out name: states.v2.json and its state records.
    writeFileSync(join(captureDir, 'states.v2.old.json'), JSON.stringify({ url, state: 'old' }));
    await runCapture(root, url);
    assert.ok(existsSync(join(captureDir, 'states.v2.old.json')));
    rmSync(join(root, 'ui-harness/config.json'));
    await runCapture(root, url);
    assert.ok(existsSync(join(captureDir, 'states.menu-open.json')));
  });

  test('capture 명령은 설정에서 빠진 상태의 옛 기록 가운데 자기가 같은 주소로 쓴 것만 지운다(D-039)', async () => {
    const url = `${server.url}/states.html`;
    const root = project(url, [menuOpen]);
    await runCapture(root, url);
    const captureDir = join(root, 'ui-harness/capture');
    // A record of another design whose name looks like a state record, and a file a person made.
    writeFileSync(join(captureDir, 'states.other.json'), JSON.stringify({ url: `${server.url}/states.other.html`, state: null }));
    writeFileSync(join(captureDir, 'states.notes.json'), JSON.stringify({ note: '사람이 쓴 파일' }));
    // A file a person made with the same url and state fields as a record capture writes (D-041).
    writeFileSync(join(captureDir, 'states.dialog.json'), JSON.stringify({ url, state: 'dialog' }));
    writeFileSync(join(root, 'ui-harness/config.json'), JSON.stringify({ design: { url, states: [] } }));
    const result = await runCapture(root, url);
    assert.deepEqual(readdirSync(captureDir).sort(), ['states.dialog.json', 'states.json', 'states.notes.json', 'states.other.json']);
    assert.match(result.stdout, /states\.menu-open\.json/);
  });

  test('capture 명령은 기본 기록에 옆에 둔 상태 기록의 목록을 적고, 설정 없이 재도 그 목록을 이어 간다(D-041)', async () => {
    const url = `${server.url}/states.html`;
    const root = project(url, [menuOpen]);
    const captureDir = join(root, 'ui-harness/capture');
    const stateRecordsOf = () => (JSON.parse(readFileSync(join(captureDir, 'states.json'), 'utf8')) as { stateRecords: string[] }).stateRecords;
    await runCapture(root, url);
    assert.deepEqual(stateRecordsOf(), ['menu-open']);
    rmSync(join(root, 'ui-harness/config.json'));
    await runCapture(root, url);
    assert.deepEqual(stateRecordsOf(), ['menu-open']);
    writeFileSync(join(root, 'ui-harness/config.json'), JSON.stringify({ design: { url, states: [] } }));
    await runCapture(root, url);
    assert.deepEqual(stateRecordsOf(), []);
    assert.equal(existsSync(join(captureDir, 'states.menu-open.json')), false);
  });

  test('capture 명령은 지난 실행이 죽으며 남긴 임시 파일을 지우고 알린다', async () => {
    const url = `${server.url}/states.html`;
    const root = project(url, [menuOpen]);
    const captureDir = join(root, 'ui-harness/capture');
    mkdirSync(captureDir, { recursive: true });
    writeFileSync(join(captureDir, 'states.menu-open.json.tmp-999999999'), '죽은 실행이 남긴 파일');
    const result = await runCapture(root, url);
    assert.deepEqual(readdirSync(captureDir).sort(), ['states.json', 'states.menu-open.json']);
    assert.match(result.stdout, /임시 파일.*states\.menu-open\.json\.tmp-999999999/);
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

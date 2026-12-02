import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { execFile, spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync } from 'node:fs';
import { promisify } from 'node:util';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import type { BrowserName } from '../browser/browser.types.ts';
import { isEgoAvailable, openBrowser } from '../browser/select.utils.ts';
import { serveFolder, type StaticServer } from '../browser/static-server.utils.ts';
import type { CaptureResult, RegionCandidate } from './capture.types.ts';
import { captureDesign } from './capture.ts';
import { rankRegions } from './capture.utils.ts';

// The synthetic design lives in the harness repo. An installed copy of the engine has no fixtures and skips these tests.
const fixtureRoot = fileURLToPath(new URL('../../../../../../fixtures/sample-design', import.meta.url));
const entry = fileURLToPath(new URL('../cli/index.mjs', import.meta.url));
const fixtureSkip = existsSync(fixtureRoot) ? false : '하네스 저장소의 fixtures/sample-design 이 없어 재기 시험을 건너뜁니다';
const egoSkip = isEgoAvailable() ? false : 'ego lite(ego-browser)가 없어 ego 재기 시험을 건너뜁니다';
if (egoSkip) process.stdout.write(`# ${egoSkip}\n`);

async function captureWith(name: BrowserName, url: string, screenSelector?: string): Promise<CaptureResult> {
  const browser = await openBrowser(name);
  try {
    return await captureDesign(browser, url, { screenSelector });
  } finally {
    await browser.close();
  }
}

function withoutMeta(result: CaptureResult) {
  const { meta: _meta, ...rest } = result;
  return rest;
}

describe('시안 재기(BASE-01)', { skip: fixtureSkip }, () => {
  let server: StaticServer;
  let design: CaptureResult;
  before(async () => {
    server = await serveFolder(fixtureRoot);
    design = await captureWith('playwright', `${server.url}/design.html`);
  });
  after(() => server.close());

  test('화면 영역을 후보로 고르고 설명 문서 영역을 따로 적는다', () => {
    assert.equal(design.screen.selector, '#screen');
    assert.equal(design.screen.source, 'candidate');
    const chosen = Object.fromEntries(design.regions.map((region) => [region.selector, region.chosen]));
    assert.equal(chosen['#screen'], 'screen');
    assert.ok(design.regions.some((region) => region.chosen === 'doc'), JSON.stringify(design.regions));
  });

  test('설명 문서의 값은 잰 값에 들어가지 않는다', () => {
    assert.ok(design.elements.length > 0);
    for (const element of design.elements) assert.ok(element.selector.startsWith('#screen'), element.selector);
    assert.ok(!design.elements.some((element) => element.text.includes('이 문서는')));
    assert.ok(!design.elements.some((element) => element.style.fontSize === '15px' && element.tag === 'p'));
  });

  test('화면의 글자와 버튼 값을 계산된 스타일로 잰다', () => {
    const title = design.elements.find((element) => element.text === '문서 목록');
    assert.ok(title);
    assert.equal(title.style.fontSize, '22px');
    assert.equal(title.style.lineHeight, '30px');
    assert.deepEqual(title.tokenRefs['font-size'], ['--text-title']);
    const button = design.elements.find((element) => element.tag === 'button');
    assert.ok(button);
    assert.equal(button.box.height, 40);
    assert.equal(button.style.paddingTop, '10px');
    assert.equal(button.style.backgroundColor, 'rgb(51, 102, 255)');
    assert.deepEqual(button.tokenRefs.background, ['--button-bg']);
  });

  test('화면 안 그림은 재지 않고 잴 수 없음으로 적는다', () => {
    assert.equal(design.status, 'measured');
    assert.deepEqual(design.unmeasurable.map((item) => [item.selector, item.reason]), [['#screen > img:nth-of-type(1)', '그림']]);
    assert.ok(!design.elements.some((element) => element.tag === 'img'));
  });

  test('토큰 이름, 값, 참조 사슬, 역할 이름 후보를 적는다', () => {
    const tokens = Object.fromEntries(design.tokens.map((token) => [token.name, token]));
    assert.deepEqual(tokens['--button-bg'].chain, ['--button-bg', '--color-primary', '--blue-500']);
    assert.equal(tokens['--button-bg'].declared, 'var(--color-primary)');
    assert.equal(tokens['--button-bg'].resolved, '#3366ff');
    assert.deepEqual(tokens['--text-head'].chain, ['--text-head', '--size-17']);
    assert.equal(tokens['--text-title'].roleCandidate, 'title');
    assert.equal(tokens['--text-head'].roleCandidate, 'head');
    assert.equal(tokens['--color-text'].roleCandidate, null);
  });

  test('화면이 그림뿐인 시안은 값을 짐작하지 않고 잴 수 없음을 보고한다', async () => {
    const result = await captureWith('playwright', `${server.url}/image-only.html`);
    assert.equal(result.screen.selector, '#screen');
    assert.equal(result.status, 'unmeasurable');
    assert.equal(result.unmeasurable.length, 2);
    assert.ok(!result.elements.some((element) => element.text !== ''));
  });

  test('명령 인자로 준 화면 선택자를 후보보다 먼저 쓴다', async () => {
    const result = await captureWith('playwright', `${server.url}/design.html`, '#screen .actions');
    assert.equal(result.screen.selector, '#screen .actions');
    assert.equal(result.screen.source, 'argument');
    assert.ok(result.elements.every((element) => element.tag === 'div' || element.tag === 'button'));
  });

  test('없는 화면 선택자는 오류다', async () => {
    await assert.rejects(captureWith('playwright', `${server.url}/design.html`, '#nope'), /#nope/);
  });

  test('ego 연결부도 Playwright 와 같은 재기 결과를 낸다', { skip: egoSkip, timeout: 180_000 }, async () => {
    const ego = await captureWith('ego', `${server.url}/design.html`);
    assert.deepEqual(withoutMeta(ego), withoutMeta(design));
    assert.equal(ego.meta.browser, 'ego');
  });

  // The static server runs in this process, so the command must run without blocking it.
  test('capture 명령은 시안 주소를 인자로 받아 잰 값을 파일로 쓴다', async () => {
    const out = join(mkdtempSync(join(tmpdir(), 'uih-capture-')), 'design.json');
    const result = await promisify(execFile)(process.execPath, [entry, 'capture', `${server.url}/design.html`, '--browser', 'playwright', '--out', out], {
      encoding: 'utf8',
    });
    const written = JSON.parse(readFileSync(out, 'utf8')) as CaptureResult;
    assert.equal(written.screen.selector, '#screen');
    assert.equal(written.meta.browser, 'playwright');
    assert.match(result.stdout, /#screen/);
  });

  test('capture 명령에 모르는 브라우저를 주면 오류 더미 없이 2 로 끝난다', () => {
    const result = spawnSync(process.execPath, [entry, 'capture', 'http://127.0.0.1:9/x.html', '--browser', 'foo'], { encoding: 'utf8' });
    assert.equal(result.status, 2);
    assert.match(result.stderr, /ego, playwright/);
    assert.doesNotMatch(result.stderr, /at .*select\.utils/);
  });

  test('capture 명령에 시안 주소가 없으면 2 로 끝난다', () => {
    const result = spawnSync(process.execPath, [entry, 'capture'], { encoding: 'utf8' });
    assert.equal(result.status, 2);
    assert.match(result.stderr, /시안 주소/);
  });
});

describe('영역 후보의 순서(BASE-01)', () => {
  const base = { selector: '', chosen: 'doc' as const, evidence: { proseChars: 0, imageArea: 0, tokenUses: 0, controls: 0, area: 1 } };
  const region = (selector: string, evidence: Partial<RegionCandidate['evidence']>): RegionCandidate => ({
    ...base,
    selector,
    evidence: { ...base.evidence, ...evidence },
  });

  test('토큰을 더 많이 쓰는 영역이 앞선다', () => {
    const ranked = rankRegions([region('#doc', { proseChars: 400, tokenUses: 0 }), region('#screen', { tokenUses: 5 })]);
    assert.deepEqual(ranked.map((item) => item.selector), ['#screen', '#doc']);
  });

  test('토큰이 같으면 조작 요소, 그다음 그림 면적, 그다음 설명 글이 적은 쪽이 앞선다', () => {
    const ranked = rankRegions([
      region('#doc', { proseChars: 300 }),
      region('#images', { imageArea: 5000 }),
      region('#form', { controls: 2 }),
    ]);
    assert.deepEqual(ranked.map((item) => item.selector), ['#form', '#images', '#doc']);
  });
});

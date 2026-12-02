import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import type { BrowserName } from './browser.types.ts';
import { chooseBrowser, isEgoAvailable, openBrowser } from './select.utils.ts';
import { serveFolder, type StaticServer } from './static-server.utils.ts';

const egoReady = isEgoAvailable();
const egoSkip = egoReady ? false : 'ego lite(ego-browser)가 없어 ego 연결부 시험을 건너뜁니다';
if (!egoReady) process.stdout.write(`# ${egoSkip}\n`);

const page = `<!doctype html><html><body>
<button id="first" type="button">하나</button>
<button id="second" type="button">둘</button>
<script>
  window.events = [];
  for (const button of document.querySelectorAll('button')) {
    button.addEventListener('click', () => window.events.push('click:' + button.id));
    button.addEventListener('keydown', (event) => window.events.push('keydown:' + button.id + ':' + event.key));
  }
</script></body></html>`;

async function exercise(name: BrowserName, url: string) {
  const browser = await openBrowser(name);
  try {
    await browser.goto(url);
    const title = await browser.evaluate((prefix: string) => `${prefix}:${document.querySelectorAll('button').length}`, 'buttons');
    await browser.focus('#first');
    await browser.press('Tab');
    const focused = await browser.evaluate(() => document.activeElement?.id ?? null, null);
    await browser.press('Enter');
    await browser.click('#first');
    const events = await browser.evaluate(() => (window as unknown as { events: string[] }).events, null);
    return { title, focused, events };
  } finally {
    await browser.close();
  }
}

describe('브라우저 연결부(D-026)', () => {
  let server: StaticServer;
  before(async () => {
    const root = mkdtempSync(join(tmpdir(), 'uih-browser-'));
    writeFileSync(join(root, 'index.html'), page);
    server = await serveFolder(root);
  });
  after(() => server.close());

  const expected = {
    title: 'buttons:2',
    focused: 'second',
    events: ['keydown:first:Tab', 'keydown:second:Enter', 'click:second', 'click:first'],
  };

  test('Playwright 연결부가 다섯 동작을 한다', async () => {
    assert.deepEqual(await exercise('playwright', `${server.url}/index.html`), expected);
  });

  test('ego 연결부가 다섯 동작을 하고 Playwright 와 같은 결과를 낸다', { skip: egoSkip, timeout: 120_000 }, async () => {
    assert.deepEqual(await exercise('ego', `${server.url}/index.html`), expected);
  });
});

describe('브라우저 고르기(D-026)', () => {
  test('명령 인자가 먼저다', () => {
    assert.equal(chooseBrowser('playwright', {}, () => true).name, 'playwright');
    assert.equal(chooseBrowser('ego', { CI: '1' }, () => false).name, 'ego');
  });

  test('CI 에서는 Playwright 다', () => {
    assert.equal(chooseBrowser(undefined, { CI: 'true' }, () => true).name, 'playwright');
  });

  test('로컬에서는 ego 가 있으면 ego, 없으면 Playwright 다', () => {
    assert.equal(chooseBrowser(undefined, {}, () => true).name, 'ego');
    assert.equal(chooseBrowser(undefined, {}, () => false).name, 'playwright');
  });

  test('모르는 브라우저 이름은 오류다', () => {
    assert.throws(() => chooseBrowser('firefox', {}, () => true), /ego, playwright/);
  });
});

import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { SPECIMEN_PAGE, SPECIMENS_ROOT } from '../../../../../../fixtures/button-app/button-app.constants.ts';
import type { SpecimenEntry } from '../../../../../../fixtures/button-app/button-app.types.ts';
import { readSpecimenList } from '../../../../../../fixtures/button-app/button-app.utils.ts';
import { isEgoAvailable, openBrowser } from '../browser/select.utils.ts';
import { serveFolder, type StaticServer } from '../browser/static-server.utils.ts';
import type { BrowserName, BrowserPort } from '../browser/browser.types.ts';
import { runBehaviorTests } from './behavior.ts';
import { MISSING_SAMPLE_RULE } from './behavior.constants.ts';

const egoReady = isEgoAvailable();
const egoSkip = egoReady ? false : 'ego lite(ego-browser)가 없어 ego 연결부 시험을 건너뜁니다';
if (!egoReady) process.stdout.write(`# ${egoSkip}\n`);

// Expected behavior rules of a specimen, written "behavior:B-01" in specimens.json.
function expectedRules(entry: SpecimenEntry): string[] {
  return entry.rules.filter((rule) => rule.startsWith('behavior:')).map((rule) => rule.slice('behavior:'.length)).sort();
}

async function failedRules(browser: BrowserPort, url: string): Promise<string[]> {
  const findings = await runBehaviorTests({ specimenUrl: url, browser });
  for (const finding of findings) {
    assert.equal(finding.stage, 'behavior');
    assert.ok(finding.policies.includes('REF-03'));
    assert.ok(finding.message.length > 0 && finding.fix.length > 0);
  }
  return [...new Set(findings.map((finding) => finding.rule))].sort();
}

describe('버튼 동작(REF-03)', () => {
  let server: StaticServer;
  let browser: BrowserPort;
  before(async () => {
    server = await serveFolder(SPECIMENS_ROOT);
    browser = await openBrowser('playwright');
  });
  after(async () => {
    await browser.close();
    await server.close();
  });

  const entries = readSpecimenList();
  for (const entry of entries) {
    test(`견본 ${entry.id}: 기대한 동작 시험만 실패한다`, { timeout: 120_000 }, async () => {
      const actual = await failedRules(browser, `${server.url}/${entry.id}/${SPECIMEN_PAGE}`);
      assert.deepEqual(actual, expectedRules(entry));
    });
  }

  test('좋은 견본은 아무것도 걸리지 않는다', async () => {
    const findings = await runBehaviorTests({ specimenUrl: `${server.url}/good/${SPECIMEN_PAGE}`, browser });
    assert.deepEqual(findings, []);
  });
});

// A copy of the good specimen whose screen drops every button matching the filter.
function specimenWithout(drop: (line: string) => boolean): string {
  const root = mkdtempSync(join(tmpdir(), 'uih-behavior-'));
  cpSync(join(SPECIMENS_ROOT, 'good'), join(root, 'good'), { recursive: true });
  const page = join(root, 'good', SPECIMEN_PAGE);
  writeFileSync(page, readFileSync(page, 'utf8').split('\n').filter((line) => !drop(line)).join('\n'));
  return root;
}

const missingCases: { state: string; drop: (line: string) => boolean }[] = [
  { state: '사용 가능한 네이티브 버튼', drop: (line) => /<button id="button-(md|lg)-/.test(line) },
  { state: '네이티브 비활성 버튼', drop: (line) => line.includes('id="button-native-disabled"') },
  { state: '포커스 가능한 비활성 버튼', drop: (line) => line.includes('id="button-focusable-disabled"') },
  { state: '네이티브가 아닌 버튼', drop: (line) => line.includes('id="button-non-native"') },
];

describe('견본 부족(REF-03)', () => {
  for (const { state, drop } of missingCases) {
    test(`상태 하나(${state})를 지우면 견본 부족이 나온다`, { timeout: 120_000 }, async () => {
      const root = specimenWithout(drop);
      const server = await serveFolder(root);
      const browser = await openBrowser('playwright');
      try {
        const findings = await runBehaviorTests({ specimenUrl: `${server.url}/good/${SPECIMEN_PAGE}`, browser });
        const missing = findings.filter((finding) => finding.rule === MISSING_SAMPLE_RULE);
        assert.equal(missing.length, 1, JSON.stringify(findings));
        assert.ok(missing[0].message.includes(state), missing[0].message);
        assert.equal(missing[0].stage, 'behavior');
        // The tests that need the missing state do not run, so nothing else fails.
        assert.deepEqual(findings.filter((finding) => finding.rule !== MISSING_SAMPLE_RULE), []);
      } finally {
        await browser.close();
        await server.close();
      }
    });
  }
});

describe('ego 연결부로도 같은 결과(D-026)', { skip: egoSkip }, () => {
  let server: StaticServer;
  let browser: BrowserPort;
  const name: BrowserName = 'ego';
  before(async () => {
    server = await serveFolder(SPECIMENS_ROOT);
    browser = await openBrowser(name);
  });
  after(async () => {
    await browser.close();
    await server.close();
  });

  for (const id of ['good', 'div-on-click', 'outline-none']) {
    test(`견본 ${id}`, { timeout: 300_000 }, async () => {
      const entry = readSpecimenList().find((item) => item.id === id) as SpecimenEntry;
      assert.deepEqual(await failedRules(browser, `${server.url}/${id}/${SPECIMEN_PAGE}`), expectedRules(entry));
    });
  }
});

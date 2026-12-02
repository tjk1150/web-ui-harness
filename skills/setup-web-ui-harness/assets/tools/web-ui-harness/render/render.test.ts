import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import type { Baseline } from '../baseline/baseline.types.ts';
import type { BrowserName } from '../browser/browser.types.ts';
import { isEgoAvailable, openBrowser } from '../browser/select.utils.ts';
import { serveFolder, type StaticServer } from '../browser/static-server.utils.ts';
import type { HarnessConfig } from '../config/config.types.ts';
import { createBrowserCalc } from '../contract/calc.ts';
import { computeContract } from '../contract/contract.ts';
import type { Contract } from '../contract/contract.types.ts';
import { loadReferenceBundle } from '../reference/reference.utils.ts';
import type { HarnessFinding } from '../report/report.types.ts';
import { checkRender } from './render.ts';

// The sample app lives in the harness repo. An installed copy of the engine has no fixtures and skips these tests.
const appRoot = fileURLToPath(new URL('../../../../../../fixtures/button-app', import.meta.url));
const referenceRoot = fileURLToPath(new URL('../reference/ariakit', import.meta.url));
const appSkip = existsSync(appRoot) ? false : '하네스 저장소의 fixtures/button-app 이 없어 견본 앱 렌더 시험을 건너뜁니다';
const egoSkip = isEgoAvailable() ? false : 'ego lite(ego-browser)가 없어 ego 렌더 시험을 건너뜁니다';
if (egoSkip) process.stdout.write(`# ${egoSkip}\n`);

interface Specimen {
  id: string;
  expect: 'pass' | 'error';
  rules: string[];
  alsoTrips: string[];
}

const RENDER_PREFIX = 'render:';
const readJson = <Value>(file: string): Value => JSON.parse(readFileSync(file, 'utf8')) as Value;
const renderRules = (rules: string[]) => rules.filter((rule) => rule.startsWith(RENDER_PREFIX)).map((rule) => rule.slice(RENDER_PREFIX.length));
const ruleSet = (findings: HarnessFinding[]) => [...new Set(findings.map((finding) => finding.rule))].sort();

describe('견본 앱 렌더 값 검사(CHECK-01, CHECK-02, CHECK-04, CHECK-05, CHECK-06, D-025)', { skip: appSkip }, () => {
  const specimens = readJson<Specimen[]>(join(appRoot, 'specimens.json'));
  const config = readJson<HarnessConfig>(join(appRoot, 'config.json'));
  const baseline = readJson<Baseline>(join(appRoot, 'baseline.proposed.json'));
  let server: StaticServer;
  let contract: Contract;

  async function run(name: BrowserName, id: string): Promise<HarnessFinding[]> {
    const live: HarnessConfig = {
      ...config,
      screens: config.screens.map((screen) => ({ ...screen, url: `${server.url}/${id}/${new URL(screen.url).pathname.slice(1)}` })),
    };
    const browser = await openBrowser(name);
    try {
      return await checkRender({ config: live, baseline, contract, browser });
    } finally {
      await browser.close();
    }
  }

  before(async () => {
    server = await serveFolder(join(appRoot, 'specimens'));
    const calcBrowser = await openBrowser('playwright');
    try {
      contract = await computeContract({ baseline, approvedReasons: baseline.reasons, reference: loadReferenceBundle(referenceRoot), evaluate: createBrowserCalc(calcBrowser) });
    } finally {
      await calcBrowser.close();
    }
  });
  after(() => server.close());

  for (const specimen of specimens) {
    const expected = [...new Set(renderRules([...specimen.rules, ...specimen.alsoTrips]))].sort();
    test(`${specimen.id}: 렌더 규칙 ${expected.length === 0 ? '없음' : expected.join(', ')} (Playwright)`, async () => {
      const findings = await run('playwright', specimen.id);
      assert.deepEqual(ruleSet(findings), expected, JSON.stringify(findings.map((finding) => `${finding.rule}@${finding.location.width}: ${finding.message}`), null, 1));
      for (const finding of findings) {
        assert.equal(finding.stage, 'render');
        assert.ok(finding.policies.length > 0 && finding.fix.length > 0 && finding.location.url, JSON.stringify(finding));
      }
    });
  }

  test('이유의 관계는 볼 너비마다 판정한다: narrow-title-collapse 는 375 에서만 걸린다', async () => {
    const findings = (await run('playwright', 'narrow-title-collapse')).filter((finding) => finding.rule === '이유의 관계');
    assert.deepEqual(findings.map((finding) => finding.location.width), [375]);
  });

  test('역할 없는 글자와 모양 층 없는 버튼이 서로 다른 규칙으로 나온다', async () => {
    assert.deepEqual(ruleSet(await run('playwright', 'role-less-text')), ['역할 있음']);
    assert.deepEqual(ruleSet(await run('playwright', 'raw-button')), ['버튼 표시', '역할 크기']);
  });

  test('ego 연결부도 Playwright 와 같은 결과를 낸다', { skip: egoSkip, timeout: 600_000 }, async () => {
    for (const id of ['good', 'size-override', 'raw-button', 'narrow-title-collapse', 'padding-factor-lg']) {
      assert.deepEqual(await run('ego', id), await run('playwright', id), id);
    }
  });
});

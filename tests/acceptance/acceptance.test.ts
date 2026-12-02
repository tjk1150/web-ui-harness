import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { APPROVED_BASELINE_PATH } from '../../skills/setup-web-ui-harness/assets/tools/web-ui-harness/baseline/baseline.constants.ts';
import { serveFolder, type StaticServer } from '../../skills/setup-web-ui-harness/assets/tools/web-ui-harness/browser/static-server.utils.ts';
import { readSpecimenList } from '../../fixtures/button-app/button-app.utils.ts';
import type { SpecimenEntry } from '../../fixtures/button-app/button-app.types.ts';
import {
  BROWSERS,
  CHECK_TIMEOUT_MS,
  DISABLE_HEADER,
  DISABLE_TARGET_FILE,
  GOOD_SPECIMEN_ID,
  HASH_POLICY,
  HASH_RULE,
  HASH_STAGE_LABEL,
  OFF_TABLE_SPECIMEN_ID,
  TAMPER_FROM,
  TAMPER_TO,
  VERDICT_ROWS,
} from './acceptance.constants.ts';
import type { BrowserName, CheckRun, VerdictRow } from './acceptance.types.ts';
import { buildProject, isEgoInstalled, ruleName, runInstalledCheck, sortedUnique } from './acceptance.utils.ts';

// Approval note: the approve command asks a person in an interactive terminal, so these tests never run it.
// buildProject writes its result (the approved baseline and approval.json) with createApprovalRecord, the function approve calls.
// Everything else is the real path: the install script, the installed engine, and the installed check command in a child process.

const specimens = new Map<string, SpecimenEntry>(readSpecimenList().map((entry) => [entry.id, entry]));
const egoSkip = isEgoInstalled() ? false : 'ego-browser 가 이 컴퓨터에 없어 ego 연결부 시험을 건너뜁니다';
if (egoSkip) process.stderr.write(`알림: ${egoSkip}\n`);
const ALL_STAGES_COUNT = 5;

let scratch = '';
let server: StaticServer;
let folderCounter = 0;
const runs = new Map<string, Promise<CheckRun>>();

// One install and one check per row and connector; the cross-connector test reuses the same runs.
function runRow(row: VerdictRow, browser: BrowserName): Promise<CheckRun> {
  const key = `${row.row}:${row.specimenId}:${browser}`;
  const cached = runs.get(key);
  if (cached) return cached;
  folderCounter += 1;
  const folderName = `row${row.row}-${row.specimenId}-${browser}-${folderCounter}`;
  const projectRoot = buildProject(scratch, folderName, row.specimenId, server.url, {
    afterApproval: (root) => {
      if (row.kind === 'tamper-baseline') {
        const path = join(root, APPROVED_BASELINE_PATH);
        writeFileSync(path, readFileSync(path, 'utf8').replace(TAMPER_FROM, TAMPER_TO));
      }
      if (row.kind === 'eslint-disable') {
        const path = join(root, DISABLE_TARGET_FILE);
        writeFileSync(path, `${DISABLE_HEADER}${readFileSync(path, 'utf8')}`);
      }
    },
  });
  const run = runInstalledCheck(projectRoot, browser);
  runs.set(key, run);
  return run;
}

function describeFindings(run: CheckRun): string {
  return `종료 ${run.status}\n${run.stdout}${run.stderr}`;
}

// The checks that every bad specimen shares: exit 1, every expected rule present, nothing outside rules and alsoTrips, policies match the table.
function assertBadSpecimen(entry: SpecimenEntry, run: CheckRun): void {
  const found = sortedUnique(run.findings.map((reported) => reported.rule));
  const expected = entry.rules.map(ruleName);
  const allowed = new Set([...expected, ...entry.alsoTrips.map(ruleName)]);
  assert.equal(run.status, 1, describeFindings(run));
  for (const rule of expected) assert.ok(found.includes(rule), `기대한 규칙 ${rule} 이 없다: ${found.join(', ')}\n${run.stdout}`);
  const outside = found.filter((rule) => !allowed.has(rule));
  assert.deepEqual(outside, [], `rules 와 alsoTrips 밖의 규칙이 나왔다\n${run.stdout}`);
  const policies = new Set(run.findings.filter((reported) => expected.includes(reported.rule)).flatMap((reported) => reported.policies));
  for (const policy of entry.policies) assert.ok(policies.has(policy), `정책 ${policy} 이 기대한 규칙의 줄에 없다: ${[...policies].join(', ')}`);
  assert.equal(run.stages.length, ALL_STAGES_COUNT, `단계가 모두 돌아야 한다: ${run.stages.join(', ')}`);
}

function assertRow(row: VerdictRow, run: CheckRun): void {
  const entry = specimens.get(row.specimenId);
  assert.ok(entry, `specimens.json 에 ${row.specimenId} 가 없다`);
  if (row.kind === 'tamper-baseline') {
    assert.equal(run.status, 1, describeFindings(run));
    assert.deepEqual(run.stages, [HASH_STAGE_LABEL], '해시 오류 뒤에는 다른 단계가 돌지 않는다');
    assert.deepEqual(run.findings, [{ rule: HASH_RULE, policies: [HASH_POLICY] }], describeFindings(run));
    return;
  }
  if (row.kind === 'eslint-disable') {
    assert.equal(run.status, 1, describeFindings(run));
    const found = run.findings.map((reported) => reported.rule);
    for (const rule of entry.rules.map(ruleName)) assert.ok(found.includes(rule), `끄기 주석에도 ${rule} 이 그대로 나와야 한다\n${run.stdout}`);
    return;
  }
  if (entry.expect === 'pass') {
    assert.equal(run.status, 0, describeFindings(run));
    assert.deepEqual(run.findings, [], describeFindings(run));
    assert.equal(run.stages.length, ALL_STAGES_COUNT);
    return;
  }
  assertBadSpecimen(entry, run);
}

before(async () => {
  scratch = mkdtempSync(join(tmpdir(), 'uih-acceptance-'));
  server = await serveFolder(scratch);
});

after(async () => {
  await server.close();
  rmSync(scratch, { recursive: true, force: true });
});

for (const browser of BROWSERS) {
  const skip = browser === 'ego' ? egoSkip : false;
  describe(`완료 기준 판정표(CHECK-01~06, REF-01, REF-03): ${browser} 연결부로 설치부터 검사까지`, { skip }, () => {
    for (const row of VERDICT_ROWS) {
      test(`${row.row}. ${row.summary}`, { timeout: CHECK_TIMEOUT_MS }, async () => {
        assertRow(row, await runRow(row, browser));
      });
    }

    test('판정표 밖의 견본 layer-import: 모양 층을 직접 가져오면 uih/layer-imports 만 나온다 (CHECK-04)', { timeout: CHECK_TIMEOUT_MS }, async () => {
      const entry = specimens.get(OFF_TABLE_SPECIMEN_ID);
      assert.ok(entry);
      assertBadSpecimen(entry, await runRow({ row: 14, summary: '', specimenId: OFF_TABLE_SPECIMEN_ID, kind: 'specimen' }, browser));
    });
  });
}

describe('완료 기준: 두 연결부에서 같은 판정이 나온다(D-026, CHECK-02, CHECK-03)', { skip: egoSkip }, () => {
  const rows: VerdictRow[] = [...VERDICT_ROWS, { row: 14, summary: 'layer-import', specimenId: OFF_TABLE_SPECIMEN_ID, kind: 'specimen' }];
  for (const row of rows) {
    test(`${row.row}. ${row.summary || row.specimenId}: 종료 코드, 규칙 집합, 정책, 단계가 Playwright 와 ego 에서 같다`, { timeout: CHECK_TIMEOUT_MS }, async () => {
      const [playwright, ego] = await Promise.all([runRow(row, 'playwright'), runRow(row, 'ego')]);
      assert.equal(ego.status, playwright.status);
      assert.deepEqual(sortedUnique(ego.findings.map((reported) => reported.rule)), sortedUnique(playwright.findings.map((reported) => reported.rule)));
      assert.deepEqual(
        sortedUnique(ego.findings.flatMap((reported) => reported.policies)),
        sortedUnique(playwright.findings.flatMap((reported) => reported.policies)),
      );
      assert.deepEqual(ego.stages, playwright.stages);
    });
  }
});

test('좋은 견본이 판정표 첫 줄과 specimens.json 에서 같은 견본이다', () => {
  assert.equal(VERDICT_ROWS[0].specimenId, GOOD_SPECIMEN_ID);
  assert.equal(specimens.get(GOOD_SPECIMEN_ID)?.expect, 'pass');
});

import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { createApprovalRecord } from '../baseline/approval.utils.ts';
import { APPROVAL_PATH, APPROVED_BASELINE_PATH } from '../baseline/baseline.constants.ts';
import type { BrowserPort } from '../browser/browser.types.ts';
import { serveFolder, type StaticServer } from '../browser/static-server.utils.ts';
import { openBrowser } from '../browser/select.utils.ts';
import { CONFIG_PATH } from '../config/config.constants.ts';
import type { HarnessConfig } from '../config/config.types.ts';
import type { CheckStage, HarnessFinding } from '../report/report.types.ts';
import { CheckFlow } from './check.ts';
import type { ContractOutcome } from './check.types.ts';
import { runCheck } from './check.project.ts';

// The sample app lives in the harness repo. An installed copy of the engine has no fixtures and skips these tests.
const appRoot = fileURLToPath(new URL('../../../../../../fixtures/button-app', import.meta.url));
const entry = fileURLToPath(new URL('../cli/index.mjs', import.meta.url));
const appSkip = existsSync(appRoot) ? false : '하네스 저장소의 fixtures/button-app 이 없어 견본 앱 검사 시험을 건너뜁니다';

interface CliRun {
  status: number | null;
  stdout: string;
  stderr: string;
}

// Async on purpose: the test's static server lives in this process, and a blocking spawn would starve it.
function runCli(args: string[], cwd?: string): Promise<CliRun> {
  return new Promise((resolve) => {
    const child = spawn(process.execPath, [entry, ...args], { cwd });
    let stdout = '';
    let stderr = '';
    child.stdout.on('data', (chunk) => (stdout += chunk));
    child.stderr.on('data', (chunk) => (stderr += chunk));
    child.on('close', (status) => resolve({ status, stdout, stderr }));
  });
}

const finding = (stage: CheckStage): HarnessFinding => ({ stage, rule: `${stage}-rule`, policies: ['CHECK-03'], message: 'm', fix: 'f', location: {} });

// A flow that records which stage ran, to prove the fixed order without a browser.
class RecordingFlow extends CheckFlow {
  readonly calls: string[] = [];
  private readonly failing: Partial<Record<CheckStage, boolean>>;
  constructor(failing: Partial<Record<CheckStage, boolean>>) {
    super();
    this.failing = failing;
  }
  protected async verifyHash(): Promise<HarnessFinding[]> {
    this.calls.push('hash');
    return this.failing.hash ? [finding('hash')] : [];
  }
  protected async computeContract(): Promise<ContractOutcome> {
    this.calls.push('contract');
    return { contract: {} as never, findings: this.failing.contract ? [finding('contract')] : [] };
  }
  protected async lint(): Promise<HarnessFinding[]> {
    this.calls.push('lint');
    return this.failing.lint ? [finding('lint')] : [];
  }
  protected async render(): Promise<HarnessFinding[]> {
    this.calls.push('render');
    return this.failing.render ? [finding('render')] : [];
  }
  protected async behavior(): Promise<HarnessFinding[]> {
    this.calls.push('behavior');
    return [];
  }
  protected async release(): Promise<void> {
    this.calls.push('release');
  }
}

describe('검사 순서는 고정이다(CHECK-03, 아키텍처 5.5)', () => {
  test('해시, 계약, 정적, 렌더, 동작 순서로 돌고 끝에 정리한다', async () => {
    const flow = new RecordingFlow({});
    const result = await flow.run();
    assert.deepEqual(flow.calls, ['hash', 'contract', 'lint', 'render', 'behavior', 'release']);
    assert.deepEqual(result.stages, ['hash', 'contract', 'lint', 'render', 'behavior']);
    assert.equal(result.exitCode, 0);
  });

  test('해시가 다르면 해시 오류만 보고하고 다른 단계는 돌지 않는다', async () => {
    const flow = new RecordingFlow({ hash: true });
    const result = await flow.run();
    assert.deepEqual(flow.calls, ['hash', 'release']);
    assert.deepEqual(result.stages, ['hash']);
    assert.deepEqual(result.findings.map((entryFinding) => entryFinding.stage), ['hash']);
    assert.equal(result.exitCode, 1);
  });

  test('계약에 충돌이 있으면 충돌만 보고하고 뒤 단계는 돌지 않는다', async () => {
    const flow = new RecordingFlow({ contract: true });
    const result = await flow.run();
    assert.deepEqual(flow.calls, ['hash', 'contract', 'release']);
    assert.deepEqual(result.findings.map((entryFinding) => entryFinding.stage), ['contract']);
  });

  test('정적 검사와 렌더가 실패해도 동작 시험까지 돌고 오류를 한 번에 모은다', async () => {
    const flow = new RecordingFlow({ lint: true, render: true });
    const result = await flow.run();
    assert.deepEqual(flow.calls, ['hash', 'contract', 'lint', 'render', 'behavior', 'release']);
    assert.deepEqual(result.findings.map((entryFinding) => entryFinding.stage), ['lint', 'render']);
    assert.equal(result.exitCode, 1);
  });

  test('단계가 던져도 정리는 한다', async () => {
    class Broken extends RecordingFlow {
      protected override async lint(): Promise<HarnessFinding[]> {
        throw new Error('boom');
      }
    }
    const flow = new Broken({});
    await assert.rejects(flow.run(), /boom/);
    assert.equal(flow.calls.at(-1), 'release');
  });
});

describe('견본 앱 검사(CHECK-02, CHECK-03, REF-03)', { skip: appSkip }, () => {
  const scratch = mkdtempSync(join(tmpdir(), 'uih-check-'));
  const baselineBytes = (): Buffer => readFileSync(join(appRoot, 'baseline.proposed.json'));
  let server: StaticServer;

  // Builds a project the way the setup does: the specimen as the project, settings, the approved baseline and its hash.
  function makeProject(id: string, edit?: (projectRoot: string) => void): string {
    const projectRoot = join(scratch, `${id}-${Math.random().toString(36).slice(2, 8)}`);
    cpSync(join(appRoot, 'specimens', id), projectRoot, { recursive: true });
    mkdirSync(join(projectRoot, 'ui-harness'), { recursive: true });
    const config = JSON.parse(readFileSync(join(appRoot, 'config.json'), 'utf8')) as HarnessConfig;
    const base = `${server.url}/${projectRoot.slice(scratch.length + 1)}`;
    const live: HarnessConfig = {
      ...config,
      screens: config.screens.map((screen) => ({ ...screen, url: `${base}${new URL(screen.url).pathname}` })),
      specimen: { url: `${base}${new URL(config.specimen.url).pathname}` },
    };
    writeFileSync(join(projectRoot, CONFIG_PATH), `${JSON.stringify(live, null, 2)}\n`);
    const bytes = baselineBytes();
    writeFileSync(join(projectRoot, APPROVED_BASELINE_PATH), bytes);
    writeFileSync(join(projectRoot, APPROVAL_PATH), `${JSON.stringify(createApprovalRecord(bytes, '2026-12-03T00:00:00.000Z'), null, 2)}\n`);
    edit?.(projectRoot);
    return projectRoot;
  }

  const ruleSet = (findings: HarnessFinding[]): string[] => [...new Set(findings.map((entryFinding) => entryFinding.rule))].sort();

  before(async () => {
    server = await serveFolder(scratch);
  });
  after(async () => {
    await server.close();
    rmSync(scratch, { recursive: true, force: true });
  });

  test('good: 오류가 없고 종료 코드 0, 다섯 단계가 모두 돈다 (CHECK-02)', { timeout: 180_000 }, async () => {
    const result = await runCheck({ projectRoot: makeProject('good'), browser: 'playwright' });
    assert.deepEqual(result.findings, []);
    assert.equal(result.exitCode, 0);
    assert.deepEqual(result.stages, ['hash', 'contract', 'lint', 'render', 'behavior']);
  });

  test('size-override: uih/no-size-override 와 렌더 "버튼 값" 이 함께 나온다 (CHECK-02)', { timeout: 180_000 }, async () => {
    const result = await runCheck({ projectRoot: makeProject('size-override'), browser: 'playwright' });
    const rules = ruleSet(result.findings);
    assert.ok(rules.includes('uih/no-size-override'), rules.join(', '));
    assert.ok(rules.includes('버튼 값'), rules.join(', '));
    assert.equal(result.exitCode, 1);
    for (const entryFinding of result.findings) {
      assert.ok(entryFinding.policies.length > 0 && entryFinding.fix.length > 0 && entryFinding.message.length > 0, JSON.stringify(entryFinding));
    }
  });

  test('승인 기준 한 글자를 바꾸면 해시 오류만 나오고 브라우저도 열리지 않는다 (CHECK-03)', { timeout: 60_000 }, async () => {
    const projectRoot = makeProject('good', (root) => {
      const path = join(root, APPROVED_BASELINE_PATH);
      writeFileSync(path, readFileSync(path, 'utf8').replace('"fontSize": 20', '"fontSize": 21'));
    });
    let opened = 0;
    const result = await runCheck({
      projectRoot,
      browser: 'playwright',
      openBrowser: async (name): Promise<BrowserPort> => {
        opened += 1;
        return openBrowser(name);
      },
    });
    assert.deepEqual(result.stages, ['hash']);
    assert.deepEqual(result.findings.map((entryFinding) => `${entryFinding.stage}:${entryFinding.rule}`), ['hash:승인 해시']);
    assert.deepEqual(result.findings[0].policies, ['CHECK-03']);
    assert.equal(opened, 0);
    assert.equal(result.exitCode, 1);
  });

  test('승인 기록이 없으면 해시 오류만 나온다 (CHECK-03)', { timeout: 60_000 }, async () => {
    const result = await runCheck({ projectRoot: makeProject('good', (root) => rmSync(join(root, APPROVAL_PATH))), browser: 'playwright' });
    assert.deepEqual(result.stages, ['hash']);
    assert.equal(result.exitCode, 1);
  });

  test('eslint-disable 주석을 더해도 하네스 규칙 오류가 그대로 나온다 (CHECK-03)', { timeout: 180_000 }, async () => {
    const projectRoot = makeProject('size-override', (root) => {
      const path = join(root, 'src/app/home-screen.tsx');
      writeFileSync(path, `/* eslint-disable */\n/* eslint-disable uih/no-size-override */\n${readFileSync(path, 'utf8')}`);
    });
    const result = await runCheck({ projectRoot, browser: 'playwright' });
    assert.ok(ruleSet(result.findings).includes('uih/no-size-override'));
    assert.equal(result.exitCode, 1);
  });

  test('check 명령: good 는 0, size-override 는 1 로 끝나고 줄마다 정책 번호와 고치는 법을 낸다 (CHECK-03)', { timeout: 240_000 }, async () => {
    const good = await runCli(['check', makeProject('good'), '--browser', 'playwright']);
    assert.equal(good.status, 0, good.stdout + good.stderr);
    assert.match(good.stdout, /검사 통과/);
    const bad = await runCli(['check', makeProject('size-override'), '--browser', 'playwright']);
    assert.equal(bad.status, 1, bad.stdout + bad.stderr);
    assert.match(bad.stdout, /error {2}uih\/no-size-override {2}\[CHECK-02\]/);
    assert.match(bad.stdout, /error {2}버튼 값 {2}\[CHECK-0[26](, CHECK-0[26])?\]/);
    assert.match(bad.stdout, / {4}고치는 법: /);
  });

  test('프로젝트 루트를 주지 않으면 현재 폴더를 검사한다', { timeout: 120_000 }, async () => {
    const result = await runCli(['check', '--browser', 'playwright'], makeProject('good', (root) => rmSync(join(root, APPROVAL_PATH))));
    assert.equal(result.status, 1);
    assert.match(result.stdout, /승인 해시/);
  });

  test('모르는 연결부 이름은 사용법 오류 2 로 끝난다', async () => {
    const result = await runCli(['check', scratch, '--browser', 'nope']);
    assert.equal(result.status, 2);
    assert.match(result.stderr, /nope/);
  });
});

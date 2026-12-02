import { spawn, spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readFileSync, symlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { createApprovalRecord } from '../../skills/setup-web-ui-harness/assets/tools/web-ui-harness/baseline/approval.utils.ts';
import { APPROVAL_PATH, APPROVED_BASELINE_PATH } from '../../skills/setup-web-ui-harness/assets/tools/web-ui-harness/baseline/baseline.constants.ts';
import type { HarnessConfig } from '../../skills/setup-web-ui-harness/assets/tools/web-ui-harness/config/config.types.ts';
import {
  APPROVED_AT,
  BUTTON_APP_ROOT,
  CHECK_ENTRY,
  EGO_COMMAND,
  FINDING_LINE,
  FIXTURE_BASELINE_FILE,
  INSTALL_ENTRY,
  INSTALLED_CONFIG_PATH,
  REPO_NODE_MODULES,
  STAGE_SEPARATOR,
  STAGES_LINE,
} from './acceptance.constants.ts';
import type { BrowserName, CheckRun, ProjectOptions, ReportedFinding } from './acceptance.types.ts';

export function isEgoInstalled(): boolean {
  return spawnSync(EGO_COMMAND, ['--version'], { encoding: 'utf8' }).status === 0;
}

// "lint:uih/no-raw-button" to "uih/no-raw-button": the report prints the rule without its stage.
export function ruleName(specimenRule: string): string {
  return specimenRule.slice(specimenRule.indexOf(':') + 1);
}

export function sortedUnique(values: readonly string[]): string[] {
  return [...new Set(values)].sort();
}

export function parseReport(stdout: string): Pick<CheckRun, 'findings' | 'stages'> {
  const findings = stdout.split('\n').flatMap((line): ReportedFinding[] => {
    const match = FINDING_LINE.exec(line);
    return match ? [{ rule: match[1], policies: match[2].split(', ') }] : [];
  });
  const stagesText = STAGES_LINE.exec(stdout)?.[1];
  return { findings, stages: stagesText === undefined ? [] : stagesText.split(STAGE_SEPARATOR) };
}

// Async on purpose: the test's static server lives in this process, and a blocking spawn would starve it.
export function runInstalledCheck(projectRoot: string, browser: BrowserName): Promise<CheckRun> {
  return new Promise((resolve) => {
    const child = spawn(process.execPath, [CHECK_ENTRY, 'check', '.', '--browser', browser], { cwd: projectRoot });
    let stdout = '';
    let stderr = '';
    child.stdout.on('data', (chunk) => (stdout += chunk));
    child.stderr.on('data', (chunk) => (stderr += chunk));
    child.on('close', (status) => resolve({ status, stdout, stderr, ...parseReport(stdout) }));
  });
}

// Steps 1 to 4 of the flow: copy the specimen, run the real install script, point the installed config at the
// local server, then write the approval. The approve command asks a person in a terminal, so the test writes
// its result (the approved baseline and its record) with createApprovalRecord, the function approve uses.
// Dependencies are not installed: the repo's node_modules is linked into the project so the engine finds eslint and playwright.
export function buildProject(scratchRoot: string, folderName: string, specimenId: string, serverUrl: string, options: ProjectOptions = {}): string {
  const projectRoot = join(scratchRoot, folderName);
  cpSync(join(BUTTON_APP_ROOT, 'specimens', specimenId), projectRoot, { recursive: true });
  writeFileSync(join(projectRoot, 'package.json'), `${JSON.stringify({ name: 'acceptance-app', private: true }, null, 2)}\n`);
  options.beforeInstall?.(projectRoot);

  const install = spawnSync(process.execPath, [INSTALL_ENTRY, projectRoot, '--tool', 'claude', '--instructions', 'CLAUDE.md'], { encoding: 'utf8' });
  if (install.status !== 0) throw new Error(`설치가 실패했습니다 (${install.status}): ${install.stderr}${install.stdout}`);
  if (!existsSync(join(projectRoot, INSTALLED_CONFIG_PATH))) throw new Error('설치가 ui-harness/config.json 을 만들지 않았습니다');

  const appConfig = JSON.parse(readFileSync(join(BUTTON_APP_ROOT, 'config.json'), 'utf8')) as HarnessConfig;
  const base = `${serverUrl}/${folderName}`;
  const liveConfig: HarnessConfig = {
    ...appConfig,
    screens: appConfig.screens.map((screen) => ({ ...screen, url: `${base}${new URL(screen.url).pathname}` })),
    specimen: { url: `${base}${new URL(appConfig.specimen.url).pathname}` },
  };
  writeFileSync(join(projectRoot, INSTALLED_CONFIG_PATH), `${JSON.stringify(liveConfig, null, 2)}\n`);

  const baselineBytes = readFileSync(join(BUTTON_APP_ROOT, FIXTURE_BASELINE_FILE));
  mkdirSync(join(projectRoot, 'ui-harness'), { recursive: true });
  writeFileSync(join(projectRoot, APPROVED_BASELINE_PATH), baselineBytes);
  writeFileSync(join(projectRoot, APPROVAL_PATH), `${JSON.stringify(createApprovalRecord(baselineBytes, APPROVED_AT), null, 2)}\n`);

  symlinkSync(REPO_NODE_MODULES, join(projectRoot, 'node_modules'), 'dir');
  options.afterApproval?.(projectRoot);
  return projectRoot;
}

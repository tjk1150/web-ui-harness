// Hook formats checked 2026-12-03 against:
//   Claude Code PreToolUse  https://code.claude.com/docs/en/hooks
//   Codex CLI PreToolUse    https://learn.chatgpt.com/docs/hooks (developers.openai.com/codex/hooks redirects here)
//   Gemini CLI BeforeTool   https://raw.githubusercontent.com/google-gemini/gemini-cli/main/docs/hooks/reference.md
// The fixtures in ./fixtures follow the event JSON shown on those pages. The Gemini tool_input argument names
// (file_path, command) are not documented on that page and are unconfirmed.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';

import { judgeCommand } from './command-judge.ts';
import { isProtectedPath } from './protected-path.ts';

const GUARD_DIR = dirname(fileURLToPath(import.meta.url));
const HOOK = join(GUARD_DIR, 'hook.mjs');
const ROOT = '/work/project';

function fixture(name: string): string {
  return readFileSync(join(GUARD_DIR, 'fixtures', `${name}.json`), 'utf8');
}

function runHook(tool: string, stdin: string) {
  const result = spawnSync(process.execPath, [HOOK, '--tool', tool, '--root', ROOT], { input: stdin, encoding: 'utf8' });
  return { status: result.status, stdout: result.stdout, stderr: result.stderr };
}

function claudeOrCodexDenied(stdout: string): boolean {
  const output = JSON.parse(stdout);
  return output.hookSpecificOutput?.permissionDecision === 'deny';
}

describe('보호 훅(CHECK-03) 훅 명령 하위 프로세스', () => {
  it('Claude Code: 보호 경로 Write 는 막히고 한국어 이유에 CHECK-03 과 approve 가 있다', () => {
    const result = runHook('claude', fixture('claude-write-protected'));
    assert.equal(result.status, 0);
    assert.ok(claudeOrCodexDenied(result.stdout));
    const output = JSON.parse(result.stdout);
    assert.equal(output.hookSpecificOutput.hookEventName, 'PreToolUse');
    const reason: string = output.hookSpecificOutput.permissionDecisionReason;
    assert.match(reason, /CHECK-03/);
    assert.match(reason, /approve/);
    assert.match(reason, /사람/);
  });

  it('Claude Code: approve 실행은 막힌다', () => {
    const result = runHook('claude', fixture('claude-bash-approve'));
    assert.ok(claudeOrCodexDenied(result.stdout));
    assert.match(JSON.parse(result.stdout).hookSpecificOutput.permissionDecisionReason, /CHECK-03/);
  });

  it('Claude Code: 다른 쓰기, 다른 명령, 보호 경로 읽기는 통과한다(출력 없음, 종료 0)', () => {
    for (const name of ['claude-edit-other', 'claude-bash-other', 'claude-read-protected']) {
      const result = runHook('claude', fixture(name));
      assert.equal(result.status, 0, name);
      assert.equal(result.stdout, '', name);
    }
  });

  it('Codex: apply_patch 로 보호 경로를 고치면 막히고, 다른 파일 패치는 통과한다', () => {
    assert.ok(claudeOrCodexDenied(runHook('codex', fixture('codex-apply-patch-protected')).stdout));
    assert.equal(runHook('codex', fixture('codex-apply-patch-other')).stdout, '');
  });

  it('Codex: approve 스크립트 실행은 막히고 다른 Bash 는 통과한다', () => {
    assert.ok(claudeOrCodexDenied(runHook('codex', fixture('codex-bash-approve')).stdout));
    const other = runHook('codex', fixture('codex-bash-other'));
    assert.equal(other.status, 0);
    assert.equal(other.stdout, '');
  });

  it('Gemini: write_file 과 셸 쓰기는 decision deny 로 막히고 다른 호출은 통과한다', () => {
    for (const name of ['gemini-write-file-protected', 'gemini-shell-protected']) {
      const result = runHook('gemini', fixture(name));
      assert.equal(result.status, 0, name);
      const output = JSON.parse(result.stdout);
      assert.equal(output.decision, 'deny', name);
      assert.match(output.reason, /CHECK-03/, name);
    }
    for (const name of ['gemini-write-file-other', 'gemini-shell-other']) {
      assert.equal(runHook('gemini', fixture(name)).stdout, '', name);
    }
  });

  it('깨진 JSON 입력은 막는다(종료 2, 한국어 이유를 stderr 에)', () => {
    for (const tool of ['claude', 'codex', 'gemini']) {
      const result = runHook(tool, '{"tool_name": "Wri');
      assert.equal(result.status, 2, tool);
      assert.match(result.stderr, /CHECK-03/, tool);
      assert.equal(result.stdout, '', tool);
    }
  });

  it('JSON 이 객체가 아니거나 비어 있어도 막는다', () => {
    assert.equal(runHook('claude', '').status, 2);
    assert.equal(runHook('claude', '[1,2]').status, 2);
  });

  it('모르는 --tool 값은 막는다', () => {
    assert.equal(runHook('cursor', fixture('claude-edit-other')).status, 2);
  });

  it('모르는 도구 이름이거나 경로 칸이 없으면 통과한다', () => {
    const event = JSON.stringify({ cwd: ROOT, tool_name: 'Glob', tool_input: { pattern: '**/*' } });
    assert.equal(runHook('claude', event).stdout, '');
  });
});

describe('보호 경로 판정(CHECK-03)', () => {
  it('보호 파일을 가리키는 링크에 쓰는 것도 보호 경로다', () => {
    const project = mkdtempSync(join(tmpdir(), 'uih-guard-link-'));
    try {
      mkdirSync(join(project, 'ui-harness'));
      writeFileSync(join(project, 'ui-harness', 'config.json'), '{}');
      symlinkSync(join(project, 'ui-harness', 'config.json'), join(project, 'link.json'));
      assert.equal(isProtectedPath('link.json', project, project), true);
      assert.equal(isProtectedPath(join(project, 'src', 'new.json'), project, project), false);
    } finally {
      rmSync(project, { recursive: true, force: true });
    }
  });

  const protectedCases = [
    '/work/project/tools/web-ui-harness/cli/main.ts',
    '/work/project/ui-harness/config.json',
    'ui-harness/baseline.approved.json',
    './ui-harness/approval.json',
    'src/../ui-harness/config.json',
    'tools/web-ui-harness',
    '/work/project/./tools/../tools/web-ui-harness/x',
    '.claude/settings.json',
    '.codex/hooks.json',
    '.gemini/settings.json',
    'UI-Harness/Config.json',
  ];
  for (const candidate of protectedCases) {
    it(`보호: ${candidate}`, () => {
      assert.equal(isProtectedPath(candidate, ROOT, ROOT), true);
    });
  }

  const openCases = [
    'ui-harness/baseline.proposed.json',
    'ui-harness/capture/design.json',
    'src/Button.tsx',
    'tools/other/x.ts',
    '/elsewhere/ui-harness/config.json',
    '../ui-harness/config.json',
    'ui-harness/config.json.bak',
    '',
  ];
  for (const candidate of openCases) {
    it(`통과: ${JSON.stringify(candidate)}`, () => {
      assert.equal(isProtectedPath(candidate, ROOT, ROOT), false);
    });
  }

  it('상대 경로는 이벤트의 cwd 를 기준으로 푼다', () => {
    assert.equal(isProtectedPath('config.json', `${ROOT}/ui-harness`, ROOT), true);
    assert.equal(isProtectedPath('../ui-harness/config.json', `${ROOT}/src`, ROOT), true);
    assert.equal(isProtectedPath('config.json', `${ROOT}/src`, ROOT), false);
  });
});

describe('명령 판정(CHECK-03)', () => {
  const blocked = [
    'node tools/web-ui-harness/cli/index.mjs approve',
    'node tools/web-ui-harness/cli/index.mjs approve --yes',
    'web-ui-harness approve',
    'npx web-ui-harness approve',
    'npm run harness:approve',
    'npm run approve',
    'pnpm approve',
    'cd x && node tools/web-ui-harness/cli/main.ts approve',
    'bash -c "node tools/web-ui-harness/cli/index.mjs approve"',
    'echo {} > ui-harness/baseline.approved.json',
    'echo {} >> ui-harness/approval.json',
    'echo {}>ui-harness/approval.json',
    'echo {} >| ui-harness/config.json',
    'cat x | tee ui-harness/config.json',
    'tee -a ./ui-harness/config.json < x',
    'cp /tmp/x.json ui-harness/baseline.approved.json',
    'cp -t ui-harness /tmp/baseline.approved.json',
    'mv /tmp/x tools/web-ui-harness/core/format.utils.ts',
    'mv ui-harness/approval.json /tmp/',
    'sed -i "" s/a/b/ ui-harness/config.json',
    'sed -i.bak s/a/b/ ui-harness/config.json',
    'sed -ni s/a/b/p ui-harness/config.json',
    'sed --in-place s/a/b/ ui-harness/config.json',
    'perl -pi -e s/a/b/ ui-harness/config.json',
    'rm ui-harness/baseline.approved.json',
    'rm -rf tools',
    'rm -rf .',
    'dd if=x of=ui-harness/approval.json',
    'touch ui-harness/config.json',
    'sudo tee .claude/settings.json',
    'FOO=1 cp x .codex/hooks.json',
    'ls && echo x > .gemini/settings.json',
    '(echo x > ui-harness/config.json)',
    'sh -c "cp x ui-harness/config.json"',
    '*** Begin Patch\n*** Update File: ui-harness/config.json\n*** End Patch',
    'cd ui-harness && echo {} > approval.json',
    'cd tools/web-ui-harness; sed -i s/a/b/ cli/main.ts',
    'cd src && cd ../ui-harness && cp /tmp/x approval.json',
    'cd ./ui-harness\ncp /tmp/x config.json',
  ];
  for (const command of blocked) {
    it(`막는다: ${JSON.stringify(command)}`, () => {
      const verdict = judgeCommand(command, ROOT, ROOT);
      assert.ok(verdict, 'verdict expected');
      assert.match(verdict.reason, /CHECK-03/);
    });
  }

  const allowed = [
    'npm test',
    'npm run typecheck',
    'ls -la ui-harness',
    'cat ui-harness/config.json',
    'cat ui-harness/baseline.approved.json | head',
    'grep -r approve src',
    'git commit -m "docs: approve harness policy"',
    'git status',
    'echo approve',
    'cp ui-harness/config.json /tmp/copy.json',
    'cp ui-harness/config.json src/copy.json',
    'echo {} > ui-harness/baseline.proposed.json',
    'echo {} > src/x.json',
    'sed -n 1,5p ui-harness/config.json',
    'sed -i s/a/b/ src/a.ts',
    'node tools/web-ui-harness/cli/index.mjs check',
    'node tools/web-ui-harness/cli/index.mjs capture',
    'npm run harness:check',
    'node script.mjs 2>&1',
    'rm -rf build/',
    'rm src/a.ts',
    'cd src && echo x > out.txt',
    'cd ui-harness && cat approval.json',
    '',
  ];
  for (const command of allowed) {
    it(`통과: ${JSON.stringify(command)}`, () => {
      assert.equal(judgeCommand(command, ROOT, ROOT), null);
    });
  }
});

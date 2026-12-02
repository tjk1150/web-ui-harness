import { afterEach, beforeEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, relative } from 'node:path';

const SCRIPTS_DIR = import.meta.dirname;
const INSTALL_ENTRY = join(SCRIPTS_DIR, 'install.mjs');
const REPO_ROOT = join(SCRIPTS_DIR, '..', '..', '..');
const BLOCK_START = '<!-- web-ui-harness:start -->';
const BLOCK_END = '<!-- web-ui-harness:end -->';
const GUARD_FRAGMENT = 'tools/web-ui-harness/guard/hook.mjs';

type Snapshot = Readonly<Record<string, string>>;

let projectDir = '';

function writeProjectFile(relativePath: string, content: string): void {
  const target = join(projectDir, relativePath);
  mkdirSync(dirname(target), { recursive: true });
  writeFileSync(target, content);
}

function readProjectFile(relativePath: string): string {
  return readFileSync(join(projectDir, relativePath), 'utf8');
}

function readProjectJson(relativePath: string): Record<string, any> {
  return JSON.parse(readProjectFile(relativePath));
}

function projectHas(relativePath: string): boolean {
  return existsSync(join(projectDir, relativePath));
}

function listFiles(folder: string): string[] {
  return readdirSync(folder, { withFileTypes: true }).flatMap((entry) =>
    entry.isDirectory() ? listFiles(join(folder, entry.name)) : [join(folder, entry.name)],
  );
}

function snapshot(): Snapshot {
  const entries = listFiles(projectDir).map((file) => [
    relative(projectDir, file),
    createHash('sha256').update(readFileSync(file)).digest('hex'),
  ]);
  return Object.fromEntries(entries.sort());
}

function install(...args: string[]) {
  return spawnSync(process.execPath, [INSTALL_ENTRY, projectDir, ...args], { encoding: 'utf8' });
}

function makeReactProject(): void {
  writeProjectFile('package.json', `${JSON.stringify({ name: 'blank-react-app', private: true, dependencies: { react: '^19.0.0' } }, null, 2)}\n`);
  writeProjectFile('src/App.tsx', 'export function App() {\n  return <main>hello</main>;\n}\n');
}

beforeEach(() => {
  projectDir = mkdtempSync(join(tmpdir(), 'uih-install-'));
  makeReactProject();
});

afterEach(() => {
  rmSync(projectDir, { recursive: true, force: true });
});

describe('받아들이는 기준 1: 두 번 설치해도 결과가 같다', () => {
  test('모든 도구를 골라 두 번 설치하면 두 번째 뒤 파일 내용이 첫 번째와 바이트 단위로 같다', () => {
    writeProjectFile('CLAUDE.md', '# 내 지침\n\n내가 쓴 글.\n');
    const args = ['--tool', 'claude', '--tool', 'codex', '--tool', 'gemini', '--tool', 'cursor', '--instructions', 'CLAUDE.md'];
    const first = install(...args);
    assert.equal(first.status, 0, first.stderr);
    const afterFirst = snapshot();
    const second = install(...args);
    assert.equal(second.status, 0, second.stderr);
    assert.deepEqual(snapshot(), afterFirst);
    assert.match(second.stdout, /바뀐 파일 0개/);
  });

  test('지침 파일이 없어도 --instructions 로 만들고 두 번째 설치가 같다', () => {
    const args = ['--instructions', 'AGENTS.md'];
    assert.equal(install(...args).status, 0);
    const afterFirst = snapshot();
    assert.equal(install(...args).status, 0);
    assert.deepEqual(snapshot(), afterFirst);
  });

  test('엔진을 깔되 시험 파일과 testdata 는 깔지 않는다', () => {
    assert.equal(install('--instructions', 'CLAUDE.md').status, 0);
    const installed = listFiles(join(projectDir, 'tools', 'web-ui-harness')).map((file) => relative(projectDir, file));
    assert.ok(installed.length > 50);
    assert.deepEqual(installed.filter((file) => /\.test\.ts$|-test\.utils\.ts$|\/testdata\/|\/fixtures\//.test(file)), []);
    assert.ok(installed.includes('tools/web-ui-harness/cli/index.mjs'));
    assert.ok(installed.includes('tools/web-ui-harness/reference/ariakit/sources.json'));
  });
});

describe('받아들이는 기준 2: --dry-run 은 아무것도 쓰지 않는다', () => {
  test('바뀔 파일 목록만 보이고 프로젝트가 그대로다', () => {
    writeProjectFile('CLAUDE.md', '# 내 지침\n');
    const before = snapshot();
    const result = install('--dry-run', '--tool', 'claude', '--tool', 'codex', '--instructions', 'CLAUDE.md');
    assert.equal(result.status, 0, result.stderr);
    assert.deepEqual(snapshot(), before);
    assert.match(result.stdout, /tools\/web-ui-harness\/cli\/index\.mjs/);
    assert.match(result.stdout, /\.claude\/settings\.json/);
    assert.match(result.stdout, /\.codex\/hooks\.json/);
    assert.match(result.stdout, /바뀔 파일/);
  });
});

describe('받아들이는 기준 3: 도구를 골라 훅을 깐다', () => {
  test('codex 만 고르면 다른 도구의 훅 파일은 생기지 않는다', () => {
    assert.equal(install('--tool', 'codex', '--instructions', 'AGENTS.md').status, 0);
    assert.ok(projectHas('.codex/hooks.json'));
    assert.equal(projectHas('.claude/settings.json'), false);
    assert.equal(projectHas('.gemini/settings.json'), false);
    assert.equal(projectHas('.cursor'), false);
  });

  test('도구를 고르지 않으면 Claude Code 훅만 깐다', () => {
    assert.equal(install('--instructions', 'CLAUDE.md').status, 0);
    assert.ok(projectHas('.claude/settings.json'));
    assert.equal(projectHas('.codex/hooks.json'), false);
    assert.equal(projectHas('.gemini/settings.json'), false);
  });

  test('이미 깔린 도구는 --tool 없이 다시 돌려도 새 판으로 갱신한다', () => {
    assert.equal(install('--tool', 'gemini', '--instructions', 'AGENTS.md').status, 0);
    assert.equal(install('--instructions', 'AGENTS.md').status, 0);
    assert.equal(projectHas('.claude/settings.json'), false);
    assert.ok(projectHas('.gemini/settings.json'));
  });

  test('cursor 는 훅 파일이 없고 그 사실을 알린다', () => {
    const result = install('--tool', 'cursor', '--instructions', 'AGENTS.md');
    assert.equal(result.status, 0, result.stderr);
    assert.equal(projectHas('.cursor'), false);
    assert.equal(projectHas('.claude/settings.json'), false);
    assert.match(result.stdout, /Cursor.*훅/);
  });

  test('원래 있던 다른 설정과 훅이 남고, 우리 훅은 두 번 설치해도 하나다', () => {
    const otherHook = { matcher: 'Bash', hooks: [{ type: 'command', command: 'echo mine' }] };
    writeProjectFile(
      '.claude/settings.json',
      JSON.stringify({ permissions: { allow: ['Bash(ls)'] }, hooks: { PreToolUse: [otherHook], Stop: [{ hooks: [{ type: 'command', command: 'echo stop' }] }] } }, null, 2),
    );
    writeProjectFile('.codex/hooks.json', JSON.stringify({ hooks: { PreToolUse: [otherHook] }, note: 'keep' }, null, 2));
    const args = ['--tool', 'claude', '--tool', 'codex', '--instructions', 'CLAUDE.md'];
    assert.equal(install(...args).status, 0);
    assert.equal(install(...args).status, 0);
    for (const file of ['.claude/settings.json', '.codex/hooks.json']) {
      const preTool: any[] = readProjectJson(file).hooks.PreToolUse;
      assert.deepEqual(preTool[0], otherHook, file);
      const ours = preTool.filter((group) => JSON.stringify(group).includes(GUARD_FRAGMENT));
      assert.equal(ours.length, 1, file);
      assert.equal(preTool.length, 2, file);
    }
    const claude = readProjectJson('.claude/settings.json');
    assert.deepEqual(claude.permissions, { allow: ['Bash(ls)'] });
    assert.equal(claude.hooks.Stop[0].hooks[0].command, 'echo stop');
    assert.equal(readProjectJson('.codex/hooks.json').note, 'keep');
  });

  test('우리 훅 뒤에 사용자가 훅을 더해도 다시 설치하면 순서가 그대로다', () => {
    assert.equal(install('--tool', 'claude', '--instructions', 'CLAUDE.md').status, 0);
    const settings = readProjectJson('.claude/settings.json');
    const added = { matcher: 'Read', hooks: [{ type: 'command', command: 'echo later' }] };
    writeProjectFile('.claude/settings.json', JSON.stringify({ ...settings, hooks: { PreToolUse: [...settings.hooks.PreToolUse, added] } }, null, 2));
    const before = readProjectFile('.claude/settings.json');
    assert.equal(install('--tool', 'claude', '--instructions', 'CLAUDE.md').status, 0);
    assert.deepEqual(JSON.parse(readProjectFile('.claude/settings.json')), JSON.parse(before));
  });

  test('깨진 JSON 설정은 아무것도 쓰지 않고 멈춘다', () => {
    writeProjectFile('.claude/settings.json', '{ not json');
    const before = snapshot();
    const result = install('--tool', 'claude', '--instructions', 'CLAUDE.md');
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /settings\.json/);
    assert.deepEqual(snapshot(), before);
  });

  test('Claude Code 가 아닌 도구에는 단계 스킬을 .agents/skills 로 복사하고, Claude Code 만이면 복사하지 않는다', () => {
    assert.equal(install('--tool', 'claude', '--instructions', 'CLAUDE.md').status, 0);
    assert.equal(projectHas('.agents'), false);
    assert.equal(projectHas('.claude/skills'), false);
    assert.equal(install('--tool', 'codex', '--instructions', 'CLAUDE.md').status, 0);
    for (const skill of ['capture-design', 'approve-baseline', 'check-ui']) {
      assert.ok(projectHas(`.agents/skills/${skill}/SKILL.md`), skill);
      assert.ok(projectHas(`.agents/skills/${skill}/agents/openai.yaml`), skill);
    }
    assert.equal(projectHas('.agents/skills/setup-web-ui-harness'), false);
  });

  test('지침 파일이 CLAUDE.md 이면 Codex 와 Gemini CLI 가 그 파일을 읽도록 설정한다', () => {
    assert.equal(install('--tool', 'codex', '--tool', 'gemini', '--instructions', 'CLAUDE.md').status, 0);
    assert.match(readProjectFile('.codex/config.toml'), /project_doc_fallback_filenames = \["CLAUDE.md"\]/);
    assert.deepEqual(readProjectJson('.gemini/settings.json').context.fileName, ['GEMINI.md', 'CLAUDE.md']);
  });
});

describe('받아들이는 기준 4: 설치한 엔진과 훅이 프로젝트에서 돈다', () => {
  function runHook(command: string, args: readonly string[], event: object, env: Record<string, string> = {}) {
    return spawnSync(command, args, {
      input: JSON.stringify(event),
      encoding: 'utf8',
      cwd: projectDir,
      env: { ...process.env, ...env },
      shell: args.length === 0,
    });
  }

  test('node tools/web-ui-harness/cli/index.mjs --help 가 0 으로 끝난다', () => {
    assert.equal(install('--instructions', 'CLAUDE.md').status, 0);
    const result = spawnSync(process.execPath, ['tools/web-ui-harness/cli/index.mjs', '--help'], { cwd: projectDir, encoding: 'utf8' });
    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stdout, /web-ui-harness/);
    // The project's package.json has no "type". The engine folder carries its own, so Node does not warn.
    assert.doesNotMatch(result.stderr, /MODULE_TYPELESS_PACKAGE_JSON/);
  });

  test('Claude 훅 명령이 보호 경로 쓰기를 막고 다른 경로는 통과시킨다', () => {
    assert.equal(install('--tool', 'claude', '--instructions', 'CLAUDE.md').status, 0);
    const group = readProjectJson('.claude/settings.json').hooks.PreToolUse.find((entry: object) => JSON.stringify(entry).includes(GUARD_FRAGMENT));
    const hook = group.hooks[0];
    const args = (hook.args as string[]).map((value) => value.replace('${CLAUDE_PROJECT_DIR}', projectDir));
    const base = { hook_event_name: 'PreToolUse', cwd: projectDir, tool_name: 'Write' };
    const blocked = runHook(hook.command, args, { ...base, tool_input: { file_path: join(projectDir, 'ui-harness', 'baseline.approved.json'), content: '{}' } });
    assert.equal(blocked.status, 0, blocked.stderr);
    assert.match(blocked.stdout, /"permissionDecision":"deny"/);
    const engineEdit = runHook(hook.command, args, { ...base, tool_input: { file_path: join(projectDir, 'tools', 'web-ui-harness', 'lint', 'index.ts'), content: '' } });
    assert.match(engineEdit.stdout, /deny/);
    const allowed = runHook(hook.command, args, { ...base, tool_input: { file_path: join(projectDir, 'src', 'App.tsx'), content: 'x' } });
    assert.equal(allowed.status, 0);
    assert.equal(allowed.stdout, '');
  });

  test('도구의 작업 폴더가 하위 폴더여도 세 도구의 훅이 보호 경로 쓰기를 막는다(CHECK-03)', () => {
    spawnSync('git', ['init', '-q'], { cwd: projectDir });
    assert.equal(install('--tool', 'claude', '--tool', 'gemini', '--tool', 'codex', '--instructions', 'AGENTS.md').status, 0);
    const claudeHook = readProjectJson('.claude/settings.json').hooks.PreToolUse.find((entry: object) => JSON.stringify(entry).includes(GUARD_FRAGMENT)).hooks[0];
    const claudeArgs = (claudeHook.args as string[]).map((value) => value.replace('${CLAUDE_PROJECT_DIR}', projectDir));
    const geminiHook = readProjectJson('.gemini/settings.json').hooks.BeforeTool[0].hooks[0];
    const codexHook = readProjectJson('.codex/hooks.json').hooks.PreToolUse[0].hooks[0];
    const target = join(projectDir, 'ui-harness', 'approval.json');
    for (const folder of ['src', 'ui-harness']) {
      const cwd = join(projectDir, folder);
      const claude = runHook(claudeHook.command, claudeArgs, { hook_event_name: 'PreToolUse', cwd, tool_name: 'Write', tool_input: { file_path: target, content: '{}' } });
      assert.match(claude.stdout, /"permissionDecision":"deny"/, `claude, cwd ${folder}: ${claude.stderr}`);
      const gemini = runHook(geminiHook.command, [], { hook_event_name: 'BeforeTool', cwd, tool_name: 'write_file', tool_input: { file_path: target, content: '{}' } }, { GEMINI_PROJECT_DIR: projectDir });
      assert.match(gemini.stdout, /deny|block/i, `gemini, cwd ${folder}: ${gemini.stderr}`);
      const codex = runHook(codexHook.command, [], { hook_event_name: 'PreToolUse', cwd, tool_name: 'Write', tool_input: { file_path: target, content: '{}' } });
      assert.match(codex.stdout, /deny/, `codex, cwd ${folder}: ${codex.stderr}`);
    }
  });

  test('Gemini CLI 와 Codex 훅 명령도 보호 경로 쓰기와 approve 실행을 막는다', () => {
    spawnSync('git', ['init', '-q'], { cwd: projectDir });
    assert.equal(install('--tool', 'gemini', '--tool', 'codex', '--instructions', 'AGENTS.md').status, 0);
    const geminiHook = readProjectJson('.gemini/settings.json').hooks.BeforeTool[0].hooks[0];
    const gemini = runHook(geminiHook.command, [], { hook_event_name: 'BeforeTool', cwd: projectDir, tool_name: 'write_file', tool_input: { file_path: 'ui-harness/approval.json', content: '{}' } }, { GEMINI_PROJECT_DIR: projectDir });
    assert.equal(gemini.status, 0, gemini.stderr);
    assert.match(gemini.stdout, /deny|block/i);
    const codexHook = readProjectJson('.codex/hooks.json').hooks.PreToolUse[0].hooks[0];
    const codex = runHook(codexHook.command, [], { hook_event_name: 'PreToolUse', cwd: projectDir, tool_name: 'Bash', tool_input: { command: 'node tools/web-ui-harness/cli/index.mjs approve' } });
    assert.equal(codex.status, 0, codex.stderr);
    assert.match(codex.stdout, /deny/);
  });
});

describe('받아들이는 기준 5: 지침 파일 표시 밖의 글은 그대로다', () => {
  const USER_TEXT = '# 우리 팀 지침\n\n## 내가 쓴 규칙\n\n- 커밋은 작게 한다.\n';

  test('표시 밖의 글은 두 번 설치한 뒤에도 같고, 표시 안만 새로 쓴다', () => {
    writeProjectFile('CLAUDE.md', USER_TEXT);
    assert.equal(install('--instructions', 'CLAUDE.md').status, 0);
    const first = readProjectFile('CLAUDE.md');
    assert.ok(first.startsWith(USER_TEXT));
    assert.ok(first.includes(BLOCK_START) && first.includes(BLOCK_END));
    const tail = '\n## 내가 나중에 쓴 절\n\n끝.\n';
    const edited = first.replace(/- 커밋은 작게 한다\./, '- 커밋은 작게 한다.\n- 새 규칙.').replace('## web-ui-harness', '## 손으로 바꾼 제목') + tail;
    writeProjectFile('CLAUDE.md', edited);
    assert.equal(install('--instructions', 'CLAUDE.md').status, 0);
    const second = readProjectFile('CLAUDE.md');
    assert.ok(second.startsWith('# 우리 팀 지침\n\n## 내가 쓴 규칙\n\n- 커밋은 작게 한다.\n- 새 규칙.\n'));
    assert.ok(second.endsWith(tail));
    assert.equal(second.includes('손으로 바꾼 제목'), false);
    assert.ok(second.includes('## web-ui-harness'));
  });

  test('CLAUDE.md 와 AGENTS.md 가 둘 다 없고 --instructions 도 없으면 2 로 끝나고 아무것도 쓰지 않는다', () => {
    const before = snapshot();
    const result = install();
    assert.equal(result.status, 2);
    assert.deepEqual(snapshot(), before);
  });

  test('시작이나 끝 표시 하나만 남았으면 3 으로 끝나고 아무것도 쓰지 않는다', () => {
    writeProjectFile('CLAUDE.md', `# 지침\n\n${BLOCK_START}\n남은 글\n`);
    const before = snapshot();
    const result = install('--instructions', 'CLAUDE.md');
    assert.equal(result.status, 3);
    assert.match(result.stderr, /CLAUDE\.md:3/);
    assert.deepEqual(snapshot(), before);
  });
});

describe('설정, 승인 기록, package.json, .gitignore', () => {
  test('ui-harness/config.json 은 없을 때만 쓰고, 승인 기준과 승인 기록은 건드리지 않는다', () => {
    assert.equal(install('--instructions', 'CLAUDE.md').status, 0);
    assert.ok(projectHas('ui-harness/config.json'));
    assert.equal(projectHas('ui-harness/baseline.approved.json'), false);
    assert.equal(projectHas('ui-harness/approval.json'), false);
    writeProjectFile('ui-harness/config.json', '{"mine":true}\n');
    writeProjectFile('ui-harness/baseline.approved.json', '{"approved":1}\n');
    writeProjectFile('ui-harness/approval.json', '{"hash":"x"}\n');
    assert.equal(install('--instructions', 'CLAUDE.md').status, 0);
    assert.equal(readProjectFile('ui-harness/config.json'), '{"mine":true}\n');
    assert.equal(readProjectFile('ui-harness/baseline.approved.json'), '{"approved":1}\n');
    assert.equal(readProjectFile('ui-harness/approval.json'), '{"hash":"x"}\n');
  });

  test('package.json 에 스크립트와 devDependencies 를 더하되 있는 것은 덮지 않는다', () => {
    const original = {
      name: 'blank-react-app',
      private: true,
      scripts: { 'uih:check': 'my own check', test: 'vitest' },
      dependencies: { react: '^19.0.0', eslint: '^8.0.0' },
      devDependencies: { playwright: '^1.0.0' },
    };
    writeProjectFile('package.json', `${JSON.stringify(original, null, 4)}\n`);
    assert.equal(install('--instructions', 'CLAUDE.md').status, 0);
    const text = readProjectFile('package.json');
    assert.ok(text.includes('\n    "name"'), '들여쓰기를 지킨다');
    const merged = JSON.parse(text);
    assert.equal(merged.scripts['uih:check'], 'my own check');
    assert.equal(merged.scripts.test, 'vitest');
    assert.match(merged.scripts['uih:capture'], /tools\/web-ui-harness\/cli\/index\.mjs capture/);
    assert.match(merged.scripts['uih:validate'], /validate/);
    assert.equal(Object.keys(merged.scripts).some((name) => /approve/.test(name)), false);
    assert.equal(merged.devDependencies.playwright, '^1.0.0');
    assert.equal(merged.devDependencies.eslint, undefined);
    for (const name of ['@eslint/css', '@babel/core', '@babel/eslint-parser']) assert.ok(merged.devDependencies[name], name);
    assert.deepEqual(merged.dependencies, original.dependencies);
  });

  test('package.json 이 없으면 새로 만든다', () => {
    rmSync(join(projectDir, 'package.json'));
    assert.equal(install('--instructions', 'CLAUDE.md').status, 0);
    const created = readProjectJson('package.json');
    assert.match(created.scripts['uih:check'], /check/);
    assert.ok(created.devDependencies.eslint);
  });

  test('.gitignore 는 빠진 줄만 더하고 사용자의 줄을 지키며, npm install 은 돌리지 않는다', () => {
    writeProjectFile('.gitignore', 'node_modules\ndist\n');
    assert.equal(install('--instructions', 'CLAUDE.md').status, 0);
    const text = readProjectFile('.gitignore');
    assert.ok(text.startsWith('node_modules\ndist\n'));
    assert.equal(text.split('\n').filter((line) => line === 'ui-harness/capture/').length, 1);
    assert.equal(projectHas('node_modules'), false);
  });
});

describe('설치 결과 설명', () => {
  test('표, 흐름 그림, 다음 할 일을 표준 출력에 낸다', () => {
    const result = install('--tool', 'claude', '--tool', 'codex', '--instructions', 'CLAUDE.md');
    assert.equal(result.status, 0, result.stderr);
    for (const expected of ['| 깐 것 | 자리 | 누가 쓰나 | 보호 |', 'tools/web-ui-harness/', 'ui-harness/config.json', '.codex/hooks.json']) {
      assert.ok(result.stdout.includes(expected), expected);
    }
    assert.match(result.stdout, /시안.*capture.*제안.*approve.*check/s);
    assert.ok(result.stdout.includes('```text'));
    for (const step of ['npm install', 'npx playwright install chromium', '/hooks']) assert.ok(result.stdout.includes(step), step);
  });
});

describe('받아들이는 기준 6: 스킬 묶음 검사', () => {
  test('node tools/kb/skills.mjs . --dir skills 가 문제 0 으로 끝난다', () => {
    const result = spawnSync(process.execPath, ['tools/kb/skills.mjs', '.', '--dir', 'skills'], { cwd: REPO_ROOT, encoding: 'utf8' });
    assert.equal(result.status, 0, result.stdout + result.stderr);
    assert.ok(statSync(join(REPO_ROOT, 'skills', 'setup-web-ui-harness', 'SKILL.md')).isFile());
  });
});

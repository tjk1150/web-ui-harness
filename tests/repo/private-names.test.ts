import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

// The names to keep out live in a git-ignored file, one per line, so the list itself never enters the repository
// (D-030). Without that file (a fresh clone, CI) there is nothing to compare against and the test is skipped.
const repoRoot = fileURLToPath(new URL('../../', import.meta.url));
const listPath = `${repoRoot}.private-names`;

function privateNames(): string[] {
  return readFileSync(listPath, 'utf8')
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line.length > 0 && !line.startsWith('#'));
}

function repositoryFiles(): string[] {
  const output = execFileSync('git', ['ls-files', '--cached', '--others', '--exclude-standard', '-z'], {
    cwd: repoRoot,
    encoding: 'utf8',
  });
  return output.split('\0').filter((file) => file.length > 0 && existsSync(`${repoRoot}${file}`));
}

function hits(names: string[]): string[] {
  const found: string[] = [];
  for (const file of repositoryFiles()) {
    const text = readFileSync(`${repoRoot}${file}`, 'utf8');
    if (text.includes('\0')) continue;
    text.split('\n').forEach((line, index) => {
      const lower = line.toLowerCase();
      for (const name of names) {
        if (lower.includes(name.toLowerCase())) found.push(`${file}:${index + 1} (${name})`);
      }
    });
  }
  return found;
}

describe('특정 프로젝트와 시안의 이름을 저장소에 적지 않는다(D-030)', () => {
  test('추적하거나 추적할 파일에 금지 이름이 없다', { skip: !existsSync(listPath) && '.private-names 가 없다' }, () => {
    const found = hits(privateNames());
    assert.deepEqual(found, [], `일반 이름으로 바꿀 곳:\n${found.join('\n')}`);
  });
});

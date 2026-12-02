import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

import { MIN_NODE_VERSION } from './node-gate.constants.mjs';
import { checkNodeVersion } from './node-gate.utils.mjs';

const entry = fileURLToPath(new URL('./index.mjs', import.meta.url));

// Node 22.17 cannot load .ts files at all, so the real check is that the .mjs entry stops before it imports any.
// A preload replaces process.versions.node, which is the value the entry reads.
function runEntry(args: string[], fakeNodeVersion?: string) {
  const preload = fakeNodeVersion
    ? ['--import', `data:text/javascript,Object.defineProperty(process.versions,"node",{value:"${fakeNodeVersion}"})`]
    : [];
  return spawnSync(process.execPath, [...preload, entry, ...args], { encoding: 'utf8' });
}

describe('엔진 입구의 Node 판 확인(D-021)', () => {
  test('22.17.0 에서는 필요한 판과 지금 판을 밝히고 1 로 끝난다', () => {
    const result = runEntry(['--help'], '22.17.0');
    assert.equal(result.status, 1);
    assert.match(result.stderr, /22\.18\.0/);
    assert.match(result.stderr, /22\.17\.0/);
    assert.equal(result.stdout, '');
  });

  test('지금 판에서는 도움말을 내고 0 으로 끝난다', () => {
    const result = runEntry(['--help']);
    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stdout, /web-ui-harness/);
  });

  test('명령마다 --help 는 그 명령의 사용법을 내고 0 으로 끝난다', () => {
    for (const command of ['capture', 'validate', 'approve', 'check']) {
      const result = runEntry([command, '--help']);
      assert.equal(result.status, 0, `${command}: ${result.stderr}`);
      assert.match(result.stdout, new RegExp(`^web-ui-harness ${command}`), command);
    }
  });

  test('모르는 명령은 도움말과 함께 2 로 끝난다', () => {
    const result = runEntry(['no-such-command']);
    assert.equal(result.status, 2);
    assert.match(result.stderr, /no-such-command/);
  });

  test('판 비교는 부 판과 고침 판까지 본다', () => {
    assert.equal(MIN_NODE_VERSION, '22.18.0');
    assert.equal(checkNodeVersion('22.18.0'), null);
    assert.equal(checkNodeVersion('22.23.5'), null);
    assert.equal(checkNodeVersion('24.0.0'), null);
    assert.notEqual(checkNodeVersion('22.17.9'), null);
    assert.notEqual(checkNodeVersion('21.99.0'), null);
    assert.notEqual(checkNodeVersion('20.18.0'), null);
  });
});

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import type { Baseline } from '../baseline/baseline.types.ts';

const entry = fileURLToPath(new URL('./index.mjs', import.meta.url));
const proposedSample = fileURLToPath(new URL('../baseline/testdata/proposed.json', import.meta.url));

// A project folder with a proposal and, when given, a config whose design url is `configUrl`.
function project(configUrl: string | undefined): string {
  const root = mkdtempSync(join(tmpdir(), 'uih-validate-'));
  mkdirSync(join(root, 'ui-harness'));
  writeFileSync(join(root, 'ui-harness/baseline.proposed.json'), readFileSync(proposedSample));
  if (configUrl !== undefined) {
    const config = { design: { url: configUrl }, screens: [], specimen: { url: 'http://localhost:5173/uih-specimen.html' }, layers: {} };
    writeFileSync(join(root, 'ui-harness/config.json'), `${JSON.stringify(config, null, 2)}\n`);
  }
  return root;
}

function validateIn(root: string) {
  return spawnSync(process.execPath, [entry, 'validate'], { cwd: root, encoding: 'utf8' });
}

describe('validate: 제안의 시안 주소와 설정의 시안 주소(BASE-01)', () => {
  const proposalUrl = (JSON.parse(readFileSync(proposedSample, 'utf8')) as Baseline).design.url;

  test('주소가 다르면 두 주소를 밝혀 경고하고, 형식이 맞으면 0 으로 끝난다', () => {
    const result = validateIn(project('http://localhost:4173/other.html'));
    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stderr, /경고/);
    assert.ok(result.stderr.includes(proposalUrl), result.stderr);
    assert.ok(result.stderr.includes('http://localhost:4173/other.html'), result.stderr);
  });

  test('주소가 같으면 경고하지 않는다', () => {
    const result = validateIn(project(proposalUrl));
    assert.equal(result.status, 0, result.stderr);
    assert.doesNotMatch(result.stderr, /경고/);
  });

  test('설정 파일이 없으면 주소를 견주지 않는다', () => {
    const result = validateIn(project(undefined));
    assert.equal(result.status, 0, result.stderr);
    assert.doesNotMatch(result.stderr, /경고/);
  });
});

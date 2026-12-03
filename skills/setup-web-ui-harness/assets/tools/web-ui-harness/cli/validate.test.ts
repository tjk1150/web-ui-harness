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
function project(configUrl: string | undefined, options: { states?: string[]; evidence?: string; brokenConfig?: boolean; breakShape?: boolean } = {}): string {
  const root = mkdtempSync(join(tmpdir(), 'uih-validate-'));
  mkdirSync(join(root, 'ui-harness'));
  const proposal = JSON.parse(readFileSync(proposedSample, 'utf8')) as Baseline;
  if (options.evidence) proposal.roles[0].evidence = [options.evidence];
  if (options.breakShape) proposal.buttons[0].evidence = [];
  writeFileSync(join(root, 'ui-harness/baseline.proposed.json'), `${JSON.stringify(proposal, null, 2)}\n`);
  if (configUrl !== undefined) {
    const states = options.states?.map((name) => ({ name, actions: [{ click: '#open' }] }));
    const config = { design: { url: configUrl, ...(states ? { states } : {}) }, screens: [], specimen: { url: 'http://localhost:5173/uih-specimen.html' }, layers: {} };
    writeFileSync(join(root, 'ui-harness/config.json'), options.brokenConfig ? '{ "design": ' : `${JSON.stringify(config, null, 2)}\n`);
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

describe('validate: 상태 기록을 가리키는 근거(BASE-01)', () => {
  const proposalUrl = (JSON.parse(readFileSync(proposedSample, 'utf8')) as Baseline).design.url;

  test('설정에 있는 상태를 가리키는 근거는 받는다', () => {
    const result = validateIn(project(proposalUrl, { states: ['menu-open'], evidence: 'capture@menu-open:#menu li' }));
    assert.equal(result.status, 0, result.stderr);
  });

  test('설정에 없는 상태를 가리키는 근거는 상태 이름과 칸을 밝혀 거부한다', () => {
    const result = validateIn(project(proposalUrl, { states: ['menu-open'], evidence: 'capture@dialog:#dialog p' }));
    assert.equal(result.status, 1);
    assert.match(result.stderr, /dialog/);
    assert.match(result.stderr, /roles\[0\]\.evidence\[0\]/);
  });

  test('설정 파일이 없으면 상태 이름을 견주지 않는다', () => {
    const result = validateIn(project(undefined, { evidence: 'capture@dialog:#dialog p' }));
    assert.equal(result.status, 0, result.stderr);
  });

  test('설정 파일이 깨져 있으면 상태 근거를 견줄 수 없다고 거부한다', () => {
    const result = validateIn(project(proposalUrl, { states: ['menu-open'], evidence: 'capture@menu-open:#menu li', brokenConfig: true }));
    assert.equal(result.status, 1);
    assert.match(result.stderr, /ui-harness\/config\.json/);
    assert.match(result.stderr, /roles\[0\]\.evidence\[0\]/);
  });

  test('설정 파일이 깨져 있어도 상태 근거가 없으면 견주지 않는다', () => {
    const result = validateIn(project(proposalUrl, { brokenConfig: true }));
    assert.equal(result.status, 0, result.stderr);
  });

  test('형식 오류와 설정에 없는 상태 근거를 한 번에 모두 알린다', () => {
    const result = validateIn(project(proposalUrl, { states: ['menu-open'], evidence: 'capture@dialog:#dialog p', breakShape: true }));
    assert.equal(result.status, 1);
    assert.match(result.stderr, /buttons\[0\]\.evidence/);
    assert.match(result.stderr, /roles\[0\]\.evidence\[0\].*dialog|dialog.*roles\[0\]\.evidence\[0\]/);
  });
});

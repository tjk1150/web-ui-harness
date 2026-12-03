import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { createApprovalRecord, hashBaseline, verifyApproval } from './approval.utils.ts';
import { listUnjudgedReasons, validateBaseline } from './baseline.utils.ts';

const samplePath = fileURLToPath(new URL('./testdata/proposed.json', import.meta.url));
const entry = fileURLToPath(new URL('../cli/index.mjs', import.meta.url));

function sample(): any {
  return JSON.parse(readFileSync(samplePath, 'utf8'));
}

function fieldsOf(value: unknown) {
  return validateBaseline(value, 'baseline.proposed.json');
}

describe('기준 제안의 근거 칸(BASE-02)', () => {
  test('근거가 모두 있는 제안은 통과한다', () => {
    assert.deepEqual(fieldsOf(sample()), []);
  });

  for (const [label, edit, field] of [
    ['역할의 근거가 빈 배열', (value: any) => { value.roles[0].evidence = []; }, 'roles[0].evidence'],
    ['역할의 근거 칸 없음', (value: any) => { delete value.roles[1].evidence; }, 'roles[1].evidence'],
    ['버튼의 근거가 빈 글자', (value: any) => { value.buttons[0].evidence = ['']; }, 'buttons[0].evidence[0]'],
    ['화면 영역 선택자의 근거 없음', (value: any) => { value.screen.evidence = []; }, 'screen.evidence'],
    ['기획 기록에서 왔다는 의도에 기록 위치 없음', (value: any) => { delete value.intent.ref; }, 'intent.ref'],
    ['기획 기록에서 왔다는 이유에 기록 위치 없음', (value: any) => { delete value.reasons[2].ref; }, 'reasons[2].ref'],
    ['정답지 관계 적용에 근거 없음', (value: any) => { value.relations[0].evidence = []; }, 'relations[0].evidence'],
    ['예외에 근거 없음', (value: any) => { delete value.exceptions[0].evidence; }, 'exceptions[0].evidence'],
  ] as const) {
    test(`${label}이면 거부한다`, () => {
      const value = sample();
      edit(value);
      const problems = fieldsOf(value);
      const problem = problems.find((item) => item.field === field);
      assert.ok(problem, JSON.stringify(problems));
      assert.equal(problem.policy, 'BASE-02');
    });
  }

  test('의도의 출처가 기획 기록도 AI 추정도 아니면 거부한다', () => {
    const value = sample();
    value.intent.origin = 'guess';
    assert.ok(fieldsOf(value).some((item) => item.field === 'intent.origin'));
  });
});

describe('이유의 관계식(BASE-02, D-029)', () => {
  test('관계식도 판정 없음 표시도 없는 이유는 거부한다', () => {
    const value = sample();
    delete value.reasons[0].relation;
    const problem = fieldsOf(value).find((item) => item.field === 'reasons[0].relation');
    assert.ok(problem);
    assert.equal(problem.policy, 'BASE-02');
  });

  for (const [label, relation, field] of [
    ['비율에 값이 없음', { kind: 'ratio', numerator: 'button:md/primary.paddingInline', denominator: 'role:label.fontSize' }, 'reasons[0].relation.value'],
    ['순서에 작은 쪽이 없음', { kind: 'order', greater: 'role:title.fontSize' }, 'reasons[0].relation.lesser'],
    ['단계 수가 0', { kind: 'step', upper: 'role:title', lower: 'role:head', steps: 0 }, 'reasons[0].relation.steps'],
    ['같음의 한쪽이 없는 버튼', { kind: 'equal', a: 'button:lg/primary.height', b: 'button:md/primary.height' }, 'reasons[0].relation.a'],
    ['없는 역할을 가리킴', { kind: 'order', greater: 'role:display.fontSize', lesser: 'role:title.fontSize' }, 'reasons[0].relation.greater'],
    ['단계에 역할 아닌 값', { kind: 'step', upper: 'button:md/primary.height', lower: 'role:head', steps: 1 }, 'reasons[0].relation.upper'],
    ['모르는 꼴', { kind: 'about' }, 'reasons[0].relation.kind'],
  ] as const) {
    test(`관계를 담은 이유의 관계식이 불완전하면 거부한다: ${label}`, () => {
      const value = sample();
      value.reasons[0].relation = relation;
      const problems = fieldsOf(value);
      assert.ok(problems.some((item) => item.field === field), JSON.stringify(problems));
    });
  }

  test('네 꼴의 관계식을 모두 받는다', () => {
    const value = sample();
    value.reasons.push(
      { id: 'R-04', text: '제목은 소제목보다 크다', origin: 'ai-guess', relation: { kind: 'order', greater: 'role:title.fontSize', lesser: 'role:head.fontSize' } },
      { id: 'R-05', text: '가로 여백은 글자 크기의 일정 배수다', origin: 'ai-guess', relation: { kind: 'ratio', numerator: 'button:md/primary.paddingInline', denominator: 'role:label.fontSize', value: 1.0667 } },
    );
    assert.deepEqual(fieldsOf(value), []);
  });

  test('관계로 바꿀 수 없는 이유는 판정 없음으로 통과하고 따로 모인다', () => {
    const value = sample();
    assert.deepEqual(fieldsOf(value), []);
    assert.deepEqual(listUnjudgedReasons(value).map((reason) => reason.id), ['R-03']);
  });

  test('역할이 가리키는 이유 번호가 없으면 거부한다', () => {
    const value = sample();
    value.roles[0].reasons = ['R-99'];
    assert.ok(fieldsOf(value).some((item) => item.field === 'roles[0].reasons[0]'));
  });

  test('이유 번호가 겹치면 거부한다', () => {
    const value = sample();
    value.reasons[1].id = 'R-01';
    assert.ok(fieldsOf(value).some((item) => item.field === 'reasons[1].id'));
  });
});

describe('승인 해시 대조(CHECK-03)', () => {
  function approvedProject(): string {
    const root = mkdtempSync(join(tmpdir(), 'uih-approval-'));
    mkdirSync(join(root, 'ui-harness'));
    const bytes = readFileSync(samplePath);
    writeFileSync(join(root, 'ui-harness/baseline.approved.json'), bytes);
    writeFileSync(join(root, 'ui-harness/approval.json'), JSON.stringify(createApprovalRecord(bytes, '2026-12-03T00:00:00.000Z'), null, 2));
    return root;
  }

  test('승인한 그대로면 대조가 맞는다', () => {
    const result = verifyApproval(approvedProject());
    assert.equal(result.ok, true, result.message);
  });

  test('기준의 숫자 한 글자를 바꾸면 대조가 실패한다', () => {
    const root = approvedProject();
    const path = join(root, 'ui-harness/baseline.approved.json');
    writeFileSync(path, readFileSync(path, 'utf8').replace('"height": 40', '"height": 41'));
    const result = verifyApproval(root);
    assert.equal(result.ok, false);
    assert.match(result.message, /CHECK-03/);
  });

  test('공백 한 글자만 더해도 대조가 실패한다', () => {
    const root = approvedProject();
    const path = join(root, 'ui-harness/baseline.approved.json');
    writeFileSync(path, `${readFileSync(path, 'utf8')} `);
    assert.equal(verifyApproval(root).ok, false);
  });

  test('승인 기록이 없으면 대조가 실패한다', () => {
    const root = mkdtempSync(join(tmpdir(), 'uih-approval-'));
    mkdirSync(join(root, 'ui-harness'));
    writeFileSync(join(root, 'ui-harness/baseline.approved.json'), readFileSync(samplePath));
    const result = verifyApproval(root);
    assert.equal(result.ok, false);
    assert.match(result.message, /approval\.json/);
  });

  test('해시는 sha256 16진수다', () => {
    assert.equal(hashBaseline(Buffer.from('a')), 'ca978112ca1bbdcafac231b39a23dc4da786eff8147c4e72b9807785afee48bb');
  });
});

describe('validate 명령(BASE-02)', () => {
  test('좋은 제안은 0, 근거가 빈 제안은 1 로 끝난다', () => {
    const good = spawnSync(process.execPath, [entry, 'validate', samplePath], { encoding: 'utf8' });
    assert.equal(good.status, 0, good.stderr);
    const value = sample();
    value.roles[0].evidence = [];
    const badPath = join(mkdtempSync(join(tmpdir(), 'uih-validate-')), 'baseline.proposed.json');
    writeFileSync(badPath, JSON.stringify(value));
    const bad = spawnSync(process.execPath, [entry, 'validate', badPath], { encoding: 'utf8' });
    assert.equal(bad.status, 1);
    assert.match(bad.stderr, /roles\[0\]\.evidence/);
    assert.match(bad.stderr, /BASE-02/);
  });
});

describe('상태 기록을 가리키는 근거의 꼴(BASE-01)', () => {
  test('capture@<상태>:<선택자> 꼴은 받는다', () => {
    const value = sample();
    value.roles[0].evidence = ['capture@menu-open:#menu > li:nth-of-type(1)', 'capture@대화상자:#dialog p'];
    assert.deepEqual(fieldsOf(value), []);
  });

  for (const bad of ['capture@:#x', 'capture@a/b:#x', 'capture@menu-open', 'capture@menu-open:']) {
    test(`${bad} 는 상태 이름이나 선택자가 빠지거나 틀린 근거라 오류다`, () => {
      const value = sample();
      value.roles[0].evidence = [bad];
      assert.deepEqual(fieldsOf(value).map((problem) => problem.field), ['roles[0].evidence[0]']);
    });
  }
});

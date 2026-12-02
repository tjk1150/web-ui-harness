import { describe, test } from 'node:test';
import assert from 'node:assert/strict';

import type { HarnessLintResult } from '../lint/lint-run.types.ts';
import { exitCodeFor, formatReport, lintResultsToFindings } from './report.utils.ts';
import type { HarnessFinding } from './report.types.ts';

const root = '/work/project';

function lintResult(filePath: string, messages: { ruleId: string | null; message: string; line: number; column: number }[]): HarnessLintResult {
  return { filePath, messages: messages.map((entry) => ({ ...entry, severity: 2 })) } as unknown as HarnessLintResult;
}

describe('린트 결과를 하네스 오류로 바꾼다(CHECK-03)', () => {
  test('메시지의 정책 번호와 고치는 법을 따로 떼어 낸다', () => {
    const [finding] = lintResultsToFindings(
      [lintResult(`${root}/src/app/home.tsx`, [{ ruleId: 'uih/no-size-override', message: 'CHECK-02 위반: 높이를 덮어썼습니다. 고치는 법: 덮어쓰기를 지우세요.', line: 8, column: 3 }])],
      root,
    );
    assert.equal(finding.stage, 'lint');
    assert.equal(finding.rule, 'uih/no-size-override');
    assert.deepEqual(finding.policies, ['CHECK-02']);
    assert.equal(finding.message, 'CHECK-02 위반: 높이를 덮어썼습니다.');
    assert.equal(finding.fix, '덮어쓰기를 지우세요.');
    assert.deepEqual(finding.location, { file: 'src/app/home.tsx', line: 8, column: 3 });
  });

  test('고치는 법이 메시지에 없으면 규칙별 안내를 붙인다', () => {
    const [finding] = lintResultsToFindings(
      [lintResult(`${root}/src/app/home.tsx`, [{ ruleId: 'uih/no-raw-button', message: 'CHECK-04: 동작 층 파일 밖에서 <button> 을 직접 쓸 수 없습니다.', line: 1, column: 1 }])],
      root,
    );
    assert.deepEqual(finding.policies, ['CHECK-04']);
    assert.match(finding.fix, /제품 층 버튼/);
  });

  test('규칙 번호가 없는 문법 오류도 정책 번호와 고치는 법이 있다', () => {
    const [finding] = lintResultsToFindings([lintResult(`${root}/src/a.tsx`, [{ ruleId: null, message: 'Unexpected token', line: 2, column: 4 }])], root);
    assert.equal(finding.rule, '구문 오류');
    assert.ok(finding.policies.length > 0 && finding.fix.length > 0);
  });
});

describe('린트 꼴 보고(architecture 5.5 단계 6)', () => {
  const findings: HarnessFinding[] = [
    { stage: 'lint', rule: 'uih/no-size-override', policies: ['CHECK-02'], message: '높이를 덮어썼습니다', fix: '지우세요', location: { file: 'src/a.tsx', line: 8, column: 3 } },
    { stage: 'render', rule: '버튼 값', policies: ['CHECK-02', 'CHECK-06'], message: '높이 44px, 기대 40px', fix: '값을 맞추세요', location: { url: 'http://h/index.html', width: 375, selector: '#a' } },
  ];

  test('줄마다 위치, 규칙, 정책 번호, 메시지, 고치는 법이 있다', () => {
    const text = formatReport(findings, ['hash', 'contract', 'lint']);
    assert.match(text, /src\/a\.tsx\n {2}8:3 {2}error {2}uih\/no-size-override {2}\[CHECK-02\] {2}높이를 덮어썼습니다\n {4}고치는 법: 지우세요/);
    assert.match(text, /http:\/\/h\/index\.html\n {2}너비 375px {2}error {2}버튼 값 {2}\[CHECK-02, CHECK-06\] {2}높이 44px, 기대 40px \(선택자: #a\)\n {4}고치는 법: 값을 맞추세요/);
    assert.match(text, /실행한 단계: 승인 해시 대조 > 계약 계산 > 정적 검사/);
    assert.match(text, /검사 실패: 오류 2개/);
  });

  test('오류가 없으면 통과를 알린다', () => {
    assert.match(formatReport([]), /검사 통과: 오류 0개/);
  });

  test('종료 코드는 오류가 있으면 1, 없으면 0 이다', () => {
    assert.equal(exitCodeFor(findings), 1);
    assert.equal(exitCodeFor([]), 0);
  });
});

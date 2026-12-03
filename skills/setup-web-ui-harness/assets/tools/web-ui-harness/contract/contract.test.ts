import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import type { Baseline, ButtonValues, Reason, TextRole } from '../baseline/baseline.types.ts';
import { loadReferenceBundle } from '../reference/reference.utils.ts';
import { LINE_CAP_GAP_EXPRESSION } from './contract.constants.ts';
import type { CalcEvaluator, Contract, ValueMap } from './contract.types.ts';
import { computeContract, expectButtonValues } from './contract.ts';
import { checkRule } from './rule.utils.ts';

const proposedPath = fileURLToPath(new URL('../baseline/testdata/proposed.json', import.meta.url));
const reference = loadReferenceBundle(fileURLToPath(new URL('./testdata/bundle', import.meta.url)));

// A stand-in for the browser: cap height is half the font size. The real evaluator is tested in calc.test.ts.
const fakeEvaluate: CalcEvaluator = async (requests) =>
  requests.map((request) => {
    assert.equal(request.expression, LINE_CAP_GAP_EXPRESSION);
    return request.lineHeight - request.fontSize * 0.5;
  });

function sample(): Baseline {
  return JSON.parse(readFileSync(proposedPath, 'utf8')) as Baseline;
}

function button(size: string, variant: string, role: string, fields: Partial<ButtonValues>): ButtonValues {
  return {
    size, variant, role, height: 40, paddingBlock: 10, paddingInline: 16, radius: 8, borderWidth: 0,
    color: '#ffffff', background: '#3366ff', fontFamily: 'Pretendard', evidence: ['capture:x'], ...fields,
  };
}

function withRelations(baseline: Baseline, ids: string[]): Baseline {
  return { ...baseline, relations: ids.map((id) => ({ ref: `button/${id}`, evidence: [`ariakit:button/relations.json#${id}`] })) };
}

// Two sizes that one k_py and one s explain: md 15px/20px and sm 13px/18px.
function twoSizes(): Baseline {
  const roles: TextRole[] = [
    ...sample().roles,
    { name: 'small', fontSize: 13, lineHeight: 18, evidence: ['capture:x'] },
  ];
  return {
    ...withRelations(sample(), ['padding-block', 'padding-inline', 'height']),
    exceptions: [],
    roles,
    buttons: [
      button('md', 'primary', 'label', { height: 40, paddingBlock: 10, paddingInline: 16 }),
      button('sm', 'primary', 'small', { height: 36, paddingBlock: 9, paddingInline: 14 }),
    ],
  };
}

// Same, but the small button keeps a 36px height with 8px padding: 8 / 14 is too small a ratio for 10 / 15.
function conflictingSizes(): Baseline {
  const base = twoSizes();
  return {
    ...base,
    roles: base.roles.map((role) => (role.name === 'small' ? { ...role, fontSize: 14, lineHeight: 20 } : role)),
    buttons: [base.buttons[0], { ...base.buttons[1], paddingBlock: 8, height: 36 }],
  };
}

async function contractOf(baseline: Baseline, approvedReasons: readonly Reason[] = []): Promise<Contract> {
  return computeContract({ baseline, approvedReasons, reference, evaluate: fakeEvaluate });
}

describe('계약 계산: 크기별 기대 값(REF-01)', () => {
  test('승인 기준의 두 크기를 같은 계수로 맞추고 충돌이 없다', async () => {
    const contract = await contractOf(twoSizes());
    assert.deepEqual(contract.conflicts, []);
    assert.deepEqual(contract.appliedRelations, ['button/padding-block', 'button/padding-inline', 'button/height']);
    const kPy = contract.coefficients['padding-block'];
    assert.equal(kPy.name, 'k_py');
    assert.deepEqual(kPy.fittedFrom, ['md/primary', 'sm/primary']);
    assert.ok(kPy.min <= kPy.value && kPy.value <= kPy.max);
    // md needs k_py in [9.5/15, 10.5/15], sm in [8.5/13, 9.5/13]; together [0.6538, 0.7].
    assert.ok(Math.abs(kPy.min - 8.5 / 13) < 1e-9 && Math.abs(kPy.max - 10.5 / 15) < 1e-9, JSON.stringify(kPy));
  });

  test('계수로 승인한 두 크기의 값을 다시 만들어 낸다', async () => {
    const contract = await contractOf(twoSizes());
    const md = await expectButtonValues(contract, { fontSize: 15, lineHeight: 20, borderWidth: 0, fontFamily: 'Pretendard' }, fakeEvaluate);
    assert.equal(md.paddingBlock, 10);
    assert.equal(md.height, 40);
    assert.ok(Math.abs((md.paddingInline ?? NaN) - 16) <= 0.5, String(md.paddingInline));
    const sm = await expectButtonValues(contract, { fontSize: 13, lineHeight: 18, borderWidth: 0, fontFamily: 'Pretendard' }, fakeEvaluate);
    assert.equal(sm.paddingBlock, 9);
    assert.equal(sm.height, 36);
    assert.ok(Math.abs((sm.paddingInline ?? NaN) - 14) <= 0.5, String(sm.paddingInline));
  });

  test('승인하지 않은 다른 크기의 기대 값을 낸다', async () => {
    const contract = await contractOf(twoSizes());
    const large = await expectButtonValues(contract, { fontSize: 18, lineHeight: 26, borderWidth: 0, fontFamily: 'Pretendard' }, fakeEvaluate);
    // k_py in [0.6538, 0.7] gives round(18 * k_py) = 12 (11.77 to 12.6, middle 12.2).
    assert.equal(large.paddingBlock, 12);
    assert.equal(large.height, 26 + 24);
    // s is in [0.44, 0.478]; the gap is 26 - 9 = 17.
    assert.ok((large.paddingInline ?? NaN) >= 12 + 17 * 0.44 - 1e-9 && (large.paddingInline ?? NaN) <= 12 + 17 * 0.478 + 1e-9, String(large.paddingInline));
  });

  test('테두리는 높이에 양쪽으로 더한다', async () => {
    const contract = await contractOf(twoSizes());
    const bordered = await expectButtonValues(contract, { fontSize: 15, lineHeight: 20, borderWidth: 1, fontFamily: 'Pretendard' }, fakeEvaluate);
    assert.equal(bordered.height, 42);
  });

  test('관계를 적용하지 않으면 그 값의 기대 값은 없다', async () => {
    const contract = await contractOf(withRelations(twoSizes(), ['padding-block']));
    const expected = await expectButtonValues(contract, { fontSize: 15, lineHeight: 20, borderWidth: 0, fontFamily: 'Pretendard' }, fakeEvaluate);
    assert.deepEqual(expected, { paddingBlock: 10 });
  });
});

describe('계약 계산: 관계 충돌(REF-01)', () => {
  test('주 버튼 40px 와 작은 버튼 36px 가 같은 k_py 로 맞지 않으면 충돌을 낸다', async () => {
    const contract = await contractOf(conflictingSizes());
    const conflicts = contract.conflicts.filter((conflict) => conflict.kind === 'coefficient');
    assert.equal(conflicts.length, 1);
    assert.equal(conflicts[0].relation, 'padding-block');
    assert.deepEqual([...conflicts[0].subjects].sort(), ['md/primary', 'sm/primary']);
    assert.equal(conflicts[0].policy, 'REF-01');
    assert.match(conflicts[0].message, /k_py/);
    assert.equal(contract.coefficients['padding-block'], undefined);
  });

  test('시안 값을 예외로 둔 버튼은 계수를 맞출 때 빼서 충돌이 풀린다', async () => {
    const base = conflictingSizes();
    const excepted: Baseline = {
      ...base,
      exceptions: [{ what: 'button:sm/primary.paddingBlock', reason: '작은 버튼은 시안 값을 지킨다', evidence: ['capture:x'] }],
    };
    const contract = await contractOf(excepted);
    assert.deepEqual(contract.conflicts, []);
    assert.deepEqual(contract.coefficients['padding-block'].fittedFrom, ['md/primary']);
  });

  test('높이가 글자 줄 높이, 세로 여백, 테두리로 설명되지 않으면 충돌을 낸다', async () => {
    const base = twoSizes();
    const broken: Baseline = { ...base, buttons: [{ ...base.buttons[0], height: 44 }, base.buttons[1]] };
    const conflicts = (await contractOf(broken)).conflicts;
    assert.deepEqual(conflicts.map((conflict) => [conflict.kind, conflict.subjects]), [['height', ['md/primary']]]);
  });

  test('버튼이 쓰는 글자 역할이 없으면 충돌을 낸다', async () => {
    const base = twoSizes();
    const broken: Baseline = { ...base, buttons: [{ ...base.buttons[0], role: 'ghost' }, base.buttons[1]] };
    const conflicts = (await contractOf(broken)).conflicts;
    assert.deepEqual(conflicts.map((conflict) => [conflict.kind, conflict.subjects]), [['missing-role', ['md/primary']]]);
  });

  test('정답지에 없는 관계를 적용하면 충돌, 계산기가 없는 관계는 따로 적는다', async () => {
    const base: Baseline = {
      ...twoSizes(),
      relations: [
        { ref: 'button/no-such-relation', evidence: ['x'] },
        { ref: 'shared/radius', evidence: ['x'] },
        { ref: 'button/padding-block', evidence: ['x'] },
      ],
    };
    const contract = await contractOf(base);
    assert.deepEqual(contract.conflicts.map((conflict) => [conflict.kind, conflict.relation]), [['unknown-relation', 'button/no-such-relation']]);
    assert.deepEqual(contract.unsupportedRelations, ['shared/radius']);
    assert.deepEqual(contract.appliedRelations, ['button/padding-block']);
  });
});

describe('계약 계산: 뜻 없는 계수 경고(REF-01)', () => {
  // A fixed-height button: 56px tall, no vertical padding. k_py = 0 fits it without a conflict.
  function fixedHeight(): Baseline {
    const base = twoSizes();
    return {
      ...withRelations(base, ['padding-block']),
      buttons: [
        button('md', 'primary', 'label', { height: 56, paddingBlock: 0, paddingInline: 16 }),
        button('sm', 'primary', 'small', { height: 48, paddingBlock: 0, paddingInline: 14 }),
      ],
    };
  }

  test('세로 여백이 모두 0 이라 k_py 가 0 이어도 맞으면, 충돌 없이 경고를 낸다', async () => {
    const contract = await contractOf(fixedHeight());
    assert.deepEqual(contract.conflicts, []);
    assert.equal(contract.warnings.length, 1, JSON.stringify(contract.warnings));
    assert.equal(contract.warnings[0].relation, 'padding-block');
    assert.deepEqual(contract.warnings[0].subjects, ['md/primary', 'sm/primary']);
    assert.match(contract.warnings[0].message, /k_py/);
    assert.match(contract.warnings[0].message, /0/);
  });

  test('세로 여백이 글자 크기를 따르면 경고하지 않는다', async () => {
    const contract = await contractOf(twoSizes());
    assert.deepEqual(contract.warnings, []);
  });
});

describe('이유의 관계식을 검사 규칙으로(BASE-02, CHECK-01)', () => {
  test('승인한 이유만 계약의 규칙이 된다', async () => {
    const baseline = sample();
    const approved = baseline.reasons.filter((reason) => reason.id === 'R-01');
    const contract = await contractOf(baseline, approved);
    assert.deepEqual(contract.rules.map((rule) => rule.reasonId), ['R-01']);
  });

  test('승인하지 않은 이유가 깨져도 충돌이 아니다', async () => {
    const baseline = sample();
    const broken: Baseline = { ...baseline, buttons: [{ ...baseline.buttons[0], height: 44 }, baseline.buttons[1]] };
    assert.deepEqual((await contractOf(broken, [])).conflicts, []);
    assert.deepEqual((await contractOf(broken, [])).rules, []);
  });

  test('판정 없는 이유는 규칙이 아니라 따로 적는다', async () => {
    const contract = await contractOf(sample(), sample().reasons);
    assert.deepEqual(contract.rules.map((rule) => rule.reasonId), ['R-01', 'R-02']);
    assert.deepEqual(contract.unjudgedReasons.map((reason) => reason.id), ['R-03']);
  });

  test('승인한 기준의 이유는 그대로 지켜지면 충돌이 없다', async () => {
    assert.deepEqual((await contractOf(sample(), sample().reasons)).conflicts, []);
  });

  test('새 값이 승인한 관계식을 깨면 충돌이다: 주 버튼 높이만 바꾸면 보조 버튼과 같음이 깨진다(CHECK-01)', async () => {
    const approved = sample();
    const proposed: Baseline = { ...approved, buttons: [{ ...approved.buttons[0], height: 44 }, approved.buttons[1]] };
    const conflicts = (await contractOf(proposed, approved.reasons)).conflicts;
    assert.equal(conflicts.length, 1);
    assert.equal(conflicts[0].kind, 'reason');
    assert.equal(conflicts[0].relation, 'R-02');
    assert.equal(conflicts[0].policy, 'CHECK-01');
    assert.deepEqual([...conflicts[0].subjects].sort(), ['button:md/primary.height', 'button:md/secondary.height']);
  });

  test('이유는 제안이 아니라 승인했던 관계식으로 판정한다', async () => {
    const approved = sample();
    const rewritten = approved.reasons.map((reason) => (reason.id === 'R-02' ? { ...reason, relation: { kind: 'none' as const } } : reason));
    const proposed: Baseline = { ...approved, reasons: rewritten, buttons: [{ ...approved.buttons[0], height: 44 }, approved.buttons[1]] };
    assert.equal((await contractOf(proposed, approved.reasons)).conflicts.length, 1);
  });

  test('글자 단계 이유가 깨지면 충돌이다: 소제목이 화면 제목과 같아진다', async () => {
    const approved = sample();
    const proposed: Baseline = { ...approved, roles: approved.roles.map((role) => (role.name === 'head' ? { ...role, fontSize: 20 } : role)) };
    const conflicts = (await contractOf(proposed, approved.reasons)).conflicts;
    assert.deepEqual(conflicts.map((conflict) => [conflict.kind, conflict.relation]), [['reason', 'R-01']]);
  });
});

describe('관계식 네 꼴의 판정(CHECK-01, CHECK-06)', () => {
  const values: ValueMap = {
    'role:title.fontSize': 20,
    'role:head.fontSize': 17,
    'role:label.fontSize': 15,
    'button:md/primary.height': 40,
    'button:md/secondary.height': 40,
    'button:md/primary.paddingInline': 16,
    'role:label.lineHeight': 8,
  };

  test('순서: 큰 쪽이 작은 쪽보다 커야 한다', () => {
    const rule = { kind: 'order', greater: 'role:title.fontSize', lesser: 'role:head.fontSize' } as const;
    assert.equal(checkRule({ reasonId: 'R', text: 't', relation: rule }, values), undefined);
    assert.match(checkRule({ reasonId: 'R', text: 't', relation: rule }, { ...values, 'role:head.fontSize': 20 })?.message ?? '', /보다 커야/);
    // Within 0.5px the two are the same, so one is not greater.
    assert.ok(checkRule({ reasonId: 'R', text: 't', relation: rule }, { ...values, 'role:head.fontSize': 19.7 }));
  });

  test('단계: 승인한 글자 단계에서 n 단계 위여야 한다', () => {
    const one = { kind: 'step', upper: 'role:title', lower: 'role:head', steps: 1 } as const;
    const two = { kind: 'step', upper: 'role:title', lower: 'role:label', steps: 2 } as const;
    assert.equal(checkRule({ reasonId: 'R', text: 't', relation: one }, values), undefined);
    assert.equal(checkRule({ reasonId: 'R', text: 't', relation: two }, values), undefined);
    const wrong = { reasonId: 'R', text: 't', relation: { ...one, steps: 2 } };
    assert.match(checkRule(wrong, values)?.message ?? '', /1 단계/);
    // Both roles at one size sit on the same step.
    assert.ok(checkRule({ reasonId: 'R', text: 't', relation: one }, { ...values, 'role:head.fontSize': 20 }));
  });

  test('비율: 분자 / 분모가 정해진 값이다', () => {
    const rule = { kind: 'ratio', numerator: 'button:md/primary.paddingInline', denominator: 'role:label.fontSize', value: 1.0667 } as const;
    assert.equal(checkRule({ reasonId: 'R', text: 't', relation: rule }, values), undefined);
    assert.ok(checkRule({ reasonId: 'R', text: 't', relation: rule }, { ...values, 'button:md/primary.paddingInline': 20 }));
  });

  test('같음: 0.5px 안이면 같고 1px 벗어나면 다르다(CHECK-06)', () => {
    const rule = { kind: 'equal', a: 'button:md/primary.height', b: 'button:md/secondary.height' } as const;
    const check = (height: number) => checkRule({ reasonId: 'R', text: 't', relation: rule }, { ...values, 'button:md/primary.height': height });
    assert.equal(check(40.4), undefined);
    assert.ok(check(41));
  });

  test('잰 값이 없는 대상은 위반이다', () => {
    const rule = { kind: 'equal', a: 'button:md/primary.height', b: 'button:lg/primary.height' } as const;
    assert.match(checkRule({ reasonId: 'R', text: 't', relation: rule }, values)?.message ?? '', /button:lg\/primary\.height/);
  });
});

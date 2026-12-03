import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { verifyApproval } from '../baseline/approval.utils.ts';
import { APPROVAL_PATH, APPROVED_BASELINE_PATH, PROPOSED_BASELINE_PATH } from '../baseline/baseline.constants.ts';
import type { Baseline, ButtonValues, TextRole } from '../baseline/baseline.types.ts';
import { LINE_CAP_GAP_EXPRESSION } from '../contract/contract.constants.ts';
import type { CalcEvaluator } from '../contract/contract.types.ts';
import { loadReferenceBundle } from '../reference/reference.utils.ts';
import { confirmationPhrase } from './approve.utils.ts';
import { runApprove } from './approve.session.ts';
import type { ApproveDeps, ApproveIo } from './approve.types.ts';

const proposedSample = fileURLToPath(new URL('../baseline/testdata/proposed.json', import.meta.url));
const reference = loadReferenceBundle(fileURLToPath(new URL('../contract/testdata/bundle', import.meta.url)));

// Cap height is half the font size, as in the contract tests.
const fakeEvaluate: CalcEvaluator = async (requests) =>
  requests.map((request) => {
    assert.equal(request.expression, LINE_CAP_GAP_EXPRESSION);
    return request.lineHeight - request.fontSize * 0.5;
  });

function sample(): Baseline {
  return JSON.parse(readFileSync(proposedSample, 'utf8')) as Baseline;
}

function button(size: string, variant: string, role: string, fields: Partial<ButtonValues>): ButtonValues {
  return {
    size, variant, role, height: 40, paddingBlock: 10, paddingInline: 16, radius: 8, borderWidth: 0,
    color: '#ffffff', background: '#3366ff', fontFamily: 'Pretendard', evidence: ['capture:x'], ...fields,
  };
}

// md 15px/20px with padding 10 and sm 14px/20px with padding 8: one k_py cannot explain both.
function conflictingProposal(): Baseline {
  const roles: TextRole[] = [...sample().roles, { name: 'small', fontSize: 14, lineHeight: 20, evidence: ['capture:x'] }];
  return {
    ...sample(),
    exceptions: [],
    roles,
    relations: ['padding-block', 'padding-inline', 'height'].map((id) => ({ ref: `button/${id}`, evidence: [`ariakit:button/relations.json#${id}`] })),
    buttons: [
      button('md', 'primary', 'label', { height: 40, paddingBlock: 10, paddingInline: 16 }),
      button('md', 'secondary', 'label', { height: 40, paddingBlock: 10, paddingInline: 16 }),
      button('sm', 'primary', 'small', { height: 36, paddingBlock: 8, paddingInline: 14 }),
    ],
  };
}

function cleanProposal(): Baseline {
  return { ...sample(), relations: [], exceptions: [] };
}

interface Session {
  root: string;
  out: string[];
  err: string[];
  asked: string[];
  deps: ApproveDeps;
}

function startSession(options: { proposal?: Baseline; approved?: Baseline; answers: string[]; interactive?: boolean }): Session {
  const root = mkdtempSync(join(tmpdir(), 'uih-approve-'));
  mkdirSync(join(root, 'ui-harness'));
  if (options.proposal) writeFileSync(join(root, PROPOSED_BASELINE_PATH), `${JSON.stringify(options.proposal, null, 2)}\n`);
  if (options.approved) writeFileSync(join(root, APPROVED_BASELINE_PATH), `${JSON.stringify(options.approved, null, 2)}\n`);
  const out: string[] = [];
  const err: string[] = [];
  const asked: string[] = [];
  const answers = [...options.answers];
  const io: ApproveIo = {
    write: (text) => out.push(text),
    error: (text) => err.push(text),
    ask: async (question) => {
      asked.push(question);
      return answers.shift() ?? '';
    },
  };
  const deps: ApproveDeps = {
    projectRoot: root, io, isInteractive: () => options.interactive ?? true, evaluate: fakeEvaluate, reference, now: () => new Date('2026-12-03T00:00:00.000Z'),
  };
  return { root, out, err, asked, deps };
}

function phraseFor(proposal: Baseline): string {
  return confirmationPhrase(Buffer.from(`${JSON.stringify(proposal, null, 2)}\n`));
}

describe('승인 명령: 대화형 터미널이 아니면 쓰지 않는다(CHECK-03)', () => {
  test('입출력이 대화형이 아니면 묻지도 쓰지도 않고 1 로 끝난다', async () => {
    const session = startSession({ proposal: cleanProposal(), answers: [phraseFor(cleanProposal())], interactive: false });
    assert.equal(await runApprove(session.deps), 1);
    assert.equal(session.asked.length, 0);
    assert.equal(existsSync(join(session.root, APPROVED_BASELINE_PATH)), false);
    assert.equal(existsSync(join(session.root, APPROVAL_PATH)), false);
    assert.match(session.err.join(''), /대화형 터미널/);
  });
});

describe('승인 명령: 승인 화면의 내용(BASE-02, CHECK-01)', () => {
  test('제안과 지난 승인 기준의 차이, 판정 없는 이유를 보인다', async () => {
    const approved = cleanProposal();
    const proposal: Baseline = { ...approved, roles: approved.roles.map((role) => (role.name === 'label' ? { ...role, fontSize: 16 } : role)) };
    const session = startSession({ proposal, approved, answers: ['아니오'] });
    await runApprove(session.deps);
    const screen = session.out.join('');
    assert.match(screen, /role:label|roles\[label\]/);
    assert.match(screen, /15/);
    assert.match(screen, /16/);
    assert.match(screen, /판정 없는 이유/);
    assert.match(screen, /R-03/);
  });

  test('처음 승인이면 지난 승인 기준이 없다고 밝힌다', async () => {
    const session = startSession({ proposal: cleanProposal(), answers: ['아니오'] });
    await runApprove(session.deps);
    assert.match(session.out.join(''), /처음 승인/);
  });

  test('계약 계산의 맞춘 계수를 보인다', async () => {
    const proposal: Baseline = { ...cleanProposal(), relations: [{ ref: 'button/padding-block', evidence: ['x'] }] };
    const session = startSession({ proposal, answers: ['아니오'] });
    await runApprove(session.deps);
    assert.match(session.out.join(''), /k_py/);
  });

  test('세로 여백이 0 인 고정 높이 버튼에 세로 여백 관계를 쓰면 계약 계산에 경고를 보인다', async () => {
    const base = cleanProposal();
    const proposal: Baseline = {
      ...base,
      relations: [{ ref: 'button/padding-block', evidence: ['x'] }],
      buttons: base.buttons.map((item) => ({ ...item, height: 56, paddingBlock: 0 })),
    };
    const session = startSession({ proposal, answers: ['아니오'] });
    await runApprove(session.deps);
    assert.match(session.out.join(''), /경고: .*k_py/);
  });

  test('형식이 틀린 제안은 승인 화면 앞에서 1 로 끝난다', async () => {
    const session = startSession({ proposal: { ...cleanProposal(), roles: [] }, answers: [] });
    assert.equal(await runApprove(session.deps), 1);
    assert.equal(session.asked.length, 0);
    assert.equal(existsSync(join(session.root, APPROVED_BASELINE_PATH)), false);
  });

  test('제안 파일이 없으면 1 로 끝난다', async () => {
    const session = startSession({ answers: [] });
    assert.equal(await runApprove(session.deps), 1);
    assert.match(session.err.join(''), /baseline\.proposed\.json/);
  });
});

describe('승인 명령: 확인 문구(CHECK-03)', () => {
  test('문구를 맞게 넣으면 승인 기준과 해시를 쓰고, 해시 대조가 통과한다', async () => {
    const proposal = cleanProposal();
    const session = startSession({ proposal, answers: [phraseFor(proposal)] });
    assert.equal(await runApprove(session.deps), 0);
    const written = JSON.parse(readFileSync(join(session.root, APPROVED_BASELINE_PATH), 'utf8')) as Baseline;
    assert.deepEqual(written, proposal);
    const record = JSON.parse(readFileSync(join(session.root, APPROVAL_PATH), 'utf8'));
    assert.equal(record.approvedAt, '2026-12-03T00:00:00.000Z');
    assert.equal(record.baseline, APPROVED_BASELINE_PATH);
    assert.equal(verifyApproval(session.root).ok, true);
  });

  test('승인한 기준을 한 글자 바꾸면 해시 대조가 실패한다', async () => {
    const proposal = cleanProposal();
    const session = startSession({ proposal, answers: [phraseFor(proposal)] });
    await runApprove(session.deps);
    const path = join(session.root, APPROVED_BASELINE_PATH);
    writeFileSync(path, readFileSync(path, 'utf8').replace('"fontSize": 20', '"fontSize": 21'));
    const check = verifyApproval(session.root);
    assert.equal(check.ok, false);
    assert.match(check.message, /CHECK-03/);
  });

  test('문구를 틀리게 넣으면 아무것도 쓰지 않고 1 로 끝난다', async () => {
    const session = startSession({ proposal: cleanProposal(), answers: ['승인합니다'] });
    assert.equal(await runApprove(session.deps), 1);
    assert.equal(existsSync(join(session.root, APPROVED_BASELINE_PATH)), false);
    assert.equal(existsSync(join(session.root, APPROVAL_PATH)), false);
  });

  test('문구는 승인할 기준의 내용에 묶인다: 다른 기준의 문구로는 승인되지 않는다', async () => {
    const other: Baseline = { ...cleanProposal(), intent: { text: '다른 의도', origin: 'ai-guess' } };
    const session = startSession({ proposal: cleanProposal(), answers: [phraseFor(other)] });
    assert.equal(await runApprove(session.deps), 1);
    assert.equal(existsSync(join(session.root, APPROVED_BASELINE_PATH)), false);
  });
});

describe('승인 명령: 관계 충돌은 고른 뒤에만 승인한다(REF-01, CHECK-01)', () => {
  test('충돌을 고르지 않으면 문구를 묻지 않고 아무것도 쓰지 않는다', async () => {
    const session = startSession({ proposal: conflictingProposal(), answers: ['잘못'] });
    assert.equal(await runApprove(session.deps), 1);
    assert.equal(session.asked.some((question) => question.includes('확인 문구')), false);
    assert.equal(existsSync(join(session.root, APPROVED_BASELINE_PATH)), false);
    assert.match(session.err.join(''), /충돌/);
  });

  test('충돌에서 승인하지 않는다를 고르면 아무것도 쓰지 않는다', async () => {
    const session = startSession({ proposal: conflictingProposal(), answers: ['5'] });
    assert.equal(await runApprove(session.deps), 1);
    assert.equal(existsSync(join(session.root, APPROVED_BASELINE_PATH)), false);
  });

  test('시안 값을 예외로 두고 까닭을 적으면 승인 기준 파일의 예외에 들어간다', async () => {
    const proposal = conflictingProposal();
    const session = startSession({ proposal, answers: ['4', '작은 버튼은 시안 값을 지킨다'] });
    // The phrase depends on the final baseline, so the first run finds it from the screen text.
    await runApprove(session.deps);
    const phrase = /승인 [0-9a-f]{8}/.exec(session.out.join(''))?.[0];
    assert.ok(phrase, '확인 문구가 화면에 나와야 한다');
    const again = startSession({ proposal, answers: ['4', '작은 버튼은 시안 값을 지킨다', phrase] });
    assert.equal(await runApprove(again.deps), 0);
    const written = JSON.parse(readFileSync(join(again.root, APPROVED_BASELINE_PATH), 'utf8')) as Baseline;
    assert.deepEqual(written.exceptions.map((entry) => [entry.what, entry.reason]), [['button:sm/primary.paddingBlock', '작은 버튼은 시안 값을 지킨다']]);
    assert.equal(verifyApproval(again.root).ok, true);
  });

  test('예외의 까닭이 비어 있으면 그 충돌은 고르지 않은 것이다', async () => {
    const session = startSession({ proposal: conflictingProposal(), answers: ['4', '   '] });
    assert.equal(await runApprove(session.deps), 1);
    assert.equal(existsSync(join(session.root, APPROVED_BASELINE_PATH)), false);
  });

  test('관계식을 따르게 고르면 그 버튼의 값이 관계식의 값으로 바뀌어 기준 파일에 들어간다', async () => {
    const proposal: Baseline = { ...conflictingProposal(), relations: [{ ref: 'button/padding-block', evidence: ['x'] }] };
    // Option 3: make sm/primary follow the relation fitted from md/primary (k_py = 10 / 15).
    const probe = startSession({ proposal, answers: ['3'] });
    await runApprove(probe.deps);
    const phrase = /승인 [0-9a-f]{8}/.exec(probe.out.join(''))?.[0];
    assert.ok(phrase);
    const session = startSession({ proposal, answers: ['3', phrase] });
    assert.equal(await runApprove(session.deps), 0);
    const written = JSON.parse(readFileSync(join(session.root, APPROVED_BASELINE_PATH), 'utf8')) as Baseline;
    const small = written.buttons.find((entry) => entry.size === 'sm')!;
    assert.equal(small.paddingBlock, 9);
    assert.deepEqual(written.exceptions, []);
    assert.equal(verifyApproval(session.root).ok, true);
  });

  test('새 값이 지난 승인 기준의 이유를 깨면 충돌이고, 받아들이지 않으면 쓰지 않는다', async () => {
    const approved = cleanProposal();
    const proposal: Baseline = { ...approved, buttons: [{ ...approved.buttons[0], height: 44 }, approved.buttons[1]] };
    const session = startSession({ proposal, approved, answers: ['2'] });
    assert.equal(await runApprove(session.deps), 1);
    assert.match(session.out.join(''), /R-02/);
    assert.equal(readFileSync(join(session.root, APPROVED_BASELINE_PATH), 'utf8'), `${JSON.stringify(approved, null, 2)}\n`);
  });

  test('새 값을 받아들이고 이전 이유를 놓으면 승인할 수 있다', async () => {
    const approved = cleanProposal();
    const proposal: Baseline = { ...approved, buttons: [{ ...approved.buttons[0], height: 44 }, approved.buttons[1]] };
    const probe = startSession({ proposal, approved, answers: ['1'] });
    await runApprove(probe.deps);
    const phrase = /승인 [0-9a-f]{8}/.exec(probe.out.join(''))?.[0];
    assert.ok(phrase);
    const session = startSession({ proposal, approved, answers: ['1', phrase] });
    assert.equal(await runApprove(session.deps), 0);
    assert.equal(verifyApproval(session.root).ok, true);
  });
});

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';

import type { ButtonValues, Reason } from '../baseline/baseline.types.ts';
import type { Contract, ExpectedButtonValues } from '../contract/contract.types.ts';
import { rulesFromReasons } from '../contract/rule.utils.ts';
import { compareScreen } from './compare-screen.ts';
import type { MeasuredButton, MeasuredText, RenderContext } from './render.types.ts';

const approved: ButtonValues = {
  size: 'md', variant: 'primary', role: 'label', height: 40, paddingBlock: 9, paddingInline: 16, radius: 8, borderWidth: 1,
  color: '#ffffff', background: '#2d5be3', fontFamily: 'sans-serif', evidence: [],
};

function contractOf(reasons: Reason[] = []): Contract {
  return {
    roles: [
      { name: 'title', fontSize: 20, lineHeight: 28, evidence: [] },
      { name: 'label', fontSize: 15, lineHeight: 20, evidence: [] },
    ],
    buttons: [approved],
    coefficients: {},
    appliedRelations: [],
    unsupportedRelations: [],
    rules: rulesFromReasons(reasons),
    unjudgedReasons: [],
    conflicts: [],
    warnings: [],
  };
}

const text = (overrides: Partial<MeasuredText>): MeasuredText => ({ selector: 'h1', text: '제목', role: 'title', fontSize: 20, lineHeight: 28, ...overrides });
const button = (overrides: Partial<MeasuredButton>): MeasuredButton => ({
  selector: 'button', text: '저장', part: 'button', size: 'md', variant: 'primary', role: 'label', height: 40,
  paddingTop: 9, paddingBottom: 9, paddingLeft: 16, paddingRight: 16, radius: 8, borderWidth: 1, fontSize: 15, lineHeight: 20,
  color: 'rgb(255, 255, 255)', background: 'rgb(45, 91, 227)', fontFamily: 'sans-serif', ...overrides,
});

async function judge(options: { texts?: MeasuredText[]; buttons?: MeasuredButton[]; contract?: Contract; width?: number; expected?: ExpectedButtonValues }) {
  const context: RenderContext = {
    url: 'http://x/index.html',
    width: options.width ?? 1280,
    measurement: { found: true, texts: options.texts ?? [], buttons: options.buttons ?? [] },
    contract: options.contract ?? contractOf(),
    expectedValues: async () => options.expected ?? {},
  };
  return compareScreen(context);
}
const rulesOf = (findings: { rule: string }[]) => findings.map((finding) => finding.rule);

describe('비교기: 길이는 0.5px 안에서 같고 색은 정확히 같다(CHECK-06)', () => {
  test('0.4px 차이는 같고 0.6px 차이는 버튼 값 오류다', async () => {
    assert.deepEqual(await judge({ buttons: [button({ height: 40.4 })] }), []);
    const findings = await judge({ buttons: [button({ height: 40.6 })] });
    assert.deepEqual(rulesOf(findings), ['버튼 값']);
    assert.match(findings[0].message, /40\.6/);
    assert.match(findings[0].message, /40/);
  });

  test('색이 한 단계만 달라도 오류다', async () => {
    assert.deepEqual(rulesOf(await judge({ buttons: [button({ background: 'rgb(45, 91, 228)' })] })), ['버튼 값']);
  });
});

describe('비교기: 글꼴이 다르면 따로 잡는다(아키텍처 5.3)', () => {
  test('글꼴이 다르면 글꼴 오류가 먼저 나온다', async () => {
    const findings = await judge({ buttons: [button({ fontFamily: '"Times New Roman", serif', height: 44 })] });
    assert.deepEqual(rulesOf(findings), ['글꼴', '버튼 값']);
  });
});

describe('비교기: 역할과 표시(CHECK-01, CHECK-04, CHECK-05)', () => {
  test('역할 없는 글자는 역할 있음 오류다', async () => {
    assert.deepEqual(rulesOf(await judge({ texts: [text({ role: null })] })), ['역할 있음']);
  });

  test('역할 크기가 어긋나면 역할 크기 오류다', async () => {
    assert.deepEqual(rulesOf(await judge({ texts: [text({ fontSize: 17 })] })), ['역할 크기']);
    assert.deepEqual(rulesOf(await judge({ texts: [text({ lineHeight: 30 })] })), ['역할 크기']);
  });

  test('표시가 없는 버튼은 버튼 표시 오류다', async () => {
    assert.deepEqual(rulesOf(await judge({ buttons: [button({ part: null, size: null, variant: null })] })), ['버튼 표시']);
  });
});

describe('비교기: 이유의 관계는 볼 너비마다 판정한다(CHECK-01)', () => {
  const reason: Reason = { id: 'R-01', text: '제목은 본문보다 크다', origin: 'ai-guess', relation: { kind: 'order', greater: 'role:title.fontSize', lesser: 'role:label.fontSize' } };
  const contract = contractOf([reason]);
  const roles = (title: number) => [text({ fontSize: title }), text({ selector: 'p', role: 'label', fontSize: 15, lineHeight: 20 })];

  test('관계가 지켜지면 오류가 없고, 깨지면 그 너비에서 이유의 관계 오류다', async () => {
    assert.deepEqual(await judge({ contract, texts: roles(20), width: 1280 }), []);
    const findings = await judge({ contract, texts: roles(15), width: 375 });
    assert.ok(rulesOf(findings).includes('이유의 관계'));
    assert.equal(findings.find((finding) => finding.rule === '이유의 관계')?.location.width, 375);
  });

  test('화면에 없는 값을 쓰는 관계는 판정하지 않는다', async () => {
    assert.deepEqual(await judge({ contract, texts: [text({})] }), []);
  });
});

describe('비교기: 크기 사이 관계는 계약의 기대 값과 견준다(CHECK-02, REF-01)', () => {
  test('계약이 기대 값을 내면 어긋난 여백이 크기 사이 관계 오류다', async () => {
    const findings = await judge({ buttons: [button({ paddingTop: 12, paddingBottom: 12 })], expected: { paddingBlock: 9 } });
    assert.deepEqual(rulesOf(findings), ['버튼 값', '크기 사이 관계']);
  });

  test('계약에 없는 관계는 판정하지 않는다', async () => {
    assert.deepEqual(await judge({ buttons: [button({ height: 40 })], expected: {} }), []);
  });
});

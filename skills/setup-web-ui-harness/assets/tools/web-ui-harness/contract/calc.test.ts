import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';

import type { BrowserName } from '../browser/browser.types.ts';
import { isEgoAvailable, openBrowser } from '../browser/select.utils.ts';
import type { Baseline } from '../baseline/baseline.types.ts';
import { loadReferenceBundle } from '../reference/reference.utils.ts';
import { createBrowserCalc } from './calc.ts';
import { computeContract, expectButtonValues } from './contract.ts';
import { LINE_CAP_GAP_EXPRESSION } from './contract.constants.ts';
import type { CalcRequest } from './contract.types.ts';

const egoSkip = isEgoAvailable() ? false : 'ego lite(ego-browser)가 없어 ego 로 calc 계산 시험을 건너뜁니다';
if (egoSkip) process.stdout.write(`# ${egoSkip}\n`);

const font = { fontFamily: 'sans-serif', fontSize: 16, lineHeight: 24 };

async function evaluateWith(name: BrowserName, requests: CalcRequest[]): Promise<number[]> {
  const browser = await openBrowser(name);
  try {
    return await createBrowserCalc(browser)(requests);
  } finally {
    await browser.close();
  }
}

// The cap height depends on the installed font, so the tests check how the values relate, not a fixed number.
async function exercise(name: BrowserName) {
  const [lineHeight, cap, gap, scaled, empty] = await evaluateWith(name, [
    { ...font, expression: 'calc(1lh)' },
    { ...font, expression: 'calc(1cap)' },
    { ...font, expression: LINE_CAP_GAP_EXPRESSION },
    { ...font, expression: 'calc(10px + (1lh - 1cap) * 0.5)' },
    { ...font, fontSize: 20, lineHeight: 30, expression: 'calc(1lh)' },
  ]);
  assert.equal(lineHeight, 24);
  assert.ok(cap > 0 && cap < 24, `1cap = ${cap}`);
  assert.ok(Math.abs(gap - (lineHeight - cap)) < 0.01, `gap ${gap}, 1lh - 1cap ${lineHeight - cap}`);
  assert.ok(Math.abs(scaled - (10 + gap * 0.5)) < 0.01, `scaled ${scaled}`);
  assert.equal(empty, 30);
}

describe('브라우저 안 calc 계산(REF-01)', () => {
  test('Playwright 로 1lh 와 1cap 을 글꼴대로 계산한다', async () => {
    await exercise('playwright');
  });

  test('ego 로 같은 식을 계산한다', { skip: egoSkip, timeout: 120_000 }, async () => {
    await exercise('ego');
  });

  test('브라우저가 받아들이지 않는 식은 오류다', async () => {
    await assert.rejects(evaluateWith('playwright', [{ ...font, expression: 'calc(1lh +)' }]), /받아들이지 않았/);
  });

  test('요청이 없으면 브라우저를 열지 않고 빈 목록을 낸다', async () => {
    assert.deepEqual(await createBrowserCalc(undefined as never)([]), []);
  });
});

describe('계약 계산을 실제 브라우저의 글꼴 지표로(REF-01)', () => {
  test('브라우저가 잰 1lh - 1cap 으로 가로 여백 계수를 맞추고 다른 크기의 기대 값을 낸다', async () => {
    const reference = loadReferenceBundle(fileURLToPath(new URL('./testdata/bundle', import.meta.url)));
    const browser = await openBrowser('playwright');
    try {
      const evaluate = createBrowserCalc(browser);
      const sizes = [{ size: 'md', fontSize: 15, lineHeight: 20, paddingBlock: 10 }, { size: 'sm', fontSize: 13, lineHeight: 18, paddingBlock: 9 }];
      const gaps = await evaluate(sizes.map((entry) => ({ fontFamily: 'sans-serif', fontSize: entry.fontSize, lineHeight: entry.lineHeight, expression: LINE_CAP_GAP_EXPRESSION })));
      // The approved inline padding is what the relation gives for s = 0.5, so one s explains both sizes.
      const baseline: Baseline = {
        design: { url: 'http://localhost/design.html' },
        screen: { selector: '#screen', evidence: ['x'] },
        intent: { text: 'x', origin: 'ai-guess' },
        roles: sizes.map((entry) => ({ name: entry.size, fontSize: entry.fontSize, lineHeight: entry.lineHeight, evidence: ['x'] })),
        reasons: [],
        buttons: sizes.map((entry, index) => ({
          size: entry.size, variant: 'primary', role: entry.size, height: entry.lineHeight + 2 * entry.paddingBlock, paddingBlock: entry.paddingBlock,
          paddingInline: Math.round(entry.paddingBlock + gaps[index] * 0.5), radius: 8, borderWidth: 0, color: '#fff', background: '#000', fontFamily: 'sans-serif', evidence: ['x'],
        })),
        relations: ['padding-block', 'padding-inline', 'height'].map((id) => ({ ref: `button/${id}`, evidence: ['x'] })),
        exceptions: [],
      };
      const contract = await computeContract({ baseline, approvedReasons: [], reference, evaluate });
      assert.deepEqual(contract.conflicts, []);
      const large = await expectButtonValues(contract, { fontSize: 18, lineHeight: 26, borderWidth: 0, fontFamily: 'sans-serif' }, evaluate);
      const [largeGap] = await evaluate([{ fontFamily: 'sans-serif', fontSize: 18, lineHeight: 26, expression: LINE_CAP_GAP_EXPRESSION }]);
      assert.ok(Math.abs((large.paddingInline ?? NaN) - (large.paddingBlock! + largeGap * 0.5)) <= 1, JSON.stringify(large));
      assert.equal(large.height, 26 + 2 * large.paddingBlock!);
    } finally {
      await browser.close();
    }
  });
});

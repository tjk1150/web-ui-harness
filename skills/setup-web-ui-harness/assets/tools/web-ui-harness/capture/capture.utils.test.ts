import { describe, test } from 'node:test';
import assert from 'node:assert/strict';

import type { MeasuredElement, RegionCandidate, TokenRecord } from './capture.types.ts';
import { groupTextStyles, mixedRegionWarnings, scaledWarnings, tokenValueWarnings, withRolesFromUse } from './capture.utils.ts';

function element(selector: string, fields: Partial<MeasuredElement> = {}): MeasuredElement {
  return {
    selector, tag: 'span', classes: [], text: '', box: { width: 10, height: 10 }, style: {},
    tokenRefs: {}, tokenValues: {}, buttonSignals: [], ...fields,
  };
}

function textElement(selector: string, fontSize: string, lineHeight: string, fontWeight: string, tokenRefs: Record<string, string[]> = {}): MeasuredElement {
  return element(selector, { text: '글', style: { fontSize, lineHeight, fontWeight }, tokenRefs });
}

function token(name: string, resolved: string): TokenRecord {
  return { name, declared: resolved, resolved, selector: ':root', declarations: [{ selector: ':root', value: resolved }], chain: [name], roleCandidate: null };
}

describe('글자 조합 묶기(BASE-01)', () => {
  test('글이 있는 요소만 크기, 줄 높이, 굵기가 같은 것끼리 묶고 큰 글자부터 낸다', () => {
    const groups = groupTextStyles([
      textElement('#a', '15px', '20px', '400', { 'font-size': ['--text-label'] }),
      element('#box', { style: { fontSize: '15px', lineHeight: '20px', fontWeight: '400' } }),
      textElement('#title', '22px', '30px', '700'),
      textElement('#b', '15px', '20px', '400', { font: ['--text-body'] }),
      textElement('#bold', '15px', '20px', '600'),
    ]);
    assert.deepEqual(
      groups.map((group) => [group.fontSize, group.lineHeight, group.fontWeight, group.count, group.selectors, group.tokens]),
      [
        ['22px', '30px', '700', 1, ['#title'], []],
        ['15px', '20px', '400', 2, ['#a', '#b'], ['--text-label', '--text-body']],
        ['15px', '20px', '600', 1, ['#bold'], []],
      ],
    );
  });
});

describe('토큰 값 경고(BASE-01)', () => {
  test('요소가 쓰는 토큰 값이 기록 값과 다르면 토큰과 값마다 한 번 경고한다', () => {
    const warnings = tokenValueWarnings(
      [
        element('#light', { tokenValues: { '--bg': '#3366ff' } }),
        element('#dark-1', { tokenValues: { '--bg': '#102030' } }),
        element('#dark-2', { tokenValues: { '--bg': '#102030' } }),
      ],
      [token('--bg', '#3366ff')],
    );
    assert.equal(warnings.length, 1);
    assert.match(warnings[0], /--bg/);
    assert.match(warnings[0], /#102030/);
    assert.match(warnings[0], /2개/);
    assert.match(warnings[0], /#dark-1/);
  });

  test('값이 같으면 경고하지 않는다', () => {
    assert.deepEqual(tokenValueWarnings([element('#a', { tokenValues: { '--bg': '#3366ff' } })], [token('--bg', '#3366ff')]), []);
  });

  test('루트에 선언이 없는 토큰은 요소들이 한 값만 쓰면 경고하지 않는다', () => {
    const scoped = { ...token('--gap', ''), declared: '8px', selector: '.btn', declarations: [{ selector: '.btn', value: '8px' }] };
    const warnings = tokenValueWarnings(
      [element('#a', { tokenValues: { '--gap': '8px' } }), element('#b', { tokenValues: { '--gap': '8px' } })],
      [scoped],
    );
    assert.deepEqual(warnings, []);
  });

  test('루트에 선언이 없는 토큰을 요소들이 서로 다른 값으로 쓰면 값마다 경고한다', () => {
    const scoped = {
      ...token('--gap', ''),
      declared: '8px',
      selector: '.btn',
      declarations: [{ selector: '.btn', value: '8px' }, { selector: '.btn-lg', value: '12px' }],
    };
    const warnings = tokenValueWarnings(
      [element('#a', { tokenValues: { '--gap': '8px' } }), element('#b', { tokenValues: { '--gap': '12px' } })],
      [scoped],
    );
    assert.equal(warnings.length, 2, warnings.join('\n'));
    assert.ok(warnings.some((warning) => warning.includes('8px') && warning.includes('#a')));
    assert.ok(warnings.some((warning) => warning.includes('12px') && warning.includes('#b')));
  });
});

describe('배율 경고(BASE-01)', () => {
  test('그려진 크기가 다른 요소가 있으면 몇 개인지와 첫 요소를 한 줄로 알린다', () => {
    const warnings = scaledWarnings([
      element('#a', { rendered: { width: 5, height: 5 } }),
      element('#b'),
      element('#c', { rendered: { width: 5, height: 5 } }),
    ]);
    assert.equal(warnings.length, 1);
    assert.match(warnings[0], /2개/);
    assert.match(warnings[0], /#a/);
  });

  test('배율이 없으면 경고하지 않는다', () => {
    assert.deepEqual(scaledWarnings([element('#a')]), []);
  });
});

describe('섞인 영역 경고(BASE-01)', () => {
  const evidence = { proseChars: 0, imageArea: 0, tokenUses: 0, controls: 0, area: 1 };
  const region = (selector: string, inside?: string): RegionCandidate => ({ selector, chosen: 'doc', evidence, ...(inside ? { inside } : {}) });

  test('고른 화면 안에 안쪽 후보가 있으면 안쪽 후보를 알린다', () => {
    const regions = [region('#page'), region('#page > p:nth-of-type(1)', '#page'), region('#page > div:nth-of-type(1)', '#page')];
    const warnings = mixedRegionWarnings(regions, '#page');
    assert.equal(warnings.length, 1);
    assert.match(warnings[0], /#page > p:nth-of-type\(1\)/);
    assert.match(warnings[0], /#page > div:nth-of-type\(1\)/);
  });

  test('안쪽 후보를 고르면 경고하지 않는다', () => {
    const regions = [region('#page'), region('#page > div:nth-of-type(1)', '#page')];
    assert.deepEqual(mixedRegionWarnings(regions, '#page > div:nth-of-type(1)'), []);
  });
});

describe('쓰임에서 낸 역할 후보(BASE-01, D-037)', () => {
  test('font 선언이 읽어도 값이 길이로 풀리는 토큰만 후보가 된다', () => {
    const fontUser = element('#body', { tokenRefs: { font: ['--fs-body', '--font-family-base', '--weight-regular', '--lh-body'] } });
    const sizeUser = element('#hero', { tokenRefs: { 'font-size': ['--fs-hero'] } });
    const roles = withRolesFromUse(
      [token('--fs-body', '15px'), token('--font-family-base', 'sans-serif'), token('--weight-regular', '400'), token('--lh-body', '1.5'), token('--fs-hero', 'clamp(24px, 4vw, 40px)')],
      [fontUser, sizeUser],
    );
    assert.deepEqual(
      Object.fromEntries(roles.map((item) => [item.name, item.roleCandidate])),
      { '--fs-body': 'body', '--font-family-base': null, '--weight-regular': null, '--lh-body': null, '--fs-hero': 'hero' },
    );
  });

  test('루트 값이 없는 토큰은 요소에서의 값으로 길이인지 본다', () => {
    const user = element('#a', { tokenRefs: { 'font-size': ['--fs-card'] }, tokenValues: { '--fs-card': '13px' } });
    const [role] = withRolesFromUse([token('--fs-card', '')], [user]);
    assert.equal(role.roleCandidate, 'card');
  });
});

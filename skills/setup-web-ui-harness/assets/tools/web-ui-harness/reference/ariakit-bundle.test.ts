import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';

import { loadReferenceBundle } from './reference.utils.ts';
import { checkSourceAndLicense, licenseForPath } from './reference-item.utils.ts';
import type { ReferenceBundle, SourcedItem } from './reference.types.ts';

const bundleRoot = fileURLToPath(new URL('./ariakit', import.meta.url));
const pinnedCommit = '9942001';

// The check names the lint rules (architecture 6.1), render checks (6.2) and behavior tests (6.3) may be named by.
const lintRules = ['uih/no-raw-font-size', 'uih/no-size-override', 'uih/no-raw-button', 'uih/layer-imports', 'uih/layer-values'];
const renderChecks = ['역할 있음', '역할 크기', '버튼 표시', '버튼 값', '크기 사이 관계'];
const behaviorTests = ['B-01', 'B-02', 'B-03', 'B-04', 'B-05', 'B-06', 'B-07'];
const knownChecks = [...lintRules, ...renderChecks, ...behaviorTests];
const policyPattern = /^(CHECK|REF)-0[1-6]$/;

function loadButton() {
  const bundle: ReferenceBundle = loadReferenceBundle(bundleRoot);
  const button = bundle.components.find((entry) => entry.name === 'button');
  assert.ok(button, 'button 폴더가 있어야 한다');
  return { bundle, button };
}

function asList(value: unknown): string[] {
  assert.ok(Array.isArray(value), `배열이어야 한다: ${JSON.stringify(value)}`);
  return value as string[];
}

function allItems(): SourcedItem[] {
  const { bundle, button } = loadButton();
  return [...bundle.shared.relations, ...button.component.items, ...button.rules, ...button.relations];
}

function textOf(item: SourcedItem): string {
  return JSON.stringify(item, (key, value) => (key === 'source' || key === 'license' ? undefined : value));
}

describe('버튼 정답지는 기존 로더가 형식 검사를 통과시킨다(REF-01, REF-02)', () => {
  test('엔진을 고치지 않고 읽는다', () => {
    const { bundle, button } = loadButton();
    assert.deepEqual(bundle.components.map((entry) => entry.name), ['button']);
    assert.equal(bundle.sources.commit.startsWith(pinnedCommit), true);
    assert.ok(button.rules.length > 0);
    assert.ok(button.relations.length > 0);
    assert.ok(bundle.shared.relations.length > 0);
  });

  test('모든 항목에 출처(경로, 줄, 커밋 9942001)와 라이선스가 있다', () => {
    const items = allItems();
    assert.ok(items.length > 0);
    for (const item of items) {
      const refs = Array.isArray(item.source) ? item.source : [item.source];
      assert.ok(refs.length > 0, item.id);
      for (const ref of refs) {
        assert.equal(ref.commit, pinnedCommit, `${item.id}: 커밋`);
        assert.match(ref.line ?? '', /^\d+(-\d+)?$/, `${item.id}: 줄`);
        assert.ok(ref.path.length > 0, `${item.id}: 경로`);
      }
      assert.ok(['MIT', '독점', '없음'].includes(item.license), `${item.id}: 라이선스`);
    }
  });

  test('출처 경로의 라이선스가 sources.json 표와 같다', () => {
    const { bundle } = loadButton();
    for (const item of allItems()) {
      const refs = Array.isArray(item.source) ? item.source : [item.source];
      for (const ref of refs) {
        assert.equal(licenseForPath(bundle.sources, ref.path), item.license, `${item.id}: ${ref.path}`);
      }
    }
  });

  test('MIT 는 @ariakit/react 와 @ariakit/tailwind 계열 패키지와 문서 폴더뿐이다', () => {
    const { bundle } = loadButton();
    const mitPaths = bundle.sources.licenses.filter((row) => row.license === 'MIT').map((row) => row.path).sort();
    for (const path of mitPaths) {
      assert.ok(
        path.startsWith('packages/ariakit-react') || path === 'packages/ariakit-tailwind' || path === 'app/src/recipes' || path === 'app/src/docs/components',
        path,
      );
    }
    assert.equal(licenseForPath(bundle.sources, 'packages/ariakit-ui/src/styles/button.ts'), '없음');
    assert.equal(licenseForPath(bundle.sources, 'app/src/sandbox/ariakit-ui-button/index.react.tsx'), '독점');
  });

  test('항목 출처가 가진 라이선스 검사를 로더 밖에서 다시 돌려도 문제가 없다', () => {
    const { bundle } = loadButton();
    for (const item of allItems()) {
      const problems: Parameters<typeof checkSourceAndLicense>[3] = [];
      checkSourceAndLicense(item, bundle.sources, { file: item.id, field: '' }, problems);
      assert.deepEqual(problems, [], item.id);
    }
  });
});

describe('독점·없음 항목은 원문 없이 사실과 공식만 담는다(REF-02)', () => {
  test('영어 낱말이 다섯 개 넘게 이어진 문장이 없다', () => {
    const offenders = allItems()
      .filter((item) => item.license !== 'MIT')
      .filter((item) => /(?:[A-Za-z][A-Za-z'-]*\s+){5,}[A-Za-z]/.test(textOf(item)))
      .map((item) => item.id);
    assert.deepEqual(offenders, []);
  });

  test('독점·없음 항목이 하나 이상 있고 모두 출처 줄이 있다', () => {
    const restricted = allItems().filter((item) => item.license !== 'MIT');
    assert.ok(restricted.length >= 5);
  });
});

describe('관계식은 다섯 관계를 계수 없이 담는다(REF-01, CHECK-02)', () => {
  const required = ['padding-block', 'padding-inline', 'height', 'gap', 'radius'];

  test('세로 여백, 가로 여백, 높이, 간격, 반경이 있다', () => {
    const { bundle, button } = loadButton();
    const ids = [...bundle.shared.relations, ...button.relations].map((item) => item.id);
    for (const id of required) assert.ok(ids.includes(id), id);
  });

  test('계수는 비어 있어 엔진이 승인 값으로 맞춘다', () => {
    const { bundle, button } = loadButton();
    for (const item of [...bundle.shared.relations, ...button.relations]) {
      const coefficients = item.coefficients as Record<string, unknown> | undefined;
      assert.ok(coefficients && typeof coefficients === 'object', `${item.id}: coefficients`);
      for (const [name, value] of Object.entries(coefficients)) assert.equal(value, null, `${item.id}.${name}`);
      assert.match(String(item.formula), /\S/);
      assert.ok(asList(item.policy).every((policy) => policyPattern.test(policy)), item.id);
    }
  });

  test('높이 식은 유도한 식이라 승인 때 확인한다고 표시한다', () => {
    const { button } = loadButton();
    const height = button.relations.find((item) => item.id === 'height');
    assert.equal(height?.derived, true);
  });
});

describe('규칙마다 검사 규칙 번호와 정책 번호를 단다(CHECK-04, REF-03)', () => {
  test('검사 번호는 아키텍처 6절의 이름이고 정책 번호는 CHECK-01~06, REF-01~03 이다', () => {
    const { button } = loadButton();
    for (const rule of button.rules) {
      const checks = asList(rule.check);
      const policies = asList(rule.policy);
      assert.ok(checks.length > 0 && policies.length > 0, rule.id);
      for (const check of checks) assert.ok(knownChecks.includes(check), `${rule.id}: ${check}`);
      for (const policy of policies) assert.match(policy, policyPattern, rule.id);
    }
  });

  test('동작 시험 B-01~B-07 을 각각 어느 규칙이 맡는다', () => {
    const { button } = loadButton();
    const covered = new Set(button.rules.flatMap((rule) => asList(rule.check)));
    for (const id of behaviorTests) assert.ok(covered.has(id), id);
  });

  test('판정표의 린트 규칙과 렌더 검사를 모두 어느 규칙이 맡는다', () => {
    const { button } = loadButton();
    const covered = new Set(button.rules.flatMap((rule) => asList(rule.check)));
    for (const id of [...lintRules, ...renderChecks]) assert.ok(covered.has(id), id);
  });

  test('판정표 번호와 정책 번호가 짝이 맞는다', () => {
    const { button } = loadButton();
    const byCheck = (check: string) => button.rules.filter((rule) => asList(rule.check).includes(check));
    const policiesOf = (check: string) => new Set(byCheck(check).flatMap((rule) => asList(rule.policy)));
    assert.ok(policiesOf('uih/no-raw-font-size').has('CHECK-01'));
    assert.ok(policiesOf('uih/no-size-override').has('CHECK-02'));
    assert.ok(policiesOf('uih/no-raw-button').has('CHECK-04'));
    assert.ok(policiesOf('버튼 값').has('CHECK-02'));
    assert.ok(policiesOf('크기 사이 관계').has('REF-01'));
    for (const id of behaviorTests) assert.ok(policiesOf(id).has('REF-03'), id);
  });

  test('고르는 기준(selection)은 이유와 함께 있다', () => {
    const { button } = loadButton();
    const selections = button.rules.filter((rule) => rule.kind === 'selection');
    assert.ok(selections.length >= 3);
    for (const rule of selections) assert.match(String(rule.reason), /\S/, rule.id);
  });
});

describe('층 계약은 동작, 모양, 제품의 셋이다(CHECK-04)', () => {
  function layers() {
    const { button } = loadButton();
    return button.component.items.filter((item) => item.kind === 'layer');
  }

  test('층 셋이 있고 서로 가져오는 방향이 D-016 을 따른다', () => {
    const byId = Object.fromEntries(layers().map((item) => [item.id, item]));
    assert.deepEqual(Object.keys(byId).sort(), ['layer-appearance', 'layer-behavior', 'layer-product']);
    assert.deepEqual(byId['layer-behavior'].imports, []);
    assert.deepEqual(byId['layer-appearance'].imports, []);
    assert.deepEqual([...asList(byId['layer-product'].imports)].sort(), ['layer-appearance', 'layer-behavior']);
  });

  test('제품 층은 data-uih-part, data-uih-size, data-uih-variant 를 드러낸다(D-025)', () => {
    const product = layers().find((item) => item.id === 'layer-product');
    assert.deepEqual(product?.exposes, { 'data-uih-part': 'button', 'data-uih-size': '크기 변형 이름', 'data-uih-variant': '변형 이름' });
    assert.deepEqual(product?.appCodeMayImport, true);
  });

  test('동작 층은 B-01~B-07 을 통과해야 하고 모양 값을 갖지 않는다', () => {
    const behavior = layers().find((item) => item.id === 'layer-behavior');
    assert.deepEqual(asList(behavior?.mustPass), behaviorTests);
    assert.equal(behavior?.holdsValues, false);
  });

  test('층마다 린트 규칙 번호와 정책 번호가 있다', () => {
    for (const layer of layers()) {
      assert.ok(asList(layer.check).every((check) => knownChecks.includes(check)), layer.id);
      assert.ok(asList(layer.policy).includes('CHECK-04'), layer.id);
    }
  });

  test('component.json 에 부품, 상태, 크기, 변형 항목이 있다', () => {
    const { button } = loadButton();
    const kinds = new Set(button.component.items.map((item) => item.kind));
    for (const kind of ['part', 'state', 'size', 'variant', 'layer']) assert.ok(kinds.has(kind), kind);
  });

  test('견본 화면에 필요한 상태 넷이 표시되어 있다(6.3절)', () => {
    const { button } = loadButton();
    const sampleStates = button.component.items.filter((item) => item.kind === 'state' && item.sample === true).map((item) => item.id).sort();
    assert.deepEqual(sampleStates, ['state-enabled', 'state-focusable-disabled', 'state-native-disabled', 'state-non-native']);
  });
});

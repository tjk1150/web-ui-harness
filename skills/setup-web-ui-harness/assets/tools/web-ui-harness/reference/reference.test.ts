import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { FormatError } from '../core/format.utils.ts';
import { loadReferenceBundle } from './reference.utils.ts';

const fixtureBundle = fileURLToPath(new URL('./testdata/bundle', import.meta.url));

function copyBundle(): string {
  const root = join(mkdtempSync(join(tmpdir(), 'uih-reference-')), 'bundle');
  cpSync(fixtureBundle, root, { recursive: true });
  return root;
}

function editJson(path: string, edit: (value: any) => void): void {
  const value = JSON.parse(readFileSync(path, 'utf8'));
  edit(value);
  writeFileSync(path, JSON.stringify(value, null, 2));
}

function loadError(root: string): FormatError {
  try {
    loadReferenceBundle(root);
  } catch (error) {
    assert.ok(error instanceof FormatError, String(error));
    return error;
  }
  assert.fail('오류가 나야 한다');
}

const menuComponent = {
  component: 'menu',
  summary: '시험용 메뉴 정답지',
  source: { path: 'packages/ariakit-react-components/src/menu/menu.tsx', line: '1', commit: '9942001' },
  license: 'MIT',
  items: [
    {
      id: 'trigger',
      kind: 'part',
      summary: '메뉴를 여는 버튼',
      source: { path: 'packages/ariakit-react-components/src/menu/menu-button.tsx', line: '1', commit: '9942001' },
      license: 'MIT',
    },
  ],
};

describe('정답지 묶음은 컴포넌트를 폴더로 받는다(REF-01)', () => {
  test('버튼 묶음을 읽는다', () => {
    const bundle = loadReferenceBundle(fixtureBundle);
    assert.equal(bundle.sources.commit, '9942001fdb274983b064f96802a367516d26072c');
    assert.deepEqual(bundle.components.map((entry) => entry.name), ['button']);
    const button = bundle.components[0];
    assert.equal(button.rules[0].id, 'native-first');
    assert.equal(button.relations[0].id, 'padding-block');
    assert.deepEqual(button.behaviorFiles, ['button/behavior/activation.behavior.ts']);
    assert.equal(bundle.shared.relations[0].id, 'radius');
  });

  test('menu 폴더를 더하면 엔진을 고치지 않고 읽는다', () => {
    const root = copyBundle();
    mkdirSync(join(root, 'menu'));
    writeFileSync(join(root, 'menu/component.json'), JSON.stringify(menuComponent, null, 2));
    const bundle = loadReferenceBundle(root);
    assert.deepEqual(bundle.components.map((entry) => entry.name), ['button', 'menu']);
    const menu = bundle.components[1];
    assert.equal(menu.component.items[0].id, 'trigger');
    assert.deepEqual(menu.rules, []);
    assert.deepEqual(menu.relations, []);
  });

  test('component.json 이 없는 컴포넌트 폴더는 오류다', () => {
    const root = copyBundle();
    mkdirSync(join(root, 'menu'));
    const error = loadError(root);
    assert.match(error.message, /menu\/component\.json/);
  });

  test('폴더 이름과 component 칸이 다르면 오류다', () => {
    const root = copyBundle();
    editJson(join(root, 'button/component.json'), (value) => { value.component = 'buttons'; });
    const error = loadError(root);
    assert.ok(error.problems.some((problem) => problem.field === 'component'), error.message);
  });

  test('같은 파일 안에서 항목 id 가 겹치면 오류다', () => {
    const root = copyBundle();
    editJson(join(root, 'button/rules.json'), (value) => { value.items.push({ ...value.items[0] }); });
    const error = loadError(root);
    assert.match(error.message, /native-first/);
  });
});

describe('정답지 항목의 출처와 라이선스(REF-02)', () => {
  test('source 칸이 빠진 항목은 REF-02 오류다', () => {
    const root = copyBundle();
    editJson(join(root, 'button/rules.json'), (value) => { delete value.items[0].source; });
    const error = loadError(root);
    const problem = error.problems.find((item) => item.field === 'items[0].source');
    assert.ok(problem, error.message);
    assert.equal(problem.policy, 'REF-02');
    assert.equal(problem.file, 'button/rules.json');
  });

  test('license 칸이 빠진 항목은 REF-02 오류다', () => {
    const root = copyBundle();
    editJson(join(root, 'shared/relations.json'), (value) => { delete value.items[0].license; });
    const error = loadError(root);
    const problem = error.problems.find((item) => item.field === 'items[0].license');
    assert.ok(problem, error.message);
    assert.equal(problem.policy, 'REF-02');
  });

  test('component.json 자체의 source 가 빠져도 REF-02 오류다', () => {
    const root = copyBundle();
    editJson(join(root, 'button/component.json'), (value) => { delete value.source; });
    const error = loadError(root);
    assert.ok(error.problems.some((item) => item.field === 'source' && item.policy === 'REF-02'), error.message);
  });

  test('출처 경로나 커밋이 빠진 source 는 오류다', () => {
    const root = copyBundle();
    editJson(join(root, 'button/rules.json'), (value) => {
      delete value.items[0].source.path;
      delete value.items[0].source.commit;
    });
    const error = loadError(root);
    assert.ok(error.problems.some((item) => item.field === 'items[0].source.path'), error.message);
    assert.ok(error.problems.some((item) => item.field === 'items[0].source.commit'), error.message);
  });

  test('정한 세 값이 아닌 라이선스는 오류다', () => {
    const root = copyBundle();
    editJson(join(root, 'button/rules.json'), (value) => { value.items[0].license = 'Apache-2.0'; });
    const error = loadError(root);
    assert.ok(error.problems.some((item) => item.field === 'items[0].license'), error.message);
  });

  test('라이선스 표와 다른 라이선스를 적은 항목은 오류다', () => {
    const root = copyBundle();
    editJson(join(root, 'button/relations.json'), (value) => { value.items[0].license = 'MIT'; });
    const error = loadError(root);
    const problem = error.problems.find((item) => item.field === 'items[0].license');
    assert.ok(problem, error.message);
    assert.match(problem.message, /없음/);
  });

  test('라이선스 표에 없는 경로를 가리키는 항목은 오류다', () => {
    const root = copyBundle();
    editJson(join(root, 'button/rules.json'), (value) => { value.items[0].source.path = 'examples/button/style.css'; });
    const error = loadError(root);
    assert.ok(error.problems.some((item) => item.field === 'items[0].source.path'), error.message);
  });

  test('묶음의 커밋과 다른 커밋을 적은 출처는 오류다', () => {
    const root = copyBundle();
    editJson(join(root, 'button/rules.json'), (value) => { value.items[0].source.commit = 'abc1234'; });
    const error = loadError(root);
    assert.ok(error.problems.some((item) => item.field === 'items[0].source.commit'), error.message);
  });

  test('가장 구체적인 경로의 라이선스를 따른다', () => {
    const root = copyBundle();
    editJson(join(root, 'button/rules.json'), (value) => {
      value.items[0].source.path = 'app/src/recipes/copy-button/index.react.tsx';
      value.items[0].license = 'MIT';
    });
    assert.doesNotThrow(() => loadReferenceBundle(root));
  });
});

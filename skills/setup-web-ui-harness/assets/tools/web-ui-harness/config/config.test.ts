import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { FormatError } from '../core/format.utils.ts';
import { checkConfigShape, loadConfig } from './config.utils.ts';

const templatePath = fileURLToPath(new URL('../../../ui-harness/config.json', import.meta.url));

function validConfig() {
  return {
    design: { url: 'http://localhost:4173/design.html' },
    screens: [{ name: 'home', url: 'http://localhost:5173/', widths: [375, 1280] }],
    specimen: { url: 'http://localhost:5173/uih-specimen' },
    layers: {
      button: {
        behavior: ['src/ui/button/button-behavior.tsx'],
        appearance: ['src/ui/button/button-appearance.css'],
        product: ['src/ui/button/button.tsx'],
      },
    },
  };
}

function makeProject(config: unknown, files: string[]): string {
  const root = mkdtempSync(join(tmpdir(), 'uih-config-'));
  mkdirSync(join(root, 'ui-harness'));
  writeFileSync(join(root, 'ui-harness/config.json'), JSON.stringify(config, null, 2));
  for (const file of files) {
    mkdirSync(dirname(join(root, file)), { recursive: true });
    writeFileSync(join(root, file), '');
  }
  return root;
}

const allLayerFiles = ['src/ui/button/button-behavior.tsx', 'src/ui/button/button-appearance.css', 'src/ui/button/button.tsx'];

function loadError(root: string): FormatError {
  try {
    loadConfig(root);
  } catch (error) {
    assert.ok(error instanceof FormatError, String(error));
    return error;
  }
  assert.fail('오류가 나야 한다');
}

describe('설정 파일의 층 표(CHECK-04)', () => {
  test('칸이 모두 있고 층 파일이 있으면 읽는다', () => {
    const root = makeProject(validConfig(), allLayerFiles);
    const config = loadConfig(root);
    assert.equal(config.design.url, 'http://localhost:4173/design.html');
    assert.deepEqual(config.layers.button.product, ['src/ui/button/button.tsx']);
    assert.equal(config.screens[0].name, 'home');
    assert.deepEqual(config.screens[0].widths, [375, 1280]);
  });

  test('화면에 볼 너비가 없으면 그 칸 이름을 밝힌 오류다', () => {
    const config = validConfig();
    delete (config.screens[0] as Partial<(typeof config.screens)[0]>).widths;
    const error = loadError(makeProject(config, allLayerFiles));
    assert.ok(error.problems.some((problem) => problem.field === 'screens[0].widths'), error.message);
  });

  test('볼 너비는 양의 정수 px 다', () => {
    const config = validConfig();
    config.screens[0].widths = [375, 0];
    const error = loadError(makeProject(config, allLayerFiles));
    assert.ok(error.problems.some((problem) => problem.field === 'screens[0].widths[1]'), error.message);
  });

  for (const [field, remove] of [
    ['design.url', (config: ReturnType<typeof validConfig>) => { delete (config.design as Partial<typeof config.design>).url; }],
    ['screens', (config: ReturnType<typeof validConfig>) => { delete (config as Partial<typeof config>).screens; }],
    ['specimen', (config: ReturnType<typeof validConfig>) => { delete (config as Partial<typeof config>).specimen; }],
    ['layers.button.appearance', (config: ReturnType<typeof validConfig>) => {
      delete (config.layers.button as Partial<typeof config.layers.button>).appearance;
    }],
  ] as const) {
    test(`빠진 칸 ${field} 는 칸 이름을 밝힌 오류다`, () => {
      const config = validConfig();
      remove(config);
      const error = loadError(makeProject(config, allLayerFiles));
      assert.ok(error.problems.some((problem) => problem.field === field), error.message);
      assert.match(error.message, new RegExp(`"${field.replace('.', '\\.')}"`));
    });
  }

  test('없는 층 파일은 그 칸 이름과 경로를 밝힌 오류다', () => {
    const root = makeProject(validConfig(), allLayerFiles.slice(0, 2));
    const error = loadError(root);
    const problem = error.problems.find((item) => item.field === 'layers.button.product[0]');
    assert.ok(problem, error.message);
    assert.match(problem.message, /src\/ui\/button\/button\.tsx/);
  });

  test('프로젝트 밖을 가리키는 층 파일 경로는 오류다', () => {
    const config = validConfig();
    config.layers.button.behavior = ['../outside.tsx'];
    const error = loadError(makeProject(config, allLayerFiles));
    assert.ok(error.problems.some((problem) => problem.field === 'layers.button.behavior[0]'), error.message);
  });

  test('주소가 아닌 화면 주소는 오류다', () => {
    const config = validConfig();
    config.screens[0].url = 'not a url';
    const error = loadError(makeProject(config, allLayerFiles));
    assert.ok(error.problems.some((problem) => problem.field === 'screens[0].url'), error.message);
  });

  test('설정 파일이 없으면 파일 경로를 밝힌 오류다', () => {
    const root = mkdtempSync(join(tmpdir(), 'uih-config-'));
    const error = loadError(root);
    assert.match(error.message, /ui-harness\/config\.json/);
  });

  test('설치 스킬의 설정 틀은 형식을 지킨다', () => {
    const template = JSON.parse(readFileSync(templatePath, 'utf8'));
    assert.deepEqual(checkConfigShape(template, 'config.json'), []);
  });
});

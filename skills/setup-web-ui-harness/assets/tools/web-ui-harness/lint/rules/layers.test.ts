import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

import css from '@eslint/css';
import { ESLint, RuleTester } from 'eslint';

import type { LintSettings } from '../lint.types.ts';
import { rules } from './layers.ts';

RuleTester.describe = describe;
RuleTester.it = it;

const PROJECT_ROOT = '/project';
const LAYERS: LintSettings['layers'] = {
  button: {
    behavior: ['src/ui/button/button-behavior.tsx', 'src/ui/button/button-behavior.static.js'],
    appearance: ['src/ui/button/button-appearance.css'],
    product: ['src/ui/button/button.tsx', 'src/ui/button/button.css'],
  },
};
const SETTINGS = { uih: { projectRoot: PROJECT_ROOT, layers: LAYERS, baseline: undefined } satisfies LintSettings };

const BEHAVIOR_FILE = join(PROJECT_ROOT, 'src/ui/button/button-behavior.tsx');
const STATIC_FILE = join(PROJECT_ROOT, 'src/ui/button/button-behavior.static.js');
const APPEARANCE_FILE = join(PROJECT_ROOT, 'src/ui/button/button-appearance.css');
const PRODUCT_FILE = join(PROJECT_ROOT, 'src/ui/button/button.tsx');
const PRODUCT_CSS_FILE = join(PROJECT_ROOT, 'src/ui/button/button.css');
const SCREEN_FILE = join(PROJECT_ROOT, 'src/app/home-screen.tsx');

const babelParser = await import('@babel/eslint-parser');
const BABEL_OPTIONS = {
  requireConfigFile: false,
  babelOptions: { babelrc: false, configFile: false, parserOpts: { plugins: ['jsx', 'typescript'] } },
};

const scriptTester = new RuleTester({
  settings: SETTINGS,
  languageOptions: {
    parser: babelParser,
    parserOptions: BABEL_OPTIONS,
  },
});

const cssTester = new RuleTester({
  settings: SETTINGS,
  plugins: { css },
  language: 'css/css',
});

describe('no-raw-button(CHECK-04)', () => {
  scriptTester.run('no-raw-button', rules['no-raw-button'], {
    valid: [
      { filename: SCREEN_FILE, code: 'const view = <Button size="md" variant="primary">저장</Button>;' },
      { filename: BEHAVIOR_FILE, code: 'const view = <button type="button" />;' },
      { filename: STATIC_FILE, code: "const made = document.createElement('button');" },
      { filename: BEHAVIOR_FILE, code: 'const view = <div role="button" tabIndex={0} />;' },
      { filename: SCREEN_FILE, code: 'const view = <div role="presentation" />;' },
      { filename: SCREEN_FILE, code: "const made = document.createElement('div');" },
    ],
    invalid: [
      {
        filename: SCREEN_FILE,
        code: 'const view = <button type="button">취소</button>;',
        errors: [{ messageId: 'rawButton' }],
      },
      { filename: SCREEN_FILE, code: 'const view = <div role="button">취소</div>;', errors: [{ messageId: 'rawRole' }] },
      { filename: SCREEN_FILE, code: "const view = <span role={'button'} />;", errors: [{ messageId: 'rawRole' }] },
      { filename: SCREEN_FILE, code: "const made = document.createElement('button');", errors: [{ messageId: 'rawButton' }] },
      { filename: PRODUCT_FILE, code: 'const view = <button type="button" />;', errors: [{ messageId: 'rawButton' }] },
      { filename: APPEARANCE_FILE.replace('.css', '.js'), code: 'const view = <button />;', errors: [{ messageId: 'rawButton' }] },
    ],
  });
});

describe('layer-imports(CHECK-04)', () => {
  scriptTester.run('layer-imports', rules['layer-imports'], {
    valid: [
      { filename: SCREEN_FILE, code: "import { Button } from '../ui/button/button.tsx';" },
      { filename: SCREEN_FILE, code: "import { Button } from '../ui/button/button';" },
      { filename: SCREEN_FILE, code: "import './app.css'; import { Text } from '../ui/text/text.tsx';" },
      { filename: SCREEN_FILE, code: "import { useState } from 'react';" },
      { filename: PRODUCT_FILE, code: "import './button-appearance.css'; import { BehaviorButton } from './button-behavior.tsx';" },
      { filename: PRODUCT_FILE, code: "import type { ButtonProps } from './button.types.ts';" },
      { filename: BEHAVIOR_FILE, code: "import type { BehaviorButtonProps } from './button.types.ts'; import { Button } from '@ariakit/react';" },
    ],
    invalid: [
      {
        filename: SCREEN_FILE,
        code: "import '../ui/button/button-appearance.css';",
        errors: [{ messageId: 'appImportsLayer' }],
      },
      {
        filename: SCREEN_FILE,
        code: "import { BehaviorButton } from '../ui/button/button-behavior.tsx';",
        errors: [{ messageId: 'appImportsLayer' }],
      },
      { filename: SCREEN_FILE, code: "import '../ui/button/button-behavior.static.js';", errors: [{ messageId: 'appImportsLayer' }] },
      { filename: SCREEN_FILE, code: "export { Button } from '../ui/button/button-behavior';", errors: [{ messageId: 'appImportsLayer' }] },
      { filename: SCREEN_FILE, code: "const lazy = import('../ui/button/button-appearance.css');", errors: [{ messageId: 'appImportsLayer' }] },
      {
        filename: BEHAVIOR_FILE,
        code: "import './button-appearance.css';",
        errors: [{ messageId: 'wrongDirection' }],
      },
      { filename: BEHAVIOR_FILE, code: "import { Button } from './button.tsx';", errors: [{ messageId: 'wrongDirection' }] },
      { filename: STATIC_FILE, code: "import './button-appearance.css';", errors: [{ messageId: 'wrongDirection' }] },
      { filename: PRODUCT_FILE, code: "import { Button } from './button.tsx';", errors: [{ messageId: 'wrongDirection' }] },
    ],
  });
});

describe('layer-values(CHECK-04)', () => {
  scriptTester.run('layer-values', rules['layer-values'], {
    valid: [
      { filename: BEHAVIOR_FILE, code: "const key = event.key === 'Enter'; const part = '[data-uih-part=\"button\"]';" },
      { filename: BEHAVIOR_FILE, code: 'const view = <div tabIndex={0} style={{ opacity: 0 }} />;' },
      { filename: PRODUCT_FILE, code: 'const view = <Base data-uih-size={size} className="uih-button" />;' },
      { filename: SCREEN_FILE, code: "const height = '40px'; const view = <main style={{ height: 40 }} />;" },
      { filename: BEHAVIOR_FILE, code: "import './tokens.css'; const issue = 'item #12';" },
    ],
    invalid: [
      { filename: BEHAVIOR_FILE, code: "const height = '40px';", errors: [{ messageId: 'behaviorValue' }] },
      { filename: BEHAVIOR_FILE, code: 'const view = <div style={{ height: 44 }} />;', errors: [{ messageId: 'behaviorValue' }] },
      { filename: BEHAVIOR_FILE, code: "const color = '#1a73e8';", errors: [{ messageId: 'behaviorValue' }] },
      { filename: BEHAVIOR_FILE, code: 'const color = `rgb(0 0 0)`;', errors: [{ messageId: 'behaviorValue' }] },
      { filename: BEHAVIOR_FILE, code: 'const view = <div width="2.5rem" />;', errors: [{ messageId: 'behaviorValue' }] },
      { filename: STATIC_FILE, code: "element.style.height = '40px'; element.style.padding = 8;", errors: [{ messageId: 'behaviorValue' }, { messageId: 'behaviorValue' }] },
      { filename: PRODUCT_FILE, code: "const view = <Base style={{ color: 'rgb(0, 0, 0)' }} />;", errors: [{ messageId: 'productValue' }] },
      { filename: PRODUCT_FILE, code: 'const view = <Base style={{ height: 44 }} />;', errors: [{ messageId: 'productValue' }] },
      { filename: PRODUCT_FILE, code: "const gap = '12px';", errors: [{ messageId: 'productValue' }] },
    ],
  });

  cssTester.run('layer-values', rules['layer-values'], {
    valid: [
      { filename: APPEARANCE_FILE, code: '.uih-button { height: 40px; color: #fff; }' },
      { filename: PRODUCT_CSS_FILE, code: '.uih-button { transition: opacity 200ms; }' },
      { filename: PRODUCT_CSS_FILE, code: '.uih-button { height: var(--button-height-md); margin: 0px; }' },
    ],
    invalid: [
      { filename: PRODUCT_CSS_FILE, code: '.uih-button { height: 40px; }', errors: [{ messageId: 'productValue' }] },
      { filename: PRODUCT_CSS_FILE, code: '.uih-button { color: #1a73e8; }', errors: [{ messageId: 'productValue' }] },
      { filename: PRODUCT_CSS_FILE, code: '.uih-button { color: rgb(0 0 0); }', errors: [{ messageId: 'productValue' }] },
    ],
  });
});

describe('견본 앱 검사(CHECK-04, ESLint 직접 실행)', () => {
  const buttonAppRoot = resolve(import.meta.dirname, '../../../../../../../fixtures/button-app');
  const layers = JSON.parse(readFileSync(join(buttonAppRoot, 'config.json'), 'utf8')).layers;

  async function lintSpecimen(specimenId: string): Promise<string[]> {
    const projectRoot = join(buttonAppRoot, 'specimens', specimenId);
    const settings = { uih: { projectRoot, layers, baseline: undefined } satisfies LintSettings };
    const uihRules = { 'uih/no-raw-button': 'error', 'uih/layer-imports': 'error', 'uih/layer-values': 'error' } as const;
    const eslint = new ESLint({
      cwd: projectRoot,
      overrideConfigFile: true,
      overrideConfig: [
        {
          files: ['**/*.{ts,tsx,js}'],
          plugins: { uih: { rules } },
          settings,
          languageOptions: {
            parser: babelParser,
            parserOptions: BABEL_OPTIONS,
          },
          rules: uihRules,
        },
        { files: ['**/*.css'], plugins: { css, uih: { rules } }, language: 'css/css', settings, rules: uihRules },
      ],
    });
    const results = await eslint.lintFiles(['src']);
    return results.flatMap((result) => result.messages.map((message) => message.ruleId ?? `parse:${message.message}`));
  }

  it('raw-button 견본에서 uih/no-raw-button 이 나온다', async () => {
    const ruleIds = await lintSpecimen('raw-button');
    assert.ok(ruleIds.includes('uih/no-raw-button'), ruleIds.join(','));
  });

  it('layer-import 견본에서 uih/layer-imports 가 나온다', async () => {
    const ruleIds = await lintSpecimen('layer-import');
    assert.ok(ruleIds.includes('uih/layer-imports'), ruleIds.join(','));
  });

  it('good 견본에서는 세 규칙이 하나도 나오지 않는다', async () => {
    assert.deepEqual(await lintSpecimen('good'), []);
  });

  it('다른 나쁜 견본에서는 층 규칙이 나오지 않는다(raw-button 은 no-raw-button 만, layer-import 은 layer-imports 만)', async () => {
    assert.deepEqual([...new Set(await lintSpecimen('raw-button'))], ['uih/no-raw-button']);
    assert.deepEqual([...new Set(await lintSpecimen('layer-import'))], ['uih/layer-imports']);
  });
});

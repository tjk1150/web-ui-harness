import { describe, it } from 'node:test';

import css from '@eslint/css';
import babelParser from '@babel/eslint-parser';
import { RuleTester } from 'eslint';

import type { Baseline } from '../../baseline/baseline.types.ts';
import type { LintSettings } from '../lint.types.ts';

RuleTester.describe = describe;
RuleTester.it = it;

export const TEST_PROJECT_ROOT = '/virtual/project';

export const TEST_BASELINE = {
  roles: [
    { name: 'title', fontSize: 20, lineHeight: 28, token: '--text-title', evidence: [] },
    { name: 'label', fontSize: 15, lineHeight: 20, token: '--text-label', evidence: [] },
  ],
} as unknown as Baseline;

export function createTestSettings(overrides: Partial<LintSettings> = {}): { uih: LintSettings } {
  return {
    uih: {
      projectRoot: TEST_PROJECT_ROOT,
      layers: {
        button: {
          behavior: ['src/ui/button/button-behavior.tsx'],
          appearance: ['src/ui/button/button-appearance.css'],
          product: ['src/ui/button/button.tsx'],
        },
      },
      baseline: TEST_BASELINE,
      ...overrides,
    },
  };
}

export function testFile(relativePath: string): string {
  return `${TEST_PROJECT_ROOT}/${relativePath}`;
}

export function createCodeTester(): RuleTester {
  return new RuleTester({
    languageOptions: {
      parser: babelParser,
      parserOptions: {
        requireConfigFile: false,
        babelOptions: { babelrc: false, configFile: false, parserOpts: { plugins: ['jsx', 'typescript'] } },
      },
    },
  });
}

export function createCssTester(): RuleTester {
  return new RuleTester({ plugins: { css }, language: 'css/css' });
}

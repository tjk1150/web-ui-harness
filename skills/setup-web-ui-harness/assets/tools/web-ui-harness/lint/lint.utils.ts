import { ESLint } from 'eslint';
import type { Linter } from 'eslint';
import babelParser from '@babel/eslint-parser';
import css from '@eslint/css';

import plugin from './index.ts';
import {
  BABEL_PARSER_OPTIONS,
  CODE_FILE_EXTENSIONS,
  CSS_FILE_EXTENSIONS,
  CSS_LANGUAGE,
  LINT_FILE_PATTERNS,
  RULE_NAMESPACE,
  RULE_SEVERITY,
} from './lint.constants.ts';
import type { HarnessLintInput, HarnessLintResult } from './lint-run.types.ts';
import type { LintSettings } from './lint.types.ts';

export function buildLintSettings(input: HarnessLintInput): LintSettings {
  return { projectRoot: input.projectRoot, layers: input.config.layers, baseline: input.baseline };
}

function allHarnessRules(): Linter.RulesRecord {
  const entries = Object.keys(plugin.rules ?? {}).map((name) => [`${RULE_NAMESPACE}/${name}`, RULE_SEVERITY] as const);
  return Object.fromEntries(entries);
}

// One extension has no braces: a one-item brace group does not expand.
function filesOf(extensions: string[]): string[] {
  return [extensions.length === 1 ? `**/*.${extensions[0]}` : `**/*.{${extensions.join(',')}}`];
}

// The harness's own ESLint configuration: every harness rule on, for code and for CSS. It never reads the project's
// ESLint configuration, so the project cannot weaken it (CHECK-03).
export function buildHarnessConfig(input: HarnessLintInput): Linter.Config[] {
  const settings = { [RULE_NAMESPACE]: buildLintSettings(input) };
  const rules = allHarnessRules();
  return [
    {
      files: filesOf(CODE_FILE_EXTENSIONS),
      plugins: { [RULE_NAMESPACE]: plugin },
      languageOptions: { parser: babelParser, parserOptions: BABEL_PARSER_OPTIONS },
      settings,
      rules,
    },
    {
      files: filesOf(CSS_FILE_EXTENSIONS),
      plugins: { css, [RULE_NAMESPACE]: plugin },
      language: CSS_LANGUAGE,
      settings,
      rules,
    },
  ];
}

// Lints the project's src with the harness rules (architecture 5.5, step 3). `eslint-disable` comments are not
// applied, so a comment cannot hide a harness rule (CHECK-03). Parse errors come back as messages without a ruleId.
export async function runHarnessLint(input: HarnessLintInput): Promise<HarnessLintResult[]> {
  const eslint = new ESLint({
    cwd: input.projectRoot,
    overrideConfigFile: true,
    allowInlineConfig: false,
    overrideConfig: buildHarnessConfig(input),
  });
  return eslint.lintFiles(LINT_FILE_PATTERNS);
}

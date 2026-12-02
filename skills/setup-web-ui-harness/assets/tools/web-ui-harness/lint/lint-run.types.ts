import type { ESLint, Linter } from 'eslint';

import type { Baseline } from '../baseline/baseline.types.ts';
import type { HarnessConfig } from '../config/config.types.ts';

// What the runner needs: the project to lint, its settings, and the approved baseline (undefined before approval).
export interface HarnessLintInput {
  projectRoot: string;
  config: Pick<HarnessConfig, 'layers'>;
  baseline: Baseline | undefined;
}

export type HarnessLintResult = ESLint.LintResult;
export type HarnessLintMessage = Linter.LintMessage;

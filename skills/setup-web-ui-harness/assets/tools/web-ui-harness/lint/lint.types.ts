import type { Rule } from 'eslint';

import type { Baseline } from '../baseline/baseline.types.ts';
import type { ComponentLayers } from '../config/config.types.ts';

// What the harness hands every rule through ESLint `settings.uih` (architecture 6.1). The harness builds this from
// ui-harness/config.json and the approved baseline, so rules never read files themselves.
export interface LintSettings {
  // Absolute project root. Layer file paths in `layers` are relative to it.
  projectRoot: string;
  // For each component, the files of each layer (CHECK-04).
  layers: Record<string, ComponentLayers>;
  // The approved baseline, or undefined before anything is approved.
  baseline: Baseline | undefined;
}

// Every rule file in lint/rules/ exports its rules under this name. The plugin entry registers each file's rules
// without knowing the file, so a new rule is a new file (architecture 4, `lint/`).
export type RuleTable = Record<string, Rule.RuleModule>;

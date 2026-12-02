import type { BrowserName } from '../../skills/setup-web-ui-harness/assets/tools/web-ui-harness/browser/browser.types.ts';

export type { BrowserName };

// One finding printed by the installed check command, read back from its lint-like output.
export interface ReportedFinding {
  rule: string;
  policies: string[];
}

export interface CheckRun {
  status: number | null;
  stdout: string;
  stderr: string;
  findings: ReportedFinding[];
  stages: string[];
}

// One row of the T-15 table (docs/plan/first-release.md), tied to the specimen that stands for it.
export interface VerdictRow {
  // The row number in the table, 1 to 13.
  row: number;
  summary: string;
  // The specimen folder in fixtures/button-app/specimens. Rows 12 and 13 reuse one and edit the installed project.
  specimenId: string;
  kind: 'specimen' | 'tamper-baseline' | 'eslint-disable';
}

export interface ProjectOptions {
  // Edits the installed project after the approval is written (for example to tamper with the approved baseline).
  afterApproval?: (projectRoot: string) => void;
  // Edits the specimen files before the install.
  beforeInstall?: (projectRoot: string) => void;
}

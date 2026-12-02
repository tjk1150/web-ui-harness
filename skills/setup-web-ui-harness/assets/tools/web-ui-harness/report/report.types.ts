// One problem the harness found, in the lint-like shape the check command prints (architecture 5.5 step 6).
// Every stage (hash, contract, lint, render, behavior) reports in this shape so the report needs no per-stage code.
export type CheckStage = 'hash' | 'contract' | 'lint' | 'render' | 'behavior';

export interface FindingLocation {
  // Source file and position, for static findings.
  file?: string;
  line?: number;
  column?: number;
  // Screen address, viewport width and element, for render and behavior findings.
  url?: string;
  width?: number;
  selector?: string;
}

export interface HarnessFinding {
  stage: CheckStage;
  // The check that failed: a lint rule id (`uih/no-raw-button`), a render check name (`버튼 값`) or a behavior test (`B-01`).
  rule: string;
  // Policy numbers this check enforces, such as CHECK-02.
  policies: string[];
  // What is wrong, with the measured and expected values when there are any.
  message: string;
  // How to fix it, in one sentence.
  fix: string;
  location: FindingLocation;
}

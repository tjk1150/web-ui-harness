import type { Baseline } from '../baseline/baseline.types.ts';
import type { BrowserName, BrowserPort } from '../browser/browser.types.ts';
import type { HarnessConfig } from '../config/config.types.ts';
import type { Contract } from '../contract/contract.types.ts';
import type { CheckStage, HarnessFinding } from '../report/report.types.ts';

// What the contract stage gives back: the contract when it has no conflict, otherwise the conflicts as findings.
export interface ContractOutcome {
  contract?: Contract;
  findings: HarnessFinding[];
}

export interface CheckResult {
  findings: HarnessFinding[];
  // The stages that ran, in order. A stage that did not run is absent (CHECK-03).
  stages: CheckStage[];
  exitCode: number;
}

export interface CheckOptions {
  projectRoot: string;
  // The browser adapter; when absent the default rule of openBrowser applies (D-026).
  browser?: BrowserName;
  // Replaces the browser opener, for tests that count or fake the opening.
  openBrowser?: (name: BrowserName) => Promise<BrowserPort>;
}

export interface LoadedProject {
  config: HarnessConfig;
  baseline: Baseline;
}

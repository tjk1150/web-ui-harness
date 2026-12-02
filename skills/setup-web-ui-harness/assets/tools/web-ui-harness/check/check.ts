import type { CheckStage, HarnessFinding } from '../report/report.types.ts';
import { exitCodeFor } from '../report/report.utils.ts';
import type { CheckResult, ContractOutcome } from './check.types.ts';

// The fixed order of the check command (architecture 5.5, template method). `run` is the skeleton and subclasses
// fill in the stages; none of them can change the order.
//
// A hash mismatch or a contract conflict stops the run: every later stage judges against the baseline, and a baseline
// that is not the approved one (or is inconsistent) makes those judgements meaningless (CHECK-03). Static, render and
// behavior findings are all collected, so one run names every problem (architecture 5.5, step 6).
export abstract class CheckFlow {
  async run(): Promise<CheckResult> {
    const stages: CheckStage[] = [];
    try {
      stages.push('hash');
      const hash = await this.verifyHash();
      if (hash.length > 0) return this.report(hash, stages);

      stages.push('contract');
      const outcome = await this.computeContract();
      if (outcome.findings.length > 0 || outcome.contract === undefined) return this.report(outcome.findings, stages);

      stages.push('lint');
      const staticFindings = await this.lint();
      stages.push('render');
      const renderFindings = await this.render(outcome.contract);
      stages.push('behavior');
      const behaviorFindings = await this.behavior();
      return this.report([...staticFindings, ...renderFindings, ...behaviorFindings], stages);
    } finally {
      await this.release();
    }
  }

  protected report(findings: readonly HarnessFinding[], stages: readonly CheckStage[]): CheckResult {
    return { findings: [...findings], stages: [...stages], exitCode: exitCodeFor(findings) };
  }

  protected abstract verifyHash(): Promise<HarnessFinding[]>;
  protected abstract computeContract(): Promise<ContractOutcome>;
  protected abstract lint(): Promise<HarnessFinding[]>;
  protected abstract render(contract: NonNullable<ContractOutcome['contract']>): Promise<HarnessFinding[]>;
  protected abstract behavior(): Promise<HarnessFinding[]>;
  // Runs once at the end, whatever happened: closes the browser.
  protected abstract release(): Promise<void>;
}

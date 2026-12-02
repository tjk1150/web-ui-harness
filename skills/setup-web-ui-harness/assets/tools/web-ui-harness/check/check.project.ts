import { verifyApproval } from '../baseline/approval.utils.ts';
import { runBehaviorTests } from '../behavior/behavior.ts';
import type { BrowserName, BrowserPort } from '../browser/browser.types.ts';
import { chooseBrowser, isEgoAvailable, openBrowser } from '../browser/select.utils.ts';
import { loadConfig } from '../config/config.utils.ts';
import { createBrowserCalc } from '../contract/calc.ts';
import { computeContract } from '../contract/contract.ts';
import type { Contract } from '../contract/contract.types.ts';
import { runHarnessLint } from '../lint/lint.utils.ts';
import { loadReferenceBundle } from '../reference/reference.utils.ts';
import type { ReferenceBundle } from '../reference/reference.types.ts';
import { checkRender } from '../render/render.ts';
import type { HarnessFinding } from '../report/report.types.ts';
import { lintResultsToFindings } from '../report/report.utils.ts';
import { REFERENCE_DIR } from './check.constants.ts';
import { CheckFlow } from './check.ts';
import type { CheckOptions, CheckResult, ContractOutcome, LoadedProject } from './check.types.ts';
import { conflictFindings, hashFindings, loadApprovedBaseline } from './check.utils.ts';

// The check of a real project folder. The browser opens once, on first use, and render, behavior and the contract
// calculation share it.
class ProjectCheckFlow extends CheckFlow {
  private loaded: LoadedProject | undefined;
  private browserPromise: Promise<BrowserPort> | undefined;
  private readonly reference: ReferenceBundle = loadReferenceBundle(REFERENCE_DIR);

  private readonly options: CheckOptions;

  constructor(options: CheckOptions) {
    super();
    this.options = options;
  }

  private browser(): Promise<BrowserPort> {
    this.browserPromise ??= (() => {
      const name = this.options.browser ?? chooseBrowser(undefined, process.env, isEgoAvailable).name;
      return (this.options.openBrowser ?? openBrowser)(name);
    })();
    return this.browserPromise;
  }

  private load(): LoadedProject {
    this.loaded ??= { config: loadConfig(this.options.projectRoot), baseline: loadApprovedBaseline(this.options.projectRoot) };
    return this.loaded;
  }

  protected async verifyHash(): Promise<HarnessFinding[]> {
    return hashFindings(verifyApproval(this.options.projectRoot));
  }

  protected async computeContract(): Promise<ContractOutcome> {
    const { baseline } = this.load();
    const contract: Contract = await computeContract({
      baseline,
      approvedReasons: baseline.reasons,
      reference: this.reference,
      evaluate: createBrowserCalc(await this.browser()),
    });
    // The person settled every conflict when approving. A conflict now means the engine or the baseline changed.
    return { contract, findings: conflictFindings(contract.conflicts) };
  }

  protected async lint(): Promise<HarnessFinding[]> {
    const { config, baseline } = this.load();
    const results = await runHarnessLint({ projectRoot: this.options.projectRoot, config, baseline });
    return lintResultsToFindings(results, this.options.projectRoot);
  }

  protected async render(contract: Contract): Promise<HarnessFinding[]> {
    const { config, baseline } = this.load();
    return checkRender({ config, baseline, contract, browser: await this.browser() });
  }

  protected async behavior(): Promise<HarnessFinding[]> {
    const { config } = this.load();
    return runBehaviorTests({ specimenUrl: config.specimen.url, browser: await this.browser() });
  }

  protected async release(): Promise<void> {
    if (this.browserPromise) await (await this.browserPromise).close();
  }
}

// Runs the whole check on a project folder (architecture 5.5).
export function runCheck(options: CheckOptions): Promise<CheckResult> {
  return new ProjectCheckFlow(options).run();
}

import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

import type { HarnessFinding } from '../report/report.types.ts';
import { loadReferenceBundle } from '../reference/reference.utils.ts';
import { BEHAVIOR_POLICY, BUTTON_COMPONENT, DEFAULT_BUNDLE_ROOT, MISSING_SAMPLE_RULE, STATE_LABELS } from './behavior.constants.ts';
import type { BehaviorFailure, BehaviorOptions, BehaviorTest, SampleStateId } from './behavior.types.ts';
import { createContext } from './behavior.utils.ts';

// Each file in the component's behavior folder exports `tests`. Together they are the component's behavior tests.
async function loadTests(root: string, files: readonly string[]): Promise<BehaviorTest[]> {
  const loaded: BehaviorTest[] = [];
  for (const file of files) {
    const module = (await import(pathToFileURL(join(root, file)).href)) as { tests?: BehaviorTest[] };
    if (!Array.isArray(module.tests)) throw new Error(`동작 시험 파일이 tests 배열을 내보내지 않습니다: ${file}`);
    loaded.push(...module.tests);
  }
  return loaded.sort((first, second) => first.id.localeCompare(second.id));
}

function toFinding(rule: string, failure: BehaviorFailure, specimenUrl: string): HarnessFinding {
  return {
    stage: 'behavior',
    rule,
    policies: [BEHAVIOR_POLICY],
    message: failure.message,
    fix: failure.fix,
    location: { url: specimenUrl, ...(failure.selector === undefined ? {} : { selector: failure.selector }) },
  };
}

// Runs the component's behavior tests on the specimen screen (architecture 6.3). A sample state the screen lacks is
// reported once as "견본 부족", and the tests that need it do not run.
export async function runBehaviorTests(options: BehaviorOptions): Promise<HarnessFinding[]> {
  const root = options.bundleRoot ?? DEFAULT_BUNDLE_ROOT;
  const name = options.component ?? BUTTON_COMPONENT;
  const entry = loadReferenceBundle(root).components.find((component) => component.name === name);
  if (!entry) throw new Error(`정답지 묶음에 ${name} 컴포넌트가 없습니다: ${root}`);
  const tests = await loadTests(root, entry.behaviorFiles);
  const required = entry.component.items.filter((item) => item.kind === 'state' && item.sample === true).map((item) => item.id as SampleStateId);

  await options.browser.goto(options.specimenUrl);
  const context = await createContext(options.browser, options.specimenUrl);

  const findings: HarnessFinding[] = required
    .filter((state) => context.selectors[state] === undefined)
    .map((state) =>
      toFinding(
        MISSING_SAMPLE_RULE,
        {
          message: `견본 화면에 "${STATE_LABELS[state] ?? state}" 상태의 버튼이 없어 이 상태의 동작을 시험할 수 없습니다`,
          fix: `견본 화면에 "${STATE_LABELS[state] ?? state}" 버튼을 하나 더하세요`,
        },
        options.specimenUrl
      )
    );

  for (const test of tests) {
    if (test.needs.some((state) => context.selectors[state] === undefined)) continue;
    try {
      const failures = await test.run(context);
      findings.push(...failures.map((failure) => toFinding(test.id, failure, options.specimenUrl)));
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      findings.push(
        toFinding(test.id, { message: `${test.title} 시험을 끝내지 못했습니다: ${reason}`, fix: '견본 화면이 열리고 버튼이 보이는지 확인한 뒤 다시 돌리세요' }, options.specimenUrl)
      );
    }
  }
  return findings;
}

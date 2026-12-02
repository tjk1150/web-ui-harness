import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import type { Baseline } from '../../skills/setup-web-ui-harness/assets/tools/web-ui-harness/baseline/baseline.types.ts';
import { validateBaseline } from '../../skills/setup-web-ui-harness/assets/tools/web-ui-harness/baseline/baseline.utils.ts';
import { openBrowser } from '../../skills/setup-web-ui-harness/assets/tools/web-ui-harness/browser/select.utils.ts';
import { createBrowserCalc } from '../../skills/setup-web-ui-harness/assets/tools/web-ui-harness/contract/calc.ts';
import { computeContract } from '../../skills/setup-web-ui-harness/assets/tools/web-ui-harness/contract/contract.ts';
import type { CalcRequest } from '../../skills/setup-web-ui-harness/assets/tools/web-ui-harness/contract/contract.types.ts';
import { loadReferenceBundle } from '../../skills/setup-web-ui-harness/assets/tools/web-ui-harness/reference/reference.utils.ts';

const repoRoot = fileURLToPath(new URL('../../', import.meta.url));
const baselineFile = `${repoRoot}fixtures/button-app/baseline.proposed.json`;
const referenceRoot = `${repoRoot}skills/setup-web-ui-harness/assets/tools/web-ui-harness/reference/ariakit`;

function loadFixtureBaseline(): Baseline {
  const value = JSON.parse(readFileSync(baselineFile, 'utf8'));
  assert.deepEqual(validateBaseline(value, baselineFile), []);
  return value as Baseline;
}

async function evaluate(requests: CalcRequest[]): Promise<number[]> {
  const browser = await openBrowser('playwright');
  try {
    return await createBrowserCalc(browser)(requests);
  } finally {
    await browser.close();
  }
}

// The answer key (T-03), the contract calculation (T-06) and the sample app's baseline (T-19) were each tested on their
// own data. This joins the real pieces: the sample baseline must fit the real button relations with no conflict.
describe('견본 앱 기준과 버튼 정답지의 계약(REF-01, CHECK-02)', () => {
  test('견본 기준이 적용한 관계로 계약을 계산하면 충돌이 없다', async () => {
    const baseline = loadFixtureBaseline();
    const contract = await computeContract({
      baseline,
      approvedReasons: baseline.reasons,
      reference: loadReferenceBundle(referenceRoot),
      evaluate,
    });
    assert.deepEqual(contract.conflicts, []);
  });

  test('높이 관계까지 적용해도 견본 버튼의 높이와 맞는다', async () => {
    const baseline = loadFixtureBaseline();
    const withHeight: Baseline = {
      ...baseline,
      relations: [...baseline.relations, { ref: 'button/height', evidence: ['ariakit:button/relations.json#height'] }],
    };
    const contract = await computeContract({
      baseline: withHeight,
      approvedReasons: baseline.reasons,
      reference: loadReferenceBundle(referenceRoot),
      evaluate,
    });
    assert.deepEqual(contract.conflicts, []);
    assert.ok(contract.appliedRelations.some((relation) => relation.endsWith('height')), JSON.stringify(contract.appliedRelations));
  });

  test('큰 버튼 높이만 관계에서 벗어나면 충돌로 나온다', async () => {
    const baseline = loadFixtureBaseline();
    const taller: Baseline = {
      ...baseline,
      buttons: baseline.buttons.map((button) => (button.size === 'lg' ? { ...button, height: 50 } : button)),
      relations: [...baseline.relations, { ref: 'button/height', evidence: ['ariakit:button/relations.json#height'] }],
    };
    const contract = await computeContract({
      baseline: taller,
      approvedReasons: [],
      reference: loadReferenceBundle(referenceRoot),
      evaluate,
    });
    assert.ok(contract.conflicts.some((conflict) => conflict.kind === 'height'), JSON.stringify(contract.conflicts));
  });
});

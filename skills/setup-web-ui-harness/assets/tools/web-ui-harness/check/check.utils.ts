import { join } from 'node:path';

import type { ApprovalCheck } from '../baseline/baseline.types.ts';
import { APPROVED_BASELINE_PATH } from '../baseline/baseline.constants.ts';
import type { Baseline } from '../baseline/baseline.types.ts';
import { validateBaseline } from '../baseline/baseline.utils.ts';
import type { Conflict } from '../contract/contract.types.ts';
import { FormatError, readJsonFile } from '../core/format.utils.ts';
import type { FormatProblem } from '../core/format.types.ts';
import type { HarnessFinding } from '../report/report.types.ts';
import { CONTRACT_FIX, CONTRACT_RULE, HASH_FIX, HASH_POLICIES, HASH_RULE } from './check.constants.ts';

export function hashFindings(check: ApprovalCheck): HarnessFinding[] {
  if (check.ok) return [];
  return [
    {
      stage: 'hash',
      rule: HASH_RULE,
      policies: [...HASH_POLICIES],
      message: check.message,
      fix: HASH_FIX,
      location: { file: APPROVED_BASELINE_PATH },
    },
  ];
}

export function conflictFindings(conflicts: readonly Conflict[]): HarnessFinding[] {
  return conflicts.map((conflict) => ({
    stage: 'contract',
    rule: CONTRACT_RULE,
    policies: [conflict.policy],
    message: conflict.message,
    fix: CONTRACT_FIX,
    location: { file: APPROVED_BASELINE_PATH },
  }));
}

// Reads the approved baseline after its hash matched. A baseline that the approve command wrote always has the shape.
export function loadApprovedBaseline(projectRoot: string): Baseline {
  const problems: FormatProblem[] = [];
  const value = readJsonFile(join(projectRoot, APPROVED_BASELINE_PATH), APPROVED_BASELINE_PATH, problems);
  if (problems.length === 0) problems.push(...validateBaseline(value, APPROVED_BASELINE_PATH));
  if (problems.length > 0) throw new FormatError('승인 기준을 읽을 수 없습니다.', problems);
  return value as Baseline;
}

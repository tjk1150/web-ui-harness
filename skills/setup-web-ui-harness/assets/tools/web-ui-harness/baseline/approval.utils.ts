import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { isRecord, isNonEmptyString } from '../core/format.utils.ts';
import { APPROVAL_PATH, APPROVED_BASELINE_PATH, HASH_ALGORITHM } from './baseline.constants.ts';
import type { ApprovalCheck, ApprovalRecord } from './baseline.types.ts';

// The hash covers the file bytes as written, so changing any character, a space included, breaks the match (CHECK-03).
export function hashBaseline(bytes: Buffer | Uint8Array): string {
  return createHash(HASH_ALGORITHM).update(bytes).digest('hex');
}

export function createApprovalRecord(bytes: Buffer | Uint8Array, approvedAt: string): ApprovalRecord {
  return { approvedAt, baseline: APPROVED_BASELINE_PATH, sha256: hashBaseline(bytes) };
}

function readBytes(path: string): Buffer | undefined {
  try {
    return readFileSync(path);
  } catch {
    return undefined;
  }
}

// Step 1 of the check (architecture 5.5): the approved baseline must hash to what the approval record says.
export function verifyApproval(projectRoot: string): ApprovalCheck {
  const baseline = readBytes(join(projectRoot, APPROVED_BASELINE_PATH));
  if (!baseline) return { ok: false, message: `${APPROVED_BASELINE_PATH} 가 없습니다. 사람이 approve 명령으로 승인해야 합니다(CHECK-03)` };
  const recordBytes = readBytes(join(projectRoot, APPROVAL_PATH));
  if (!recordBytes) return { ok: false, message: `${APPROVAL_PATH} 가 없습니다. 사람이 approve 명령으로 승인해야 합니다(CHECK-03)` };
  let record: unknown;
  try {
    record = JSON.parse(recordBytes.toString('utf8'));
  } catch {
    return { ok: false, message: `${APPROVAL_PATH} 가 JSON 이 아닙니다(CHECK-03)` };
  }
  const expected = isRecord(record) ? record[HASH_ALGORITHM] : undefined;
  if (!isNonEmptyString(expected)) return { ok: false, message: `${APPROVAL_PATH} 에 ${HASH_ALGORITHM} 칸이 없습니다(CHECK-03)` };
  const actual = hashBaseline(baseline);
  if (actual !== expected) {
    return {
      ok: false,
      message: `${APPROVED_BASELINE_PATH} 가 승인한 뒤 바뀌었습니다. 승인 해시 ${expected}, 지금 해시 ${actual}. 기준은 사람이 approve 명령으로만 바꿉니다(CHECK-03)`,
    };
  }
  return { ok: true, message: `${APPROVED_BASELINE_PATH} 가 승인한 그대로입니다` };
}

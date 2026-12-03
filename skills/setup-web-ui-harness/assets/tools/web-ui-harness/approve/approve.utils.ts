import { createHash } from 'node:crypto';

import type { Baseline, Reason } from '../baseline/baseline.types.ts';
import type { Conflict, Contract } from '../contract/contract.types.ts';
import { isRecord } from '../core/format.utils.ts';
import { APPROVE_PHRASE_HASH_LENGTH, APPROVE_PHRASE_PREFIX, MESSAGES } from './approve.constants.ts';
import type { BaselineChange } from './approve.types.ts';

// The phrase a person types is tied to the exact bytes about to be approved, so a phrase read off one screen cannot approve another baseline.
export function confirmationPhrase(bytes: Buffer | Uint8Array): string {
  return `${APPROVE_PHRASE_PREFIX} ${createHash('sha256').update(bytes).digest('hex').slice(0, APPROVE_PHRASE_HASH_LENGTH)}`;
}

// The proposal's bytes as they are written to the approved file.
export function serializeBaseline(baseline: Baseline): Buffer {
  return Buffer.from(`${JSON.stringify(baseline, null, 2)}\n`, 'utf8');
}

// How each list in a baseline names its items, so a diff pairs the same item and not the same position.
const LIST_KEYS: Readonly<Record<string, (item: Record<string, unknown>) => string>> = {
  roles: (item) => String(item.name),
  reasons: (item) => String(item.id),
  buttons: (item) => `${String(item.size)}/${String(item.variant)}`,
  relations: (item) => String(item.ref),
  exceptions: (item) => String(item.what),
};

function flatten(value: unknown, path: string, section: string, out: Map<string, string>): void {
  if (Array.isArray(value) && value.every(isRecord) && value.length > 0 && LIST_KEYS[section]) {
    for (const item of value) flatten(item, `${path}[${LIST_KEYS[section](item)}]`, section, out);
    return;
  }
  if (isRecord(value)) {
    for (const [key, child] of Object.entries(value)) flatten(child, path === '' ? key : `${path}.${key}`, path === '' ? key : section, out);
    return;
  }
  out.set(path, JSON.stringify(value));
}

function flattenBaseline(baseline: Baseline): Map<string, string> {
  const out = new Map<string, string>();
  flatten(baseline, '', '', out);
  return out;
}

export function diffBaselines(previous: Baseline, next: Baseline): BaselineChange[] {
  const before = flattenBaseline(previous);
  const after = flattenBaseline(next);
  const paths = [...new Set([...before.keys(), ...after.keys()])].sort();
  return paths.flatMap((path) => {
    const oldValue = before.get(path);
    const newValue = after.get(path);
    return oldValue === newValue ? [] : [{ path, before: oldValue, after: newValue }];
  });
}

export function formatChange(change: BaselineChange): string {
  if (change.before === undefined) return `  + ${change.path}: ${change.after}`;
  if (change.after === undefined) return `  - ${change.path}: ${change.before}`;
  return `  ~ ${change.path}: ${change.before} -> ${change.after}`;
}

export function formatDiff(previous: Baseline | undefined, next: Baseline): string[] {
  if (!previous) return [MESSAGES.firstApproval];
  const changes = diffBaselines(previous, next);
  return changes.length === 0 ? [MESSAGES.noChange] : changes.map(formatChange);
}

export function formatUnjudged(reasons: readonly Reason[]): string[] {
  return reasons.length === 0 ? [MESSAGES.noUnjudged] : reasons.map((reason) => `  ${reason.id}: ${reason.text}`);
}

export function formatContract(contract: Contract): string[] {
  const lines = Object.entries(contract.coefficients).map(
    ([relation, fitted]) => `  ${relation}: ${fitted.name} = ${Number(fitted.value.toFixed(4))} (허용 ${Number(fitted.min.toFixed(4))} ~ ${Number(fitted.max.toFixed(4))}, 맞춘 버튼 ${fitted.fittedFrom.join(', ')})`,
  );
  if (contract.unsupportedRelations.length > 0) lines.push(`  계산기가 없는 관계: ${contract.unsupportedRelations.join(', ')}`);
  lines.push(`  판정할 이유: ${contract.rules.map((rule) => rule.reasonId).join(', ') || '없음'}`);
  lines.push(...contract.warnings.map((warning) => `  경고: ${warning.relation}: ${warning.message} (${warning.policy})`));
  return lines;
}

export function formatConflict(conflict: Conflict, index: number, total: number): string {
  return `[${index + 1}/${total}] ${conflict.message} (${conflict.policy})`;
}

// An earlier approval's reasons judge the new values. A reason the person released this run stops judging; a reason only the proposal has joins in.
export function judgingReasons(previous: Baseline | undefined, proposal: Baseline, released: ReadonlySet<string>): Reason[] {
  const earlier = (previous?.reasons ?? []).filter((reason) => !released.has(reason.id));
  const known = new Set((previous?.reasons ?? []).map((reason) => reason.id));
  return [...earlier, ...proposal.reasons.filter((reason) => !known.has(reason.id))];
}

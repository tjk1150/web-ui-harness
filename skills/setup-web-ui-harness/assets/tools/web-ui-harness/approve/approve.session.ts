import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

import { createApprovalRecord } from '../baseline/approval.utils.ts';
import { APPROVAL_PATH, APPROVED_BASELINE_PATH, PROPOSED_BASELINE_PATH } from '../baseline/baseline.constants.ts';
import type { Baseline } from '../baseline/baseline.types.ts';
import { listUnjudgedReasons, validateBaseline } from '../baseline/baseline.utils.ts';
import { EXIT_FAILED, EXIT_OK } from '../cli/cli.constants.ts';
import { computeContract } from '../contract/contract.ts';
import type { Conflict, Contract } from '../contract/contract.types.ts';
import { formatProblem, readJsonFile } from '../core/format.utils.ts';
import type { FormatProblem } from '../core/format.types.ts';
import { MAX_RESOLVE_ROUNDS, MESSAGES } from './approve.constants.ts';
import type { ApproveDeps, ConflictOption } from './approve.types.ts';
import {
  confirmationPhrase,
  formatConflict,
  formatContract,
  formatDiff,
  formatUnjudged,
  judgingReasons,
  serializeBaseline,
} from './approve.utils.ts';
import { followRelation, optionsFor, withException } from './resolve.utils.ts';

interface Loaded {
  proposal: Baseline;
  previous?: Baseline;
}

function loadBaselines(projectRoot: string): { loaded?: Loaded; problems: FormatProblem[] } {
  const problems: FormatProblem[] = [];
  const proposedPath = join(projectRoot, PROPOSED_BASELINE_PATH);
  if (!existsSync(proposedPath)) return { problems: [{ file: PROPOSED_BASELINE_PATH, field: '', message: MESSAGES.noProposal }] };
  const proposal = readJsonFile(proposedPath, PROPOSED_BASELINE_PATH, problems);
  if (problems.length === 0) problems.push(...validateBaseline(proposal, PROPOSED_BASELINE_PATH));
  const approvedPath = join(projectRoot, APPROVED_BASELINE_PATH);
  let previous: unknown;
  if (existsSync(approvedPath)) {
    previous = readJsonFile(approvedPath, APPROVED_BASELINE_PATH, problems);
    if (problems.length === 0) problems.push(...validateBaseline(previous, APPROVED_BASELINE_PATH));
  }
  if (problems.length > 0) return { problems };
  return { loaded: { proposal: proposal as Baseline, previous: previous as Baseline | undefined }, problems };
}

function section(title: string, lines: readonly string[]): string {
  return `\n== ${title} ==\n${lines.join('\n')}\n`;
}

// Asks the person to pick one option for a conflict. Anything but a listed number counts as not chosen.
async function chooseOption(deps: ApproveDeps, options: ConflictOption[]): Promise<ConflictOption | undefined> {
  const list = options.map((option, index) => `  ${index + 1}) ${option.label}`).join('\n');
  const answer = (await deps.io.ask(`${list}\n번호를 고르세요: `)).trim();
  const choice = /^\d+$/.test(answer) ? options[Number(answer) - 1] : undefined;
  return choice && choice.kind !== 'decline' ? choice : undefined;
}

interface RoundState {
  baseline: Baseline;
  released: ReadonlySet<string>;
  unresolved: boolean;
}

async function resolveConflict(deps: ApproveDeps, conflict: Conflict, state: RoundState): Promise<RoundState> {
  const options = optionsFor(conflict);
  if (options.length === 0) {
    deps.io.write('  이 충돌은 승인 화면에서 고를 수 없습니다. 제안을 고친 뒤 다시 돌려 주세요.\n');
    return { ...state, unresolved: true };
  }
  const choice = await chooseOption(deps, options);
  if (!choice) return { ...state, unresolved: true };
  if (choice.kind === 'release') return { ...state, released: new Set([...state.released, conflict.relation]) };
  const { subject, field } = choice;
  if (!subject || !field) return { ...state, unresolved: true };
  if (choice.kind === 'exception') {
    const reason = (await deps.io.ask('예외로 두는 까닭을 적으세요: ')).trim();
    return reason === '' ? { ...state, unresolved: true } : { ...state, baseline: withException(state.baseline, subject, field, reason) };
  }
  const outcome = await followRelation(state.baseline, subject, field, deps);
  if (!outcome.ok) {
    deps.io.write(`  ${outcome.message}\n`);
    return { ...state, unresolved: true };
  }
  return { ...state, baseline: outcome.baseline };
}

function writeApproval(deps: ApproveDeps, bytes: Buffer): void {
  const approvedPath = join(deps.projectRoot, APPROVED_BASELINE_PATH);
  mkdirSync(dirname(approvedPath), { recursive: true });
  writeFileSync(approvedPath, bytes);
  const record = createApprovalRecord(bytes, deps.now().toISOString());
  writeFileSync(join(deps.projectRoot, APPROVAL_PATH), `${JSON.stringify(record, null, 2)}\n`);
}

// approve (architecture 5.4): shows the change, the contract and the conflicts, makes the person settle each conflict,
// then writes the approved baseline and its hash only after the confirmation phrase is typed exactly (BASE-02, CHECK-03).
export async function runApprove(deps: ApproveDeps): Promise<number> {
  const { io } = deps;
  if (!deps.isInteractive()) {
    io.error(`${MESSAGES.notInteractive}\n`);
    return EXIT_FAILED;
  }
  const { loaded, problems } = loadBaselines(deps.projectRoot);
  if (!loaded) {
    io.error(`기준 제안을 승인할 수 없습니다:\n${problems.map(formatProblem).join('\n')}\n`);
    return EXIT_FAILED;
  }
  const { proposal, previous } = loaded;
  io.write(section('지난 승인 기준과의 차이', formatDiff(previous, proposal)));
  io.write(section('판정 없는 이유 (기록만 하고 검사하지 않습니다)', formatUnjudged(listUnjudgedReasons(proposal))));

  let state: RoundState = { baseline: proposal, released: new Set(), unresolved: false };
  let contract: Contract | undefined;
  for (let round = 0; round < MAX_RESOLVE_ROUNDS && !contract; round += 1) {
    const computed = await computeContract({
      baseline: state.baseline,
      approvedReasons: judgingReasons(previous, state.baseline, state.released),
      reference: deps.reference,
      evaluate: deps.evaluate,
    });
    io.write(section('계약 계산', formatContract(computed)));
    if (computed.conflicts.length === 0) {
      io.write(section('관계 충돌', [MESSAGES.noConflict]));
      contract = computed;
      break;
    }
    io.write(section('관계 충돌', []));
    for (const [index, conflict] of computed.conflicts.entries()) {
      io.write(`${formatConflict(conflict, index, computed.conflicts.length)}\n`);
      state = await resolveConflict(deps, conflict, state);
    }
    if (state.unresolved) {
      io.error(`${MESSAGES.unresolved}\n`);
      return EXIT_FAILED;
    }
  }
  if (!contract) {
    io.error(`${MESSAGES.tooManyRounds}\n`);
    return EXIT_FAILED;
  }

  const bytes = serializeBaseline(state.baseline);
  const phrase = confirmationPhrase(bytes);
  io.write(`\n이 기준을 승인하려면 아래 확인 문구를 그대로 입력하세요.\n확인 문구: ${phrase}\n`);
  const typed = (await io.ask('확인 문구: ')).trim();
  if (typed !== phrase) {
    io.error(`${MESSAGES.wrongPhrase}\n`);
    return EXIT_FAILED;
  }
  writeApproval(deps, bytes);
  io.write(`승인했습니다: ${APPROVED_BASELINE_PATH}, ${APPROVAL_PATH}\n`);
  return EXIT_OK;
}

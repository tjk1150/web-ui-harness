import type { Baseline } from '../baseline/baseline.types.ts';
import type { CalcEvaluator } from '../contract/contract.types.ts';
import type { ReferenceBundle } from '../reference/reference.types.ts';

// The terminal as the approve flow sees it. Tests pass scripted answers; the command passes the real terminal.
export interface ApproveIo {
  write(text: string): void;
  error(text: string): void;
  ask(question: string): Promise<string>;
}

export interface ApproveDeps {
  projectRoot: string;
  io: ApproveIo;
  // True only when stdin and stdout are both a terminal a person is typing at (CHECK-03).
  isInteractive(): boolean;
  evaluate: CalcEvaluator;
  reference: ReferenceBundle;
  now(): Date;
}

// follow: change one button's value to what the relation gives. exception: keep the design value, with a reason.
// release: accept the proposal's values and let go of the reason it breaks.
export type ResolutionKind = 'follow' | 'exception' | 'release';

export interface ConflictOption {
  kind: ResolutionKind | 'decline';
  label: string;
  // The button ("md/primary") whose value the option changes or keeps.
  subject?: string;
  // The button value field the conflict is about ("paddingBlock").
  field?: string;
}

export interface BaselineChange {
  path: string;
  before?: string;
  after?: string;
}

export type ResolveOutcome = { ok: true; baseline: Baseline } | { ok: false; message: string };

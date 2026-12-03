import type { Baseline, ButtonValues, Reason, ReasonRelation, TextRole } from '../baseline/baseline.types.ts';
import type { ReferenceBundle } from '../reference/reference.types.ts';

// "role:<name>.<field>" and "button:<size>/<variant>.<field>" mapped to px, the same names a reason's relation uses.
export type ValueMap = Readonly<Record<string, number>>;

// One CSS expression evaluated in a browser with the given font in effect, so 1lh and 1cap use the real font metrics (D-026).
export interface CalcRequest {
  expression: string;
  fontFamily: string;
  fontSize: number;
  lineHeight: number;
}

// Returns one px number per request, in order.
export type CalcEvaluator = (requests: CalcRequest[]) => Promise<number[]>;

export type ConflictKind = 'coefficient' | 'height' | 'reason' | 'missing-role' | 'unknown-relation';

// A relation conflict (architecture 5.3, 5.4): the person must pick one side before the baseline can be approved.
export interface Conflict {
  kind: ConflictKind;
  // The answer-key relation id or the reason id the conflict is about.
  relation: string;
  // Buttons ("md/primary"), roles or values the conflict is about.
  subjects: string[];
  message: string;
  policy: 'REF-01' | 'CHECK-01' | 'CHECK-02';
}

// A fit that holds but says little, such as k_py = 0 for buttons with no vertical padding (REF-01). It does not block
// approval; the approve command shows it so the person can drop the relation or check the design.
export interface ContractWarning {
  relation: string;
  subjects: string[];
  message: string;
  policy: 'REF-01';
}

export interface FittedCoefficient {
  name: string;
  value: number;
  // Every value in [min, max] explains all the fitted buttons; `value` is the middle.
  min: number;
  max: number;
  fittedFrom: string[];
}

export type JudgedRelation = Exclude<ReasonRelation, { kind: 'none' }>;

// A reason whose relation is turned into a check (D-028).
export interface ContractRule {
  reasonId: string;
  text: string;
  relation: JudgedRelation;
}

export interface RuleViolation {
  reasonId: string;
  message: string;
}

export interface Contract {
  roles: TextRole[];
  buttons: ButtonValues[];
  // Keyed by answer-key relation id ("padding-block", "padding-inline").
  coefficients: Record<string, FittedCoefficient>;
  // Relation ids from the baseline's "relations" that the contract computes, and those it has no calculator for.
  appliedRelations: string[];
  unsupportedRelations: string[];
  // Only approved reasons (BASE-02). Reasons recorded but not judged are listed apart (D-029).
  rules: ContractRule[];
  unjudgedReasons: Reason[];
  conflicts: Conflict[];
  warnings: ContractWarning[];
}

export interface ContractInput {
  baseline: Baseline;
  // The reasons a person has approved. A reason that is not here never enters the contract (BASE-02).
  approvedReasons: readonly Reason[];
  reference: ReferenceBundle;
  evaluate: CalcEvaluator;
}

// A button and the text role it uses, read once so calculators need no lookups.
export interface ButtonSample {
  key: string;
  values: ButtonValues;
  fontSize: number;
  lineHeight: number;
}

export interface FitContext {
  buttons: ButtonSample[];
  // "button:<size>/<variant>.<field>" values the person kept as exceptions; calculators skip them.
  excluded: ReadonlySet<string>;
  evaluate: CalcEvaluator;
}

export interface FitOutcome {
  coefficients: Record<string, FittedCoefficient>;
  conflicts: Conflict[];
  warnings: ContractWarning[];
}

export interface RelationCalculator {
  id: string;
  fit(context: FitContext): Promise<FitOutcome>;
}

// The size whose values the contract is asked to predict.
export interface SizeSpec {
  fontSize: number;
  lineHeight: number;
  borderWidth: number;
  fontFamily: string;
}

export interface ExpectedButtonValues {
  paddingBlock?: number;
  paddingInline?: number;
  height?: number;
}

// An allowed range for one coefficient, named by the button it came from (interval.utils.ts).
export interface KeyedInterval {
  key: string;
  min: number;
  max: number;
}

export type Intersection = { ok: true; min: number; max: number } | { ok: false; first: string; second: string };

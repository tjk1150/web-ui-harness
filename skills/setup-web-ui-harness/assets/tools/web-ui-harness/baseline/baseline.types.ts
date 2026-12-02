// The baseline the AI proposes (ui-harness/baseline.proposed.json) and the one a person approves
// (ui-harness/baseline.approved.json). Both share this shape (architecture 5.2).
export type ReasonOrigin = 'planning' | 'ai-guess';

export type ValueRef = string;

// The four relation forms a reason can carry (D-028), or "none" for a reason that is recorded but not judged (D-029).
export type ReasonRelation =
  | { kind: 'order'; greater: ValueRef; lesser: ValueRef }
  | { kind: 'step'; upper: ValueRef; lower: ValueRef; steps: number }
  | { kind: 'ratio'; numerator: ValueRef; denominator: ValueRef; value: number }
  | { kind: 'equal'; a: ValueRef; b: ValueRef }
  | { kind: 'none' };

export interface Reason {
  id: string;
  text: string;
  origin: ReasonOrigin;
  ref?: string;
  relation: ReasonRelation;
}

export interface TextRole {
  name: string;
  fontSize: number;
  lineHeight: number;
  token?: string;
  evidence: string[];
  reasons?: string[];
}

export interface ButtonValues {
  size: string;
  variant: string;
  role: string;
  height: number;
  paddingBlock: number;
  paddingInline: number;
  radius: number;
  borderWidth: number;
  color: string;
  background: string;
  fontFamily: string;
  evidence: string[];
}

export interface Baseline {
  design: { url: string; capture?: string };
  screen: { selector: string; evidence: string[] };
  intent: { text: string; origin: ReasonOrigin; ref?: string };
  roles: TextRole[];
  reasons: Reason[];
  buttons: ButtonValues[];
  relations: { ref: string; evidence: string[] }[];
  exceptions: { what: string; reason: string; evidence: string[] }[];
}

export interface ApprovalRecord {
  approvedAt: string;
  baseline: string;
  sha256: string;
}

export interface ApprovalCheck {
  ok: boolean;
  message: string;
}

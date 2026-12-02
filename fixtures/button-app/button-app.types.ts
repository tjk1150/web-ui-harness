// One row of specimens.json: a specimen of the button app and what the harness should say about it (T-15 table).
export interface SpecimenEntry {
  id: string;
  // The expected verdict: the good specimen passes, every other one is an error.
  expect: 'pass' | 'error';
  // What this specimen changes from the good one, in one line. Empty for the good specimen.
  change: string;
  // Files (relative to the specimen folder) that differ from the good specimen. The source and its render count as one change.
  changedFiles: string[];
  // The rules that must catch the change, written "lint:<rule>", "render:<check>" or "behavior:<B-number>".
  rules: string[];
  // Other rules the same change trips unavoidably (for example a changed value also differs from the approved value).
  alsoTrips: string[];
  policies: string[];
}

export interface MeasuredButton {
  size: string | null;
  variant: string | null;
  role: string | null;
  height: number;
  paddingBlock: number;
  paddingInline: number;
  radius: number;
  borderWidth: number;
  fontSize: number;
  lineHeight: number;
  color: string;
  background: string;
}

export interface MeasuredText {
  text: string;
  role: string | null;
  fontSize: number;
  lineHeight: number;
}

export interface MeasuredPage {
  buttons: MeasuredButton[];
  texts: MeasuredText[];
}

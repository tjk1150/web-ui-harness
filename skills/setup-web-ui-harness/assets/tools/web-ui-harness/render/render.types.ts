import type { Baseline } from '../baseline/baseline.types.ts';
import type { BrowserPort } from '../browser/browser.types.ts';
import type { HarnessConfig } from '../config/config.types.ts';
import type { Contract, ExpectedButtonValues, SizeSpec } from '../contract/contract.types.ts';
import type { HarnessFinding } from '../report/report.types.ts';

// What the page script is given. It runs inside the page, so everything it needs is in this one JSON value.
export interface MeasureInput {
  width: number;
  height: number;
  screenSelector: string;
  buttonSelector: string;
  roleAttribute: string;
  partAttribute: string;
  sizeAttribute: string;
  variantAttribute: string;
  ignoredTags: string[];
}

export interface MeasuredText {
  selector: string;
  text: string;
  // The nearest ancestor's role mark, or null when no ancestor has one (CHECK-05).
  role: string | null;
  fontSize: number;
  lineHeight: number;
}

export interface MeasuredButton {
  selector: string;
  text: string;
  // Marks read from the element; null when absent (CHECK-04).
  part: string | null;
  size: string | null;
  variant: string | null;
  role: string | null;
  // Border-box height and the four paddings, in px.
  height: number;
  paddingTop: number;
  paddingBottom: number;
  paddingLeft: number;
  paddingRight: number;
  radius: number;
  borderWidth: number;
  fontSize: number;
  lineHeight: number;
  // Computed colors as the browser reports them, for example "rgb(45, 91, 227)".
  color: string;
  background: string;
  fontFamily: string;
}

export interface ScreenMeasurement {
  found: boolean;
  texts: MeasuredText[];
  buttons: MeasuredButton[];
}

// One screen opened at one viewport width, with the approved side to judge it against.
export interface RenderContext {
  url: string;
  width: number;
  measurement: ScreenMeasurement;
  contract: Contract;
  // The values the contract expects for a button of this size (architecture 5.3).
  expectedValues: (spec: SizeSpec) => Promise<ExpectedButtonValues>;
}

// One comparator judges one kind of check (strategy, architecture 4).
export type Comparator = (context: RenderContext) => Promise<HarnessFinding[]> | HarnessFinding[];

export interface RenderInput {
  config: HarnessConfig;
  baseline: Baseline;
  contract: Contract;
  browser: BrowserPort;
}

import type { BrowserName } from '../browser/browser.types.ts';
import type { DesignState } from '../config/config.types.ts';

// One top-level block of the design page, with the facts used to tell the screen from the explanation (BASE-01).
export interface RegionCandidate {
  selector: string;
  chosen: 'screen' | 'doc';
  // Set on a child of a block that mixes prose-only children with screen-like ones: the block's selector.
  inside?: string;
  evidence: {
    // Characters of prose text (paragraphs, list items, code, tables).
    proseChars: number;
    // Painted area of pictures in px².
    imageArea: number;
    // Elements whose matched style rules read a CSS custom property.
    tokenUses: number;
    // Buttons, form fields and links.
    controls: number;
    area: number;
  };
}

// Why an element may be a button: its tag, role="button", a button-like class name, or the pointer cursor starting there.
export type ButtonSignal = 'tag' | 'role' | 'class' | 'pointer';

export interface Size {
  width: number;
  height: number;
}

export interface MeasuredElement {
  selector: string;
  tag: string;
  classes: string[];
  // The element's own text, without its children's.
  text: string;
  // Layout size in CSS px before transform and zoom, the same basis as the computed style values.
  box: Size;
  // Painted size, present only when transform or zoom makes it differ from `box`.
  rendered?: Size;
  // Computed values as the browser reports them.
  style: Record<string, string>;
  // CSS property -> custom properties its matched declarations read. Rules that need an interaction state are left out.
  tokenRefs: Record<string, string[]>;
  // Interaction states ("hover", "active+hover") -> CSS property -> custom properties that the rules needing exactly
  // those states read, found with the states taken off their selectors (D-049). Present only when there are some.
  stateTokenRefs?: Record<string, Record<string, string[]>>;
  // Custom property -> its value on this element, for every property in `tokenRefs` and `stateTokenRefs`.
  tokenValues: Record<string, string>;
  buttonSignals: ButtonSignal[];
}

export interface UnmeasurableItem {
  selector: string;
  tag: string;
  reason: '그림' | '배경 그림';
}

export interface TokenDeclaration {
  selector: string;
  value: string;
}

export interface TokenRecord {
  name: string;
  // The declaration that applies to the root element, or the first one when none does.
  declared: string;
  // The value on the root element.
  resolved: string;
  selector: string;
  // Every declaration of the token, in document order.
  declarations: TokenDeclaration[];
  // The token, then each token its value reads, until a raw value.
  chain: string[];
  roleCandidate: string | null;
}

export interface CaptureResult {
  url: string;
  // The config state measured, or null for the page as it loads (BASE-01).
  state: string | null;
  regions: RegionCandidate[];
  screen: { selector: string; source: 'argument' | 'candidate' };
  // "unmeasurable": the screen has no text the browser lays out, only pictures.
  status: 'measured' | 'unmeasurable';
  elements: MeasuredElement[];
  unmeasurable: UnmeasurableItem[];
  tokens: TokenRecord[];
  textStyles: TextStyleGroup[];
  warnings: string[];
  meta: { browser: BrowserName; capturedAt: string };
}

// Measured texts that share font size, line height and weight, with where they appear.
export interface TextStyleGroup {
  fontSize: string;
  lineHeight: string;
  fontWeight: string;
  count: number;
  selectors: string[];
  // Custom properties the texts read for font size, line height, weight or the font shorthand.
  tokens: string[];
}

// What the page scripts receive. The scripts run in the page, so every list they need travels here.
export interface PageScriptOptions {
  ignoredTags: string[];
  imageTags: string[];
  proseTags: string[];
  controlSelector: string;
  // A class name that marks a button candidate, as in btn, btn-primary, c-button--md (not c-button__label).
  buttonClassPattern: string;
  styleProperties: string[];
  rolePattern: string;
  // Layout and painted sizes closer than this are the same size.
  sizeTolerancePx: number;
  // Pseudo-classes whose rules count as interaction-state rules, without the colon.
  stateClasses: string[];
}

export interface PageRegions {
  regions: Omit<RegionCandidate, 'chosen'>[];
  tokens: TokenRecord[];
  warnings: string[];
}

export interface PageMeasurement {
  found: boolean;
  elements: MeasuredElement[];
  unmeasurable: UnmeasurableItem[];
}

export interface PageInspection extends PageRegions {
  // Present when a screen selector was given.
  measurement: PageMeasurement | null;
}

export interface PageInput {
  options: PageScriptOptions;
  screenSelector: string | null;
}

export interface CaptureOptions {
  screenSelector?: string;
  // Actions to do after the page loads and before measuring, so a hidden screen is shown (BASE-01).
  state?: DesignState;
  // Milliseconds to wait after that, so movement a script timer starts late is stopped too (D-048).
  waitMs?: number;
}

// The record of the page as it loads, with the names of the state records kept beside it (BASE-01, D-041).
export interface DefaultCaptureRecord extends CaptureResult {
  stateRecords: string[];
}

export interface RecordFile {
  file: string;
  text: string;
}

// Records to write and old records to remove, applied together or not at all (BASE-01, D-041).
export interface RecordChanges {
  writes: readonly RecordFile[];
  removals: readonly string[];
}

// The file operations that change records, separate so a test can make one of them fail.
export interface FileOps {
  rename(from: string, to: string): void;
  remove(file: string): void;
  write(file: string, data: Buffer | string): void;
}

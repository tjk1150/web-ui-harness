import type { BrowserPort } from '../browser/browser.types.ts';

export type SampleStateId = 'state-enabled' | 'state-native-disabled' | 'state-focusable-disabled' | 'state-non-native';

// One problem a behavior test found. The runner turns it into a HarnessFinding.
export interface BehaviorFailure {
  message: string;
  fix: string;
  selector?: string;
}

// What the page reported when a button got focus during the Tab walk.
export interface FocusRecord {
  // The sample state of the focused element, or an empty string when it is not the first button of a state.
  state: string;
  tag: string;
  outlineStyle: string;
  outlineWidth: number;
  boxShadow: string;
}

export interface ElementSnapshot {
  tag: string;
  // The attributes as written in the page; null when absent.
  type: string | null;
  role: string | null;
  tabindex: string | null;
  ariaDisabled: string | null;
  disabled: boolean;
}

export interface PressProbeResult {
  // A pressed mark showed after Space went down.
  marked: boolean;
  // The mark was still there after focus left.
  markedAfterBlur: boolean;
}

// Page-side helpers a test may use, so tests never write scripts of their own.
export interface PageProbe {
  snapshot(selector: string): Promise<ElementSnapshot | null>;
  // Every button in the part that is a native button, with its snapshot.
  nativeButtons(): Promise<(ElementSnapshot & { selector: string })[]>;
  resetClickCount(selector: string): Promise<void>;
  clickCount(selector: string): Promise<number>;
  // Moves focus to the element by script. Playwright and ego-browser both refuse to focus some disabled targets themselves.
  focus(selector: string): Promise<void>;
  // Calls element.click() in the page. A scripted click is used where the browser refuses to click disabled targets.
  scriptClick(selector: string): Promise<void>;
  // Sends Space down (without release) to the element, then moves focus away.
  holdSpaceThenBlur(selector: string): Promise<PressProbeResult | null>;
}

export interface BehaviorContext {
  browser: BrowserPort;
  specimenUrl: string;
  // A selector for the first button of each sample state that is on the screen.
  selectors: Partial<Record<SampleStateId, string>>;
  // The elements Tab visited, in order, from a fresh page.
  focusLog: FocusRecord[];
  probe: PageProbe;
}

export interface BehaviorTest {
  // Test number from architecture 6.3, such as B-01.
  id: string;
  title: string;
  // The sample states the test needs. A test whose state is missing does not run; the missing state is reported once.
  needs: SampleStateId[];
  run(context: BehaviorContext): Promise<BehaviorFailure[]>;
}

export interface BehaviorOptions {
  // The address of the specimen screen.
  specimenUrl: string;
  browser: BrowserPort;
  component?: string;
  bundleRoot?: string;
}

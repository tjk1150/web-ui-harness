import type { BrowserName } from '../browser/browser.types.ts';

// One top-level block of the design page, with the facts used to tell the screen from the explanation (BASE-01).
export interface RegionCandidate {
  selector: string;
  chosen: 'screen' | 'doc';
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

export interface MeasuredElement {
  selector: string;
  tag: string;
  // The element's own text, without its children's.
  text: string;
  box: { width: number; height: number };
  // Computed values as the browser reports them.
  style: Record<string, string>;
  // CSS property -> custom properties its matched declarations read.
  tokenRefs: Record<string, string[]>;
}

export interface UnmeasurableItem {
  selector: string;
  tag: string;
  reason: '그림' | '배경 그림';
}

export interface TokenRecord {
  name: string;
  declared: string;
  resolved: string;
  selector: string;
  // The token, then each token its value reads, until a raw value.
  chain: string[];
  roleCandidate: string | null;
}

export interface CaptureResult {
  url: string;
  regions: RegionCandidate[];
  screen: { selector: string; source: 'argument' | 'candidate' };
  // "unmeasurable": the screen has no text the browser lays out, only pictures.
  status: 'measured' | 'unmeasurable';
  elements: MeasuredElement[];
  unmeasurable: UnmeasurableItem[];
  tokens: TokenRecord[];
  warnings: string[];
  meta: { browser: BrowserName; capturedAt: string };
}

// What the page scripts receive. The scripts run in the page, so every list they need travels here.
export interface PageScriptOptions {
  ignoredTags: string[];
  imageTags: string[];
  proseTags: string[];
  controlSelector: string;
  styleProperties: string[];
  rolePattern: string;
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
}

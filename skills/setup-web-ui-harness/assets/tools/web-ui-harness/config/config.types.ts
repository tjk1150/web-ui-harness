// Project settings in ui-harness/config.json. People edit it; AI tools may not (CHECK-03).
export type LayerName = 'behavior' | 'appearance' | 'product';

export type ComponentLayers = Record<LayerName, string[]>;

export interface ScreenEntry {
  name: string;
  url: string;
  // Viewport widths in px. The render check opens the screen once per width.
  widths: number[];
}

// One thing to do on the design page before measuring a state: press an element, add a class, or set an attribute.
// Arbitrary scripts are not accepted (BASE-01).
export type StateAction =
  | { click: string }
  | { addClass: string; class: string }
  | { setAttribute: string; name: string; value: string };

// A hidden screen (an open menu, a dialog) measured on its own after its actions (BASE-01).
export interface DesignState {
  name: string;
  actions: StateAction[];
}

export interface HarnessConfig {
  // The design to measure (BASE-01), the states measured apart from the default one, and the milliseconds to wait
  // after opening the page and doing a state's actions, before animations are stopped (D-048, default 0).
  design: { url: string; states?: DesignState[]; waitMs?: number };
  // Screens the render check opens.
  screens: ScreenEntry[];
  // The specimen page the behavior tests open, kept apart from the app screens.
  specimen: { url: string };
  // For each component, the files of each layer (CHECK-04).
  layers: Record<string, ComponentLayers>;
}

// Project settings in ui-harness/config.json. People edit it; AI tools may not (CHECK-03).
export type LayerName = 'behavior' | 'appearance' | 'product';

export type ComponentLayers = Record<LayerName, string[]>;

export interface ScreenEntry {
  name: string;
  url: string;
  // Viewport widths in px. The render check opens the screen once per width.
  widths: number[];
}

export interface HarnessConfig {
  // The design to measure (BASE-01).
  design: { url: string };
  // Screens the render check opens.
  screens: ScreenEntry[];
  // The specimen page the behavior tests open, kept apart from the app screens.
  specimen: { url: string };
  // For each component, the files of each layer (CHECK-04).
  layers: Record<string, ComponentLayers>;
}

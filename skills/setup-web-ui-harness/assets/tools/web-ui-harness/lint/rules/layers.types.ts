import type { LayerName } from '../../config/config.types.ts';

// A file's place in the layer table. Files the table does not list are app code (CHECK-04).
export type FileLayer = LayerName | 'app';

export interface LayerOwner {
  component: string;
  layer: LayerName;
}

// Project-relative, forward-slash path -> its component and layer.
export type LayerIndex = ReadonlyMap<string, LayerOwner>;

// An AST node read loosely: the rules look at a few fields, and CSS and JS trees both pass through them.
export interface LooseAstNode {
  type: string;
  parent: LooseAstNode;
  [field: string]: any;
}

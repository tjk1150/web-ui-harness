// A loosely typed AST node. Rules read ESTree, JSX, and CSS nodes through one visitor table, and ESLint does not type
// the JSX and CSS ones here.
export interface AnyNode {
  type: string;
  loc?: unknown;
  [key: string]: any;
}

// Where a report points: a node, or a source location.
export type ReportTarget = { node: AnyNode } | { loc: unknown };

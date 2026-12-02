export type ToolId = 'claude' | 'codex' | 'gemini';

// What a tool's hook event says about the call, in one shape for every tool.
export interface ParsedEvent {
  readonly cwd: string | undefined;
  readonly writePaths: readonly string[];
  readonly commands: readonly string[];
}

// A block decision. Calls that may go on have no verdict (null).
export interface Verdict {
  readonly reason: string;
}

export interface ToolAdapter {
  readonly id: ToolId;
  parse(event: Readonly<Record<string, unknown>>): ParsedEvent;
  // The text the hook prints on stdout (exit 0) to block the call.
  formatDeny(reason: string): string;
}

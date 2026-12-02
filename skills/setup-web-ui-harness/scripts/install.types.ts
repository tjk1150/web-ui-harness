export type ToolName = 'claude' | 'codex' | 'gemini' | 'cursor';

export type InstructionsFile = 'CLAUDE.md' | 'AGENTS.md';

export interface InstallOptions {
  readonly project: string;
  readonly tools: readonly ToolName[];
  readonly instructions: InstructionsFile | undefined;
  readonly dryRun: boolean;
}

export interface FilePlan {
  readonly path: string;
  readonly content: string | Buffer;
  readonly verb: 'added' | 'updated';
}

// What one install step wants to change, and what it noticed along the way.
export interface StepResult {
  readonly plans: readonly FilePlan[];
  readonly kept: readonly string[];
  readonly warnings: readonly string[];
}

export interface HookTemplateGroup {
  readonly matcher?: string;
  readonly hooks?: readonly Readonly<Record<string, unknown>>[];
}

export type JsonObject = Readonly<Record<string, unknown>>;

export interface ReportInput {
  readonly projectName: string;
  readonly instructions: InstructionsFile;
  readonly tools: readonly ToolName[];
  readonly plans: readonly FilePlan[];
  readonly kept: readonly string[];
  readonly warnings: readonly string[];
  readonly stageSkillsCopied: boolean;
}

// Thrown for input the installer cannot use; the message tells the user what to fix. Nothing has been written yet.
export class InstallError extends Error {
  readonly exitCode: number;

  constructor(message: string, exitCode: number) {
    super(message);
    this.exitCode = exitCode;
  }
}

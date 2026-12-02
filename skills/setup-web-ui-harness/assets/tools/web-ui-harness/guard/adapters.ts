import { WRITE_PATH_KEYS } from './guard.constants.ts';
import type { ParsedEvent, ToolAdapter, ToolId } from './guard.types.ts';
import { asRecord, asString } from './guard.utils.ts';

const PATCH_PATHS = /^\*\*\* (?:Update|Add|Delete) File: (.+)$|^\*\*\* Move to: (.+)$/gm;

function eventCwd(event: Readonly<Record<string, unknown>>): string | undefined {
  return asString(event.cwd);
}

function toolInput(event: Readonly<Record<string, unknown>>): Readonly<Record<string, unknown>> {
  return asRecord(event.tool_input) ?? {};
}

function pathsOf(input: Readonly<Record<string, unknown>>): string[] {
  return WRITE_PATH_KEYS.map((key) => asString(input[key])).filter((value): value is string => value !== undefined);
}

function commandOf(input: Readonly<Record<string, unknown>>): string[] {
  const command = asString(input.command);
  return command === undefined ? [] : [command];
}

function patchPaths(patch: string): string[] {
  return [...patch.matchAll(PATCH_PATHS)].map((match) => (match[1] ?? match[2] ?? '').trim());
}

function hookSpecificDeny(reason: string): string {
  return JSON.stringify({
    hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: 'deny', permissionDecisionReason: reason },
  });
}

const CLAUDE_WRITE_TOOLS = ['Write', 'Edit', 'MultiEdit', 'NotebookEdit'];
const CODEX_WRITE_TOOLS = ['Write', 'Edit'];
const GEMINI_WRITE_TOOLS = ['write_file', 'replace'];

// Claude Code PreToolUse: Write, Edit, MultiEdit and NotebookEdit carry file_path (or notebook_path); Bash carries command.
const claudeAdapter: ToolAdapter = {
  id: 'claude',
  parse(event): ParsedEvent {
    const name = asString(event.tool_name) ?? '';
    const input = toolInput(event);
    return {
      cwd: eventCwd(event),
      writePaths: CLAUDE_WRITE_TOOLS.includes(name) ? pathsOf(input) : [],
      commands: name === 'Bash' ? commandOf(input) : [],
    };
  },
  formatDeny: hookSpecificDeny,
};

// Codex PreToolUse: Bash and apply_patch both carry a command string. An apply_patch command is the patch text.
const codexAdapter: ToolAdapter = {
  id: 'codex',
  parse(event): ParsedEvent {
    const name = asString(event.tool_name) ?? '';
    const input = toolInput(event);
    const command = asString(input.command) ?? '';
    return {
      cwd: eventCwd(event),
      writePaths: [
        ...(CODEX_WRITE_TOOLS.includes(name) ? pathsOf(input) : []),
        ...(name === 'apply_patch' ? patchPaths(command) : []),
      ],
      commands: name === 'Bash' ? commandOf(input) : [],
    };
  },
  formatDeny: hookSpecificDeny,
};

// Gemini BeforeTool: write_file and replace carry file_path; run_shell_command carries command. The argument names
// are not on the reference page, so every known path key is read.
const geminiAdapter: ToolAdapter = {
  id: 'gemini',
  parse(event): ParsedEvent {
    const name = asString(event.tool_name) ?? '';
    const input = toolInput(event);
    return {
      cwd: eventCwd(event),
      writePaths: GEMINI_WRITE_TOOLS.includes(name) ? pathsOf(input) : [],
      commands: name === 'run_shell_command' ? commandOf(input) : [],
    };
  },
  formatDeny: (reason) => JSON.stringify({ decision: 'deny', reason }),
};

const ADAPTERS: Readonly<Record<ToolId, ToolAdapter>> = {
  claude: claudeAdapter,
  codex: codexAdapter,
  gemini: geminiAdapter,
};

export function adapterFor(toolName: string | undefined): ToolAdapter | undefined {
  return toolName !== undefined && Object.hasOwn(ADAPTERS, toolName) ? ADAPTERS[toolName as ToolId] : undefined;
}

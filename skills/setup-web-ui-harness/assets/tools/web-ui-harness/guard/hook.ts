import { resolve } from 'node:path';

import { adapterFor } from './adapters.ts';
import { decide } from './decide.ts';
import { BROKEN_INPUT_MESSAGE, EXIT_ALLOW, EXIT_BLOCK, UNKNOWN_TOOL_MESSAGE } from './guard.constants.ts';
import { asRecord, installedProjectRoot } from './guard.utils.ts';

function optionValue(argv: readonly string[], name: string): string | undefined {
  const at = argv.indexOf(name);
  return at >= 0 ? argv[at + 1] : undefined;
}

async function readStdin(): Promise<string> {
  const chunks: Buffer[] = [];
  for await (const chunk of process.stdin) chunks.push(chunk as Buffer);
  return Buffer.concat(chunks).toString('utf8');
}

function failClosed(message: string): number {
  process.stderr.write(`${message}\n`);
  return EXIT_BLOCK;
}

// Hook entry: `hook.mjs --tool <claude|codex|gemini> [--root <project folder>]`, event JSON on stdin.
// A block is a deny reply on stdout with exit 0. Input it cannot read, or an unknown --tool, blocks with exit 2.
// The project root is --root, else the folder the hook is installed under, else the event's cwd. The event's cwd
// alone is not enough: a tool that moved into a sub-folder would see every protected path as outside the root.
export async function run(argv: string[]): Promise<number> {
  const adapter = adapterFor(optionValue(argv, '--tool'));
  if (!adapter) return failClosed(UNKNOWN_TOOL_MESSAGE);

  let event: Readonly<Record<string, unknown>> | undefined;
  try {
    event = asRecord(JSON.parse(await readStdin()));
  } catch {
    return failClosed(BROKEN_INPUT_MESSAGE);
  }
  if (!event) return failClosed(BROKEN_INPUT_MESSAGE);

  const parsed = adapter.parse(event);
  const root = resolve(optionValue(argv, '--root') ?? installedProjectRoot(import.meta.url) ?? parsed.cwd ?? process.cwd());
  const verdict = decide(parsed, root);
  if (verdict) process.stdout.write(`${adapter.formatDeny(verdict.reason)}\n`);
  return EXIT_ALLOW;
}

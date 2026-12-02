import { judgeCommand } from './command-judge.ts';
import { PATH_BLOCK_MESSAGE } from './guard.constants.ts';
import type { ParsedEvent, Verdict } from './guard.types.ts';
import { isProtectedPath } from './protected-path.ts';

// The block decision for one parsed event, or null when the call may go on.
export function decide(parsed: ParsedEvent, root: string): Verdict | null {
  const cwd = parsed.cwd ?? root;
  const pathHit = parsed.writePaths.find((candidate) => isProtectedPath(candidate, cwd, root));
  if (pathHit !== undefined) return { reason: PATH_BLOCK_MESSAGE(pathHit) };
  for (const command of parsed.commands) {
    const verdict = judgeCommand(command, cwd, root);
    if (verdict) return verdict;
  }
  return null;
}

#!/usr/bin/env node
// Hook entry for the AI tools. It checks the Node version before importing any TypeScript source (D-021).
import { checkNodeVersion } from '../cli/node-gate.utils.mjs';

const problem = checkNodeVersion(process.versions.node);
if (problem) {
  // Exit 2 blocks the call; a hook that cannot run must not leave the protection open (CHECK-03).
  process.stderr.write(`${problem}\n`);
  process.exit(2);
}

const { run } = await import('./hook.ts');
process.exitCode = await run(process.argv.slice(2));

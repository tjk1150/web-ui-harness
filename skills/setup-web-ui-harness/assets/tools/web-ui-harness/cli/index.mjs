#!/usr/bin/env node
// Engine entry. It checks the Node version before importing any TypeScript source (D-021).
import { checkNodeVersion } from './node-gate.utils.mjs';

const problem = checkNodeVersion(process.versions.node);
if (problem) {
  process.stderr.write(`${problem}\n`);
  process.exit(1);
}

const { main } = await import('./main.ts');
process.exitCode = await main(process.argv.slice(2));

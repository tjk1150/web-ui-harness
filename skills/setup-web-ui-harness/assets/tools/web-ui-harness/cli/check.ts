import { resolve } from 'node:path';
import { parseArgs } from 'node:util';

import { runCheck } from '../check/check.project.ts';
import type { BrowserName } from '../browser/browser.types.ts';
import { chooseBrowser, isEgoAvailable } from '../browser/select.utils.ts';
import { FormatError } from '../core/format.utils.ts';
import { formatReport } from '../report/report.utils.ts';
import { EXIT_FAILED, EXIT_USAGE, USAGE_CHECK } from './cli.constants.ts';

const USAGE = `${USAGE_CHECK}\n`;

// check [root]: hash, contract, static, render and behavior checks in the fixed order; prints one lint-like report (CHECK-03).
export async function run(args: string[]): Promise<number> {
  let parsed;
  let browser: BrowserName;
  let why: string;
  try {
    parsed = parseArgs({ args, allowPositionals: true, options: { browser: { type: 'string' } } });
    ({ name: browser, why } = chooseBrowser(parsed.values.browser, process.env, isEgoAvailable));
  } catch (error) {
    process.stderr.write(`${(error as Error).message}\n${USAGE}`);
    return EXIT_USAGE;
  }
  const projectRoot = resolve(parsed.positionals[0] ?? process.cwd());
  try {
    const result = await runCheck({ projectRoot, browser });
    process.stdout.write(`프로젝트: ${projectRoot}\n브라우저: ${browser} (${why})\n\n${formatReport(result.findings, result.stages)}`);
    return result.exitCode;
  } catch (error) {
    const message = error instanceof FormatError ? error.message : `검사를 끝내지 못했습니다: ${(error as Error).message}`;
    process.stderr.write(`${message}\n`);
    return EXIT_FAILED;
  }
}

import { createInterface } from 'node:readline/promises';
import { fileURLToPath } from 'node:url';

import { runApprove } from '../approve/approve.session.ts';
import type { ApproveIo } from '../approve/approve.types.ts';
import type { BrowserPort } from '../browser/browser.types.ts';
import { chooseBrowser, isEgoAvailable, openBrowser } from '../browser/select.utils.ts';
import { createBrowserCalc } from '../contract/calc.ts';
import type { CalcEvaluator } from '../contract/contract.types.ts';
import { loadReferenceBundle } from '../reference/reference.utils.ts';

const REFERENCE_DIR = fileURLToPath(new URL('../reference/ariakit', import.meta.url));

// Both ends must be a terminal. Piped input or output is how a tool's shell would feed answers in (CHECK-03).
function isTerminal(): boolean {
  return process.stdin.isTTY === true && process.stdout.isTTY === true;
}

function terminalIo(): ApproveIo & { close(): void } {
  const lines = createInterface({ input: process.stdin, output: process.stdout });
  return {
    write: (text) => process.stdout.write(text),
    error: (text) => process.stderr.write(text),
    ask: (question) => lines.question(question),
    close: () => lines.close(),
  };
}

// The browser opens only when a calculation needs it.
function lazyEvaluator(): { evaluate: CalcEvaluator; close(): Promise<void> } {
  let browser: BrowserPort | undefined;
  let calc: CalcEvaluator | undefined;
  return {
    evaluate: async (requests) => {
      if (!calc) {
        browser = await openBrowser(chooseBrowser(undefined, process.env, isEgoAvailable).name);
        calc = createBrowserCalc(browser);
      }
      return calc(requests);
    },
    close: async () => {
      await browser?.close();
    },
  };
}

// approve: a person approves the proposed baseline in their own terminal (BASE-02, CHECK-03).
export async function run(): Promise<number> {
  const io = terminalIo();
  const calc = lazyEvaluator();
  try {
    return await runApprove({
      projectRoot: process.cwd(),
      io,
      isInteractive: isTerminal,
      evaluate: calc.evaluate,
      reference: loadReferenceBundle(REFERENCE_DIR),
      now: () => new Date(),
    });
  } finally {
    io.close();
    await calc.close();
  }
}

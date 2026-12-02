import { spawn } from 'node:child_process';

import { EGO_COMMAND, EGO_PAGE_LABEL, EGO_RESULT_MARKER, EGO_TASK_SPACE_PREFIX } from './browser.constants.ts';
import type { BrowserPort, PageFunction } from './browser.types.ts';

function runEgoScript(script: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const child = spawn(EGO_COMMAND, ['nodejs'], { stdio: ['pipe', 'pipe', 'pipe'] });
    let stdout = '';
    let stderr = '';
    child.stdout.on('data', (chunk) => { stdout += chunk; });
    child.stderr.on('data', (chunk) => { stderr += chunk; });
    child.on('error', reject);
    child.on('close', (code) => {
      // When its stdout is a pipe, ego-browser 2.2 prints the script's console output on stderr, so read both.
      if (code === 0) resolve(`${stdout}\n${stderr}`);
      else reject(new Error(`${EGO_COMMAND} nodejs 가 ${code} 로 끝났습니다.\n${stderr || stdout}`));
    });
    child.stdin.end(script);
  });
}

function readResult(stdout: string): unknown {
  const line = stdout.split('\n').find((item) => item.startsWith(EGO_RESULT_MARKER));
  if (line === undefined) throw new Error(`ego-browser 결과 줄이 없습니다.\n${stdout}`);
  const text = line.slice(EGO_RESULT_MARKER.length);
  return text === '' ? undefined : JSON.parse(text);
}

// ego-browser (D-026, local default). Every call is one `ego-browser nodejs` script, using only the TaskSpace,
// Page, keyboard and evaluate APIs that `ego-browser skill` documents. The task space keeps the tab between calls.
export class EgoBrowser implements BrowserPort {
  readonly name = 'ego' as const;
  private readonly spaceName: string;

  private constructor(spaceName: string) {
    this.spaceName = spaceName;
  }

  static async open(): Promise<EgoBrowser> {
    const browser = new EgoBrowser(`${EGO_TASK_SPACE_PREFIX}-${process.pid}-${Date.now()}`);
    await browser.run('null');
    return browser;
  }

  // Runs one page step. `expression` is JavaScript evaluated in the script with `task` and `page` in scope.
  private async run(expression: string): Promise<unknown> {
    const script = [
      `const task = await taskSpace(${JSON.stringify(this.spaceName)});`,
      `const page = task.page(${JSON.stringify(EGO_PAGE_LABEL)});`,
      `const result = await (async () => ${expression})();`,
      `console.log(${JSON.stringify(EGO_RESULT_MARKER)} + (result === undefined ? '' : JSON.stringify(result)));`,
    ].join('\n');
    return readResult(await runEgoScript(script));
  }

  async goto(url: string): Promise<void> {
    await this.run(`(await page.goto(${JSON.stringify(url)}), await page.waitForLoadState('load'), null)`);
  }

  async evaluate<Arg, Result>(fn: PageFunction<Arg, Result>, arg: Arg): Promise<Result> {
    return (await this.run(`await page.evaluate(${fn.toString()}, ${JSON.stringify(arg ?? null)})`)) as Result;
  }

  async press(key: string): Promise<void> {
    await this.run(`(await page.keyboard.press(${JSON.stringify(key)}), null)`);
  }

  async focus(selector: string): Promise<void> {
    await this.run(`(await page.focus(${JSON.stringify(selector)}), null)`);
  }

  async click(selector: string): Promise<void> {
    await this.run(`(await page.click(${JSON.stringify(selector)}), null)`);
  }

  async close(): Promise<void> {
    await this.run(`(await task.finish({ keep: [] }), null)`);
  }
}

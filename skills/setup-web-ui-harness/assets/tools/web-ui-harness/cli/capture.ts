import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { parseArgs } from 'node:util';

import { chooseBrowser, isEgoAvailable, openBrowser } from '../browser/select.utils.ts';
import { CAPTURE_DIR } from '../capture/capture.constants.ts';
import { captureDesign } from '../capture/capture.ts';
import { captureFileName } from '../capture/capture.utils.ts';
import { EXIT_FAILED, EXIT_OK, EXIT_USAGE } from './cli.constants.ts';

const USAGE = 'capture <시안 주소> [--browser ego|playwright] [--screen <선택자>] [--out <파일>]\n';

// capture <url>: measures a design page and writes ui-harness/capture/<name>.json (BASE-01).
export async function run(args: string[]): Promise<number> {
  let parsed;
  try {
    parsed = parseArgs({
      args,
      allowPositionals: true,
      options: { browser: { type: 'string' }, screen: { type: 'string' }, out: { type: 'string' } },
    });
  } catch (error) {
    process.stderr.write(`${(error as Error).message}\n${USAGE}`);
    return EXIT_USAGE;
  }
  const url = parsed.positionals[0];
  if (url === undefined) {
    process.stderr.write(`시안 주소가 없습니다.\n${USAGE}`);
    return EXIT_USAGE;
  }
  let choice;
  try {
    choice = chooseBrowser(parsed.values.browser, process.env, isEgoAvailable);
  } catch (error) {
    process.stderr.write(`${(error as Error).message}\n${USAGE}`);
    return EXIT_USAGE;
  }
  let browser;
  try {
    browser = await openBrowser(choice.name);
  } catch (error) {
    process.stderr.write(`${choice.name} 브라우저를 열 수 없습니다: ${(error as Error).message.split('\n')[0]}\n`);
    return EXIT_FAILED;
  }
  try {
    const result = await captureDesign(browser, url, { screenSelector: parsed.values.screen });
    const out = parsed.values.out ?? join(CAPTURE_DIR, captureFileName(url));
    mkdirSync(dirname(out), { recursive: true });
    writeFileSync(out, `${JSON.stringify(result, null, 2)}\n`);
    process.stdout.write(
      [
        `브라우저: ${choice.name} (${choice.why})`,
        `화면 영역: ${result.screen.selector} (${result.screen.source === 'argument' ? '명령 인자' : '후보 1순위, 승인 필요'})`,
        `잰 요소 ${result.elements.length}개, 잴 수 없음 ${result.unmeasurable.length}개, 토큰 ${result.tokens.length}개`,
        result.status === 'unmeasurable' ? '화면이 그림뿐이라 값을 잴 수 없습니다(BASE-01)' : '',
        `기록: ${out}`,
        '',
      ].filter((line, index, lines) => line !== '' || index === lines.length - 1).join('\n'),
    );
    return EXIT_OK;
  } catch (error) {
    process.stderr.write(`${(error as Error).message}\n`);
    return EXIT_FAILED;
  } finally {
    await browser.close();
  }
}

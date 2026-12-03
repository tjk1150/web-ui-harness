import { rmSync } from 'node:fs';
import { join } from 'node:path';
import { parseArgs } from 'node:util';

import { chooseBrowser, isEgoAvailable, openBrowser } from '../browser/select.utils.ts';
import { CAPTURE_DIR } from '../capture/capture.constants.ts';
import { captureDesign } from '../capture/capture.ts';
import { applyAllOrNothing, leftoverTemps, previousStateRecords, staleStateRecords, stateRecordFile } from '../capture/capture-files.utils.ts';
import { captureFileName } from '../capture/capture.utils.ts';
import type { CaptureResult, DefaultCaptureRecord } from '../capture/capture.types.ts';
import type { DesignState } from '../config/config.types.ts';
import { configStatesFor } from '../config/config.utils.ts';
import { EXIT_FAILED, EXIT_OK, EXIT_USAGE, USAGE_CAPTURE } from './cli.constants.ts';

const USAGE = `${USAGE_CAPTURE}\n`;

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
  const states = configStatesFor(url, process.cwd());
  if (!states.ok) {
    process.stderr.write(`${states.message}\n`);
    return EXIT_FAILED;
  }
  let browser;
  try {
    browser = await openBrowser(choice.name);
  } catch (error) {
    process.stderr.write(`${choice.name} 브라우저를 열 수 없습니다: ${(error as Error).message.split('\n')[0]}\n`);
    return EXIT_FAILED;
  }
  try {
    const out = parsed.values.out ?? join(CAPTURE_DIR, captureFileName(url));
    // The page as it loads, then each state of the config, each in its own file (BASE-01).
    const runs: (DesignState | undefined)[] = [undefined, ...states.states];
    process.stdout.write(`브라우저: ${choice.name} (${choice.why})\n`);
    // Measuring another page on purpose is allowed, so this is a warning and the command still succeeds (D-038).
    if (states.skipped) {
      process.stderr.write(
        `경고: 설정의 시안 상태 ${states.skipped.count}개는 설정의 시안 주소(${states.skipped.configUrl})에만 씁니다. 이 주소는 기본 상태만 잽니다\n`,
      );
    }
    // Every run is measured before any file is written, so a failing state leaves no partial set of records.
    const results: { result: CaptureResult; file: string }[] = [];
    for (const state of runs) {
      const result = await captureDesign(browser, url, { screenSelector: parsed.values.screen, state, waitMs: states.waitMs });
      results.push({ result, file: state ? stateRecordFile(out, state.name) : out });
    }
    const stateNames = states.states.map((state) => state.name);
    const earlierStates = previousStateRecords(out, url);
    // Records of states no longer in the config would let old values pass as evidence (D-041). Only a config for this
    // url says which states exist, so without one nothing is removed and the page record keeps the earlier list.
    const stale = states.matched ? staleStateRecords(out, url, stateNames) : [];
    const stateRecords = states.matched ? stateNames : earlierStates;
    applyAllOrNothing({
      writes: results.map(({ result, file }) => {
        const record: CaptureResult | DefaultCaptureRecord = result.state === null ? { ...result, stateRecords } : result;
        return { file, text: `${JSON.stringify(record, null, 2)}\n` };
      }),
      removals: stale,
    });
    for (const { result, file } of results) process.stdout.write(summary(result, file));
    for (const file of stale) process.stdout.write(`설정에 없는 상태의 옛 기록을 지웠습니다: ${file}\n`);
    // A run that died before replacing its records leaves <record>.tmp-<pid> files beside them (BASE-01).
    const recordFiles = [out, ...[...new Set([...stateNames, ...earlierStates])].map((name) => stateRecordFile(out, name))];
    for (const temp of leftoverTemps(recordFiles)) {
      rmSync(temp, { force: true });
      process.stdout.write(`지난 실행이 남긴 임시 파일을 지웠습니다: ${temp}\n`);
    }
    return EXIT_OK;
  } catch (error) {
    process.stderr.write(`${(error as Error).message}\n`);
    return EXIT_FAILED;
  } finally {
    await browser.close();
  }
}

function summary(result: CaptureResult, file: string): string {
  return [
    `상태: ${result.state ?? '기본'}`,
    `화면 영역: ${result.screen.selector} (${result.screen.source === 'argument' ? '명령 인자' : '후보 1순위, 승인 필요'})`,
    `잰 요소 ${result.elements.length}개, 잴 수 없음 ${result.unmeasurable.length}개, 토큰 ${result.tokens.length}개`,
    `버튼 후보 ${result.elements.filter((element) => element.buttonSignals.length > 0).length}개, 글자 조합 ${result.textStyles.length}가지`,
    result.status === 'unmeasurable' ? '화면이 그림뿐이라 값을 잴 수 없습니다(BASE-01)' : '',
    ...result.warnings.map((warning) => `경고: ${warning}`),
    `기록: ${file}`,
    '',
  ].filter((line, index, lines) => line !== '' || index === lines.length - 1).join('\n');
}

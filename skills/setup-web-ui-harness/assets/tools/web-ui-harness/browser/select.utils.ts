import { spawnSync } from 'node:child_process';

import { BROWSER_NAMES, EGO_COMMAND } from './browser.constants.ts';
import type { BrowserChoice, BrowserName, BrowserPort } from './browser.types.ts';

// ego-browser ships with Ego Lite, so the command answering its version means Ego Lite is installed.
export function isEgoAvailable(): boolean {
  const result = spawnSync(EGO_COMMAND, ['--version'], { encoding: 'utf8' });
  return result.status === 0;
}

// D-026: an explicit choice wins; CI uses Playwright; locally ego-browser is the default when it is installed.
export function chooseBrowser(requested: string | undefined, env: NodeJS.ProcessEnv, egoAvailable: () => boolean): BrowserChoice {
  if (requested !== undefined) {
    if (!BROWSER_NAMES.includes(requested as BrowserName)) throw new Error(`브라우저는 ${BROWSER_NAMES.join(', ')} 가운데 하나입니다: ${requested}`);
    return { name: requested as BrowserName, why: '명령 인자로 골랐습니다' };
  }
  if (env.CI) return { name: 'playwright', why: 'CI 에서는 Playwright 를 씁니다' };
  if (egoAvailable()) return { name: 'ego', why: '로컬에 ego-browser 가 있습니다' };
  return { name: 'playwright', why: 'ego-browser 가 없어 Playwright 를 씁니다' };
}

export async function openBrowser(name: BrowserName): Promise<BrowserPort> {
  if (name === 'ego') return (await import('./ego.ts')).EgoBrowser.open();
  return (await import('./playwright.ts')).PlaywrightBrowser.open();
}

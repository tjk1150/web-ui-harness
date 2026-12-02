import { chromium, type Browser, type Page } from 'playwright';

import { VIEWPORT } from './browser.constants.ts';
import type { BrowserPort, PageFunction } from './browser.types.ts';

// Playwright Chromium. Used in CI and where Ego Lite is not installed (D-026).
export class PlaywrightBrowser implements BrowserPort {
  readonly name = 'playwright' as const;
  private readonly browser: Browser;
  private readonly page: Page;

  private constructor(browser: Browser, page: Page) {
    this.browser = browser;
    this.page = page;
  }

  static async open(): Promise<PlaywrightBrowser> {
    const browser = await chromium.launch();
    const page = await browser.newPage({ viewport: VIEWPORT });
    return new PlaywrightBrowser(browser, page);
  }

  async goto(url: string): Promise<void> {
    await this.page.goto(url, { waitUntil: 'load' });
  }

  async evaluate<Arg, Result>(fn: PageFunction<Arg, Result>, arg: Arg): Promise<Result> {
    // Playwright types the argument as "unboxed" because it may hold element handles. Engine arguments are plain
    // JSON values, which Playwright passes unchanged, so the function can take them as they are.
    return this.page.evaluate<Result, unknown>(fn as (arg: unknown) => Result | Promise<Result>, arg);
  }

  async press(key: string): Promise<void> {
    await this.page.keyboard.press(key);
  }

  async focus(selector: string): Promise<void> {
    await this.page.focus(selector);
  }

  async click(selector: string): Promise<void> {
    await this.page.click(selector);
  }

  async close(): Promise<void> {
    await this.browser.close();
  }
}

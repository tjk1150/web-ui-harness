// The only browser surface the engine uses (D-026). Adapters translate it to ego-browser or Playwright.
export type BrowserName = 'ego' | 'playwright';

// A function that runs inside the page. It must not use variables from the surrounding module;
// everything it needs comes through its one JSON argument.
export type PageFunction<Arg, Result> = (arg: Arg) => Result | Promise<Result>;

export interface BrowserPort {
  readonly name: BrowserName;
  goto(url: string): Promise<void>;
  evaluate<Arg, Result>(fn: PageFunction<Arg, Result>, arg: Arg): Promise<Result>;
  press(key: string): Promise<void>;
  focus(selector: string): Promise<void>;
  click(selector: string): Promise<void>;
  close(): Promise<void>;
}

export interface BrowserChoice {
  name: BrowserName;
  why: string;
}

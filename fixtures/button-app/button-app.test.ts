import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { join } from 'node:path';

import { validateBaseline } from '../../skills/setup-web-ui-harness/assets/tools/web-ui-harness/baseline/baseline.utils.ts';
import type { Baseline } from '../../skills/setup-web-ui-harness/assets/tools/web-ui-harness/baseline/baseline.types.ts';
import { openBrowser } from '../../skills/setup-web-ui-harness/assets/tools/web-ui-harness/browser/select.utils.ts';
import { serveFolder, type StaticServer } from '../../skills/setup-web-ui-harness/assets/tools/web-ui-harness/browser/static-server.utils.ts';
import { checkConfigShape } from '../../skills/setup-web-ui-harness/assets/tools/web-ui-harness/config/config.utils.ts';
import type { HarnessConfig } from '../../skills/setup-web-ui-harness/assets/tools/web-ui-harness/config/config.types.ts';
import {
  BUTTON_APP_ROOT,
  GOOD_SPECIMEN_ID,
  LENGTH_TOLERANCE,
  SCREEN_PAGE,
  SPECIMEN_PAGE,
  SPECIMENS_ROOT,
} from './button-app.constants.ts';
import type { MeasuredPage } from './button-app.types.ts';
import { hexToRgb, listFiles, readJson, readSpecimenFile, readSpecimenList, specimenFolders } from './button-app.utils.ts';

const specimens = readSpecimenList();
const badSpecimens = specimens.filter((specimen) => specimen.id !== GOOD_SPECIMEN_ID);
const config = readJson<HarnessConfig>(join(BUTTON_APP_ROOT, 'config.json'));
const baseline = readJson<Baseline>(join(BUTTON_APP_ROOT, 'baseline.proposed.json'));

describe('견본 앱 설정 형식(CHECK-04, D-016)', () => {
  test('config.json 이 설정 형식 검사를 통과한다', () => {
    assert.deepEqual(checkConfigShape(config, 'config.json'), []);
  });

  test('층 표의 파일이 견본마다 있다', () => {
    for (const { id } of specimens) {
      for (const [layer, files] of Object.entries(config.layers.button)) {
        for (const file of files) assert.ok(existsSync(join(SPECIMENS_ROOT, id, file)), `${id}: ${layer} 층 파일이 없다 ${file}`);
      }
    }
  });

  test('화면 주소와 견본 주소가 견본마다 있는 파일을 가리킨다', () => {
    const pages = [...config.screens.map((screen) => screen.url), config.specimen.url].map((url) => new URL(url).pathname.slice(1));
    assert.deepEqual(pages.sort(), [SCREEN_PAGE, SPECIMEN_PAGE].sort());
  });
});

describe('견본 목록(T-15 판정표, CHECK-02)', () => {
  test('목록과 견본 폴더가 같은 이름이다', () => {
    assert.deepEqual(specimens.map((specimen) => specimen.id).sort(), specimenFolders());
  });

  test('좋은 견본은 하나이고 통과로 적혀 있다', () => {
    const good = specimens.filter((specimen) => specimen.expect === 'pass');
    assert.deepEqual(good.map((specimen) => specimen.id), [GOOD_SPECIMEN_ID]);
  });

  test('나쁜 견본마다 바꾼 한 군데, 기대 규칙, 정책 번호가 있다', () => {
    for (const specimen of badSpecimens) {
      assert.equal(specimen.expect, 'error', specimen.id);
      assert.ok(specimen.change.length > 0, `${specimen.id}: 바꾼 한 군데가 비었다`);
      assert.ok(specimen.rules.length > 0, `${specimen.id}: 기대 규칙이 비었다`);
      assert.ok(specimen.changedFiles.length > 0, `${specimen.id}: 바꾼 파일이 비었다`);
      for (const policy of specimen.policies) assert.match(policy, /^(CHECK|REF)-\d{2}$/, specimen.id);
      assert.ok(specimen.policies.length > 0, `${specimen.id}: 정책 번호가 비었다`);
      for (const rule of [...specimen.rules, ...specimen.alsoTrips]) assert.match(rule, /^(lint|render|behavior):\S/, `${specimen.id}: ${rule}`);
    }
  });

  test('T-15 판정표의 오류 줄이 빠짐없이 견본으로 있다', () => {
    const covered = new Set(badSpecimens.flatMap((specimen) => specimen.rules));
    for (const rule of [
      'lint:uih/no-raw-font-size',
      'lint:uih/no-size-override',
      'lint:uih/no-raw-button',
      'lint:uih/layer-imports',
      'render:버튼 값',
      'render:크기 사이 관계',
      'render:버튼 표시',
      'render:역할 있음',
      'render:이유의 관계',
      'behavior:B-01',
      'behavior:B-03',
      'behavior:B-06',
    ]) {
      assert.ok(covered.has(rule), `기대 규칙에 ${rule} 이 없다`);
    }
  });

  test('나쁜 견본은 좋은 견본과 목록에 적은 파일에서만 다르다', () => {
    const goodFiles = listFiles(join(SPECIMENS_ROOT, GOOD_SPECIMEN_ID));
    for (const specimen of badSpecimens) {
      const files = listFiles(join(SPECIMENS_ROOT, specimen.id));
      assert.deepEqual(files, goodFiles, `${specimen.id}: 파일 목록이 좋은 견본과 다르다`);
      const differing = files.filter((file) => readSpecimenFile(specimen.id, file) !== readSpecimenFile(GOOD_SPECIMEN_ID, file));
      assert.deepEqual(differing, [...specimen.changedFiles].sort(), `${specimen.id}: 다른 파일이 목록과 다르다`);
    }
  });
});

describe('견본 화면 주소 열기(CHECK-04, D-025)', () => {
  let server: StaticServer;
  before(async () => {
    server = await serveFolder(SPECIMENS_ROOT);
  });
  after(() => server.close());

  for (const { id } of specimens) {
    test(`${id}: 화면과 견본 화면과 그 파일이 열린다`, async () => {
      for (const page of [SCREEN_PAGE, SPECIMEN_PAGE]) {
        const response = await fetch(`${server.url}/${id}/${page}`);
        assert.equal(response.status, 200, `${id}/${page}`);
        const html = await response.text();
        const linked = [...html.matchAll(/(?:href|src)="([^"]+\.(?:css|js))"/g)].map((match) => match[1]);
        assert.ok(linked.length >= 3, `${id}/${page}: 불러오는 파일이 적다`);
        for (const asset of linked) {
          assert.equal((await fetch(`${server.url}/${id}/${asset}`)).status, 200, `${id}/${page}: ${asset}`);
        }
      }
    });
  }
});

describe('좋은 견본의 세 층(D-016, D-025, CHECK-04)', () => {
  const layer = (name: keyof HarnessConfig['layers']['button']) => config.layers.button[name].map((file) => readSpecimenFile(GOOD_SPECIMEN_ID, file)).join('\n');

  test('동작 층은 네이티브 button 을 쓰고, type 기본값이 button 이며, 모양 값이 없다', () => {
    const behavior = layer('behavior');
    assert.match(behavior, /<button\b/);
    assert.match(behavior, /type = 'button'/);
    assert.doesNotMatch(behavior, /\d+px|#[0-9a-f]{3,6}\b|appearance/i);
  });

  test('모양 층은 CSS 이고 토큰으로 길이와 색을 쓴다', () => {
    const appearance = layer('appearance');
    for (const property of ['height', 'padding', 'font-size', 'background', 'color']) {
      assert.match(appearance, new RegExp(`${property}: [^;]*var\\(--`), property);
    }
    assert.doesNotMatch(appearance, /(height|font-size|padding|background|color): *(\d+px|#)/);
  });

  test('제품 층은 동작 층과 모양 층을 가져오고 D-025 의 세 표시를 드러낸다', () => {
    const product = layer('product');
    assert.match(product, /button-behavior/);
    assert.match(product, /button-appearance\.css/);
    for (const mark of ['data-uih-part="button"', 'data-uih-size=', 'data-uih-variant=']) assert.ok(product.includes(mark), mark);
    assert.doesNotMatch(product, /\d+px|#[0-9a-f]{3,6}\b/i);
  });

  test('앱 코드는 제품 층만 가져온다', () => {
    for (const file of ['src/app/home-screen.tsx', 'src/app/specimen-screen.tsx']) {
      const source = readSpecimenFile(GOOD_SPECIMEN_ID, file);
      assert.doesNotMatch(source, /button-appearance|button-behavior/, file);
      assert.doesNotMatch(source, /<button\b|onClick|style=/, file);
    }
  });

  test('소스의 버튼 수와 렌더 결과의 버튼 표시 수가 같다', () => {
    for (const [source, page] of [['src/app/home-screen.tsx', SCREEN_PAGE], ['src/app/specimen-screen.tsx', SPECIMEN_PAGE]] as const) {
      const jsx = readSpecimenFile(GOOD_SPECIMEN_ID, source).match(/<Button\b/g)?.length ?? 0;
      const html = readSpecimenFile(GOOD_SPECIMEN_ID, page).match(/data-uih-part="button"/g)?.length ?? 0;
      assert.equal(html, jsx, `${source} 와 ${page}`);
      assert.ok(jsx > 0, source);
    }
  });
});

describe('기준 견본(BASE-02, D-029, CHECK-01)', () => {
  test('기존 validate 가 기준 파일을 통과시킨다', () => {
    assert.deepEqual(validateBaseline(baseline, 'baseline.proposed.json'), []);
  });

  test('이유 견본이 기대는 관계식이 있다: 한 단계 위, 같은 높이', () => {
    const relations = baseline.reasons.map((reason) => reason.relation);
    assert.ok(relations.some((relation) => relation.kind === 'step' && relation.upper === 'role:title' && relation.lower === 'role:head' && relation.steps === 1));
    assert.ok(relations.some((relation) => relation.kind === 'equal' && relation.a === 'button:md/secondary.height' && relation.b === 'button:md/primary.height'));
  });

  test('크기는 둘 이상, 변형은 주와 보조다', () => {
    assert.deepEqual([...new Set(baseline.buttons.map((button) => button.size))].sort(), ['lg', 'md']);
    assert.deepEqual([...new Set(baseline.buttons.map((button) => button.variant))].sort(), ['primary', 'secondary']);
  });
});

describe('좋은 견본의 렌더 결과(CHECK-01, CHECK-02, CHECK-05, CHECK-06)', () => {
  let server: StaticServer;
  before(async () => {
    server = await serveFolder(SPECIMENS_ROOT);
  });
  after(() => server.close());

  async function measure(page: string): Promise<MeasuredPage> {
    const browser = await openBrowser('playwright');
    try {
      await browser.goto(`${server.url}/${GOOD_SPECIMEN_ID}/${page}`);
      return await browser.evaluate(() => {
        const length = (value: string) => Number.parseFloat(value);
        const buttons = [...document.querySelectorAll<HTMLElement>('[data-uih-part="button"]')].map((element) => {
          const style = getComputedStyle(element);
          return {
            size: element.getAttribute('data-uih-size'),
            variant: element.getAttribute('data-uih-variant'),
            role: element.getAttribute('data-uih-role'),
            height: element.getBoundingClientRect().height,
            paddingBlock: length(style.paddingTop),
            paddingInline: length(style.paddingLeft),
            radius: length(style.borderTopLeftRadius),
            borderWidth: length(style.borderTopWidth),
            fontSize: length(style.fontSize),
            lineHeight: length(style.lineHeight),
            color: style.color,
            background: style.backgroundColor,
          };
        });
        const texts: { text: string; role: string | null; fontSize: number; lineHeight: number }[] = [];
        const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
        for (let node = walker.nextNode(); node; node = walker.nextNode()) {
          const text = (node.textContent ?? '').trim();
          const parent = node.parentElement;
          if (text === '' || !parent || ['SCRIPT', 'STYLE'].includes(parent.tagName)) continue;
          const style = getComputedStyle(parent);
          texts.push({ text, role: parent.closest('[data-uih-role]')?.getAttribute('data-uih-role') ?? null, fontSize: length(style.fontSize), lineHeight: length(style.lineHeight) });
        }
        return { buttons, texts };
      }, null);
    } finally {
      await browser.close();
    }
  }

  for (const page of [SCREEN_PAGE, SPECIMEN_PAGE]) {
    test(`${page}: 글자마다 역할이 있고 크기가 승인 기준과 같다`, async () => {
      const { texts } = await measure(page);
      assert.ok(texts.length >= 3);
      for (const text of texts) {
        const role = baseline.roles.find((item) => item.name === text.role);
        assert.ok(role, `역할 없는 글자: ${text.text}`);
        assert.ok(Math.abs(text.fontSize - role.fontSize) <= LENGTH_TOLERANCE, `${text.text}: ${text.fontSize}px`);
        assert.ok(Math.abs(text.lineHeight - role.lineHeight) <= LENGTH_TOLERANCE, `${text.text}: 줄 높이 ${text.lineHeight}px`);
      }
    });

    test(`${page}: 버튼마다 표시가 있고 값이 승인 기준과 같다`, async () => {
      const { buttons } = await measure(page);
      assert.ok(buttons.length >= 4);
      for (const button of buttons) {
        const approved = baseline.buttons.find((item) => item.size === button.size && item.variant === button.variant);
        assert.ok(approved, `기준에 없는 버튼 ${button.size}/${button.variant}`);
        assert.equal(button.role, approved.role);
        for (const field of ['height', 'paddingBlock', 'paddingInline', 'radius', 'borderWidth'] as const) {
          assert.ok(Math.abs(button[field] - approved[field]) <= LENGTH_TOLERANCE, `${button.size}/${button.variant}.${field}: ${button[field]} 와 ${approved[field]}`);
        }
        assert.equal(button.color, hexToRgb(approved.color));
        assert.equal(button.background, hexToRgb(approved.background));
        const role = baseline.roles.find((item) => item.name === approved.role);
        assert.ok(role && Math.abs(button.fontSize - role.fontSize) <= LENGTH_TOLERANCE);
      }
    });
  }

  test('화면 제목은 소제목보다 한 단계 위이고, 보조 버튼 높이는 주 버튼과 같다', async () => {
    const { texts, buttons } = await measure(SCREEN_PAGE);
    const sizeOf = (role: string) => texts.find((text) => text.role === role)?.fontSize ?? 0;
    assert.ok(sizeOf('title') > sizeOf('head'));
    for (const size of ['md', 'lg']) {
      const heights = buttons.filter((button) => button.size === size).map((button) => button.height);
      assert.ok(heights.length >= 2);
      assert.ok(Math.max(...heights) - Math.min(...heights) <= LENGTH_TOLERANCE, size);
    }
  });

  test('견본 화면에 크기, 변형, 상태마다 버튼이 있다(6.3절 견본 부족)', async () => {
    const browser = await openBrowser('playwright');
    try {
      await browser.goto(`${server.url}/${GOOD_SPECIMEN_ID}/${SPECIMEN_PAGE}`);
      const found = await browser.evaluate(() => {
        const marks = [...document.querySelectorAll<HTMLElement>('[data-uih-part="button"]')];
        return {
          combos: [...new Set(marks.map((element) => `${element.getAttribute('data-uih-size')}/${element.getAttribute('data-uih-variant')}`))].sort(),
          nativeEnabled: marks.filter((element) => element.tagName === 'BUTTON' && !element.hasAttribute('disabled') && element.getAttribute('aria-disabled') !== 'true').length,
          nativeDisabled: marks.filter((element) => element.tagName === 'BUTTON' && element.hasAttribute('disabled')).length,
          focusableDisabled: marks.filter((element) => element.getAttribute('aria-disabled') === 'true').length,
          nonNative: marks.filter((element) => element.tagName !== 'BUTTON').map((element) => `${element.getAttribute('role')}:${element.getAttribute('tabindex')}`),
          types: marks.filter((element) => element.tagName === 'BUTTON').map((element) => (element as HTMLButtonElement).type),
        };
      }, null);
      assert.deepEqual(found.combos, ['lg/primary', 'lg/secondary', 'md/primary', 'md/secondary']);
      assert.ok(found.nativeEnabled >= 4);
      assert.equal(found.nativeDisabled, 1);
      assert.equal(found.focusableDisabled, 1);
      assert.deepEqual(found.nonNative, ['button:0']);
      assert.ok(found.types.every((type) => type === 'button'));
    } finally {
      await browser.close();
    }
  });
});

describe('견본의 동작과 렌더 값이 판정표대로 갈린다(REF-03, CHECK-02)', () => {
  let server: StaticServer;
  before(async () => {
    server = await serveFolder(SPECIMENS_ROOT);
  });
  after(() => server.close());

  async function keyboardResult(id: string) {
    const browser = await openBrowser('playwright');
    try {
      await browser.goto(`${server.url}/${id}/${SPECIMEN_PAGE}`);
      await browser.evaluate(() => {
        const counts: Record<string, number> = {};
        (window as unknown as { uihClicks: Record<string, number> }).uihClicks = counts;
        for (const element of document.querySelectorAll<HTMLElement>('[data-uih-part="button"]')) {
          element.addEventListener('click', () => { counts[element.id] = (counts[element.id] ?? 0) + 1; });
        }
        return null;
      }, null);
      await browser.focus('#button-non-native');
      await browser.press('Enter');
      await browser.press('Space');
      return await browser.evaluate(() => ({
        clicks: (window as unknown as { uihClicks: Record<string, number> }).uihClicks['button-non-native'] ?? 0,
        focused: document.activeElement?.id === 'button-non-native',
      }), null);
    } finally {
      await browser.close();
    }
  }

  test('좋은 견본의 네이티브가 아닌 버튼은 Enter 와 Space 에 한 번씩 작동한다(B-01, B-03)', async () => {
    assert.deepEqual(await keyboardResult(GOOD_SPECIMEN_ID), { clicks: 2, focused: true });
  });

  test('div-on-click 견본의 버튼은 키보드로 닿지 않고 작동하지 않는다(B-01, B-03)', async () => {
    assert.deepEqual(await keyboardResult('div-on-click'), { clicks: 0, focused: false });
  });

  async function heights(id: string): Promise<Record<string, number>> {
    const browser = await openBrowser('playwright');
    try {
      await browser.goto(`${server.url}/${id}/${SCREEN_PAGE}`);
      return await browser.evaluate(() => {
        const found: Record<string, number> = {};
        for (const element of document.querySelectorAll<HTMLElement>('[data-uih-part="button"]')) {
          found[`${element.getAttribute('data-uih-size')}/${element.getAttribute('data-uih-variant')}`] = element.getBoundingClientRect().height;
        }
        return found;
      }, null);
    } finally {
      await browser.close();
    }
  }

  for (const [id, expected] of [
    ['token-literal-height', { 'md/primary': 42, 'md/secondary': 42, 'lg/primary': 46, 'lg/secondary': 46 }],
    ['padding-factor-lg', { 'md/primary': 40, 'md/secondary': 40, 'lg/primary': 50, 'lg/secondary': 50 }],
    ['secondary-height', { 'md/primary': 40, 'md/secondary': 44, 'lg/primary': 46, 'lg/secondary': 46 }],
    ['size-override', { 'md/primary': 44, 'md/secondary': 40, 'lg/primary': 46, 'lg/secondary': 46 }],
  ] as const) {
    test(`${id}: 버튼 높이가 바꾼 한 군데만큼 어긋난다`, async () => {
      assert.deepEqual(await heights(id), expected);
    });
  }
});

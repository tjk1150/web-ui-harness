import type { MeasureInput, ScreenMeasurement } from './render.types.ts';

// Runs inside the screen's page through a browser adapter, so it reads nothing from this module and defines its own
// helpers (D-026). The screen is opened again in an iframe of the requested width: media queries follow the frame's
// width, so one page load can be measured at every viewport width of the config.
export async function measureScreenInPage(input: MeasureInput): Promise<ScreenMeasurement> {
  const frame = document.createElement('iframe');
  frame.style.cssText = `position:absolute;left:-99999px;top:0;border:0;width:${input.width}px;height:${input.height}px`;
  document.body.appendChild(frame);
  try {
    await new Promise<void>((resolve, reject) => {
      frame.addEventListener('load', () => resolve(), { once: true });
      frame.addEventListener('error', () => reject(new Error('화면을 볼 너비 창에서 열 수 없습니다')), { once: true });
      frame.src = location.href;
    });
    const view = frame.contentWindow as Window;
    const doc = frame.contentDocument as Document;
    await doc.fonts.ready;

    const ignored = new Set(input.ignoredTags);
    const tagOf = (element: Element) => element.tagName.toLowerCase();
    const px = (value: string) => Math.round(parseFloat(value) * 1000) / 1000;
    const hidden = (element: Element) => {
      const computed = view.getComputedStyle(element);
      return computed.display === 'none' || computed.visibility === 'hidden';
    };

    function cssPath(element: Element): string {
      if (element.id && doc.querySelectorAll(`#${CSS.escape(element.id)}`).length === 1) return `#${CSS.escape(element.id)}`;
      if (element === doc.body) return 'body';
      const parent = element.parentElement;
      if (!parent) return tagOf(element);
      const sameTag = [...parent.children].filter((child) => tagOf(child) === tagOf(element));
      return `${cssPath(parent)} > ${tagOf(element)}:nth-of-type(${sameTag.indexOf(element) + 1})`;
    }

    const verticalSpacing = (computed: CSSStyleDeclaration) =>
      ['paddingTop', 'paddingBottom', 'borderTopWidth', 'borderBottomWidth'].reduce(
        (sum, property) => sum + parseFloat(computed[property as 'paddingTop'] || '0'),
        0,
      );

    // The border-box height in the same CSS px as the computed style. getBoundingClientRect gives the painted height,
    // which transform and zoom shrink or grow while padding and font size stay as declared (CHECK-02, CHECK-06).
    function layoutHeight(element: Element, computed: CSSStyleDeclaration): number {
      // The screen lives in the iframe, so its elements are instances of the frame's HTMLElement.
      if (!(element instanceof (view as Window & typeof globalThis).HTMLElement)) return element.getBoundingClientRect().height;
      if (!computed.height.endsWith('px')) return (element as HTMLElement).offsetHeight;
      return parseFloat(computed.height) + (computed.boxSizing === 'border-box' ? 0 : verticalSpacing(computed));
    }

    // A "normal" line height has no number, so one line of content is measured instead.
    function lineHeightOf(element: Element, computed: CSSStyleDeclaration): number {
      const declared = parseFloat(computed.lineHeight);
      if (Number.isFinite(declared)) return px(computed.lineHeight);
      return Math.round((layoutHeight(element, computed) - verticalSpacing(computed)) * 1000) / 1000;
    }

    const roleOf = (element: Element) => element.closest(`[${input.roleAttribute}]`)?.getAttribute(input.roleAttribute) ?? null;
    const screen = doc.querySelector(input.screenSelector);
    if (!screen) return { found: false, texts: [], buttons: [] };

    const elements = [screen, ...screen.querySelectorAll('*')].filter((element) => !ignored.has(tagOf(element)) && !hidden(element));
    const texts = elements
      .map((element) => ({
        element,
        text: [...element.childNodes]
          .filter((node) => node.nodeType === Node.TEXT_NODE)
          .map((node) => node.textContent ?? '')
          .join(' ')
          .replace(/\s+/g, ' ')
          .trim(),
      }))
      .filter((entry) => entry.text !== '')
      .map(({ element, text }) => {
        const computed = view.getComputedStyle(element);
        return { selector: cssPath(element), text, role: roleOf(element), fontSize: px(computed.fontSize), lineHeight: lineHeightOf(element, computed) };
      });

    const buttons = elements
      .filter((element) => element.matches(input.buttonSelector))
      .map((element) => {
        const computed = view.getComputedStyle(element);
        return {
          selector: cssPath(element),
          text: (element.textContent ?? '').replace(/\s+/g, ' ').trim(),
          part: element.getAttribute(input.partAttribute),
          size: element.getAttribute(input.sizeAttribute),
          variant: element.getAttribute(input.variantAttribute),
          role: roleOf(element),
          height: Math.round(layoutHeight(element, computed) * 1000) / 1000,
          paddingTop: px(computed.paddingTop),
          paddingBottom: px(computed.paddingBottom),
          paddingLeft: px(computed.paddingLeft),
          paddingRight: px(computed.paddingRight),
          radius: px(computed.borderTopLeftRadius),
          borderWidth: px(computed.borderTopWidth),
          fontSize: px(computed.fontSize),
          lineHeight: lineHeightOf(element, computed),
          color: computed.color,
          background: computed.backgroundColor,
          fontFamily: computed.fontFamily,
        };
      });

    return { found: true, texts, buttons };
  } finally {
    frame.remove();
  }
}

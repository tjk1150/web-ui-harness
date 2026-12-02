import type { PageInput, PageInspection } from './capture.types.ts';

// Runs inside the design page through a browser adapter, so it reads nothing from this module: helpers are defined
// inside, and lists come in `input.options`. Both adapters run this same function (D-026).
export function inspectPage(input: PageInput): PageInspection {
  const { options, screenSelector } = input;
  const warnings: string[] = [];
  const ignored = new Set(options.ignoredTags);
  const imageTags = new Set(options.imageTags);

  const tagOf = (element: Element) => element.tagName.toLowerCase();
  const childElements = (element: Element) => [...element.children].filter((child) => !ignored.has(tagOf(child)));

  function cssPath(element: Element): string {
    if (element.id && document.querySelectorAll(`#${CSS.escape(element.id)}`).length === 1) return `#${CSS.escape(element.id)}`;
    if (element === document.body) return 'body';
    const parent = element.parentElement;
    if (!parent) return tagOf(element);
    const sameTag = [...parent.children].filter((child) => tagOf(child) === tagOf(element));
    return `${cssPath(parent)} > ${tagOf(element)}:nth-of-type(${sameTag.indexOf(element) + 1})`;
  }

  // Declarations as written, so a shorthand such as `background: var(--x)` keeps its var().
  function declarations(style: CSSStyleDeclaration): [string, string][] {
    return style.cssText
      .split(';')
      .map((part) => part.trim())
      .filter((part) => part.includes(':'))
      .map((part) => {
        const colon = part.indexOf(':');
        return [part.slice(0, colon).trim(), part.slice(colon + 1).replace(/!important$/, '').trim()];
      });
  }

  const varNames = (value: string) => [...value.matchAll(/var\(\s*(--[\w-]+)/g)].map((match) => match[1]);

  const styleRules: CSSStyleRule[] = [];
  function collectRules(rules: CSSRuleList) {
    for (const rule of [...rules]) {
      if (rule instanceof CSSStyleRule) styleRules.push(rule);
      if ('cssRules' in rule && (rule as CSSGroupingRule).cssRules) collectRules((rule as CSSGroupingRule).cssRules);
    }
  }
  for (const sheet of [...document.styleSheets]) {
    try {
      collectRules(sheet.cssRules);
    } catch {
      warnings.push(`스타일시트를 읽을 수 없습니다(다른 출처): ${sheet.href ?? '(inline)'}`);
    }
  }

  // Custom property declarations, in document order. A later declaration of the same name wins for the chain.
  const tokenDecls = new Map<string, { declared: string; selector: string }>();
  for (const rule of styleRules) {
    for (const [property, value] of declarations(rule.style)) {
      if (property.startsWith('--')) tokenDecls.set(property, { declared: value, selector: rule.selectorText });
    }
  }
  const rolePattern = new RegExp(options.rolePattern);
  const rootStyle = getComputedStyle(document.documentElement);
  const tokens = [...tokenDecls.entries()]
    .map(([name, { declared, selector }]) => {
      const chain = [name];
      let next = varNames(declared)[0];
      while (next && !chain.includes(next)) {
        chain.push(next);
        next = varNames(tokenDecls.get(next)?.declared ?? '')[0];
      }
      return {
        name,
        declared,
        resolved: rootStyle.getPropertyValue(name).trim(),
        selector,
        chain,
        roleCandidate: name.match(rolePattern)?.[1] ?? null,
      };
    })
    .sort((left, right) => left.name.localeCompare(right.name));

  function tokenRefsOf(element: Element): Record<string, string[]> {
    const refs: Record<string, string[]> = {};
    const add = (style: CSSStyleDeclaration) => {
      for (const [property, value] of declarations(style)) {
        if (property.startsWith('--')) continue;
        const names = varNames(value);
        if (names.length > 0) refs[property] = names;
      }
    };
    for (const rule of styleRules) {
      let matches = false;
      try {
        matches = element.matches(rule.selectorText);
      } catch {
        matches = false;
      }
      if (matches) add(rule.style);
    }
    if (element instanceof HTMLElement || element instanceof SVGElement) add(element.style);
    return refs;
  }

  const isPicture = (element: Element) =>
    imageTags.has(tagOf(element)) || (tagOf(element) === 'input' && (element as HTMLInputElement).type === 'image');
  const hasBackgroundPicture = (element: Element) => getComputedStyle(element).backgroundImage.includes('url(');
  const areaOf = (element: Element) => {
    const box = element.getBoundingClientRect();
    return Math.round(box.width * box.height);
  };

  // Region candidates: the children of the first element below body that has more than one child (BASE-01).
  let container: Element = document.body;
  while (childElements(container).length === 1) container = childElements(container)[0];
  const regions = childElements(container).map((region) => {
    const all = [region, ...region.querySelectorAll('*')];
    return {
      selector: cssPath(region),
      evidence: {
        proseChars: all
          .filter((element) => options.proseTags.includes(tagOf(element)))
          .reduce((sum, element) => sum + (element.textContent ?? '').replace(/\s+/g, '').length, 0),
        imageArea: all.filter((element) => isPicture(element) || hasBackgroundPicture(element)).reduce((sum, element) => sum + areaOf(element), 0),
        tokenUses: all.filter((element) => Object.keys(tokenRefsOf(element)).length > 0).length,
        controls: region.querySelectorAll(options.controlSelector).length + (region.matches(options.controlSelector) ? 1 : 0),
        area: areaOf(region),
      },
    };
  });

  let measurement: PageInspection['measurement'] = null;
  if (screenSelector !== null) {
    const screen = document.querySelector(screenSelector);
    measurement = { found: screen !== null, elements: [], unmeasurable: [] };
    const camel = (property: string) => property.replace(/-([a-z])/g, (_match, letter: string) => letter.toUpperCase());
    const visit = (element: Element) => {
      if (ignored.has(tagOf(element))) return;
      const computed = getComputedStyle(element);
      if (computed.display === 'none' || computed.visibility === 'hidden') return;
      if (isPicture(element) || hasBackgroundPicture(element)) {
        measurement!.unmeasurable.push({ selector: cssPath(element), tag: tagOf(element), reason: isPicture(element) ? '그림' : '배경 그림' });
        return;
      }
      const box = element.getBoundingClientRect();
      if (box.width > 0 && box.height > 0) {
        measurement!.elements.push({
          selector: cssPath(element),
          tag: tagOf(element),
          text: [...element.childNodes]
            .filter((node) => node.nodeType === Node.TEXT_NODE)
            .map((node) => node.textContent ?? '')
            .join(' ')
            .replace(/\s+/g, ' ')
            .trim(),
          box: { width: Math.round(box.width * 100) / 100, height: Math.round(box.height * 100) / 100 },
          style: Object.fromEntries(options.styleProperties.map((property) => [camel(property), computed.getPropertyValue(property)])),
          tokenRefs: tokenRefsOf(element),
        });
      }
      for (const child of [...element.children]) visit(child);
    };
    if (screen) visit(screen);
  }

  return { regions, tokens, warnings, measurement };
}

import type { ButtonSignal, PageInput, PageInspection, RegionCandidate, Size, TokenDeclaration } from './capture.types.ts';

// Runs inside the design page through a browser adapter, so it reads nothing from this module: helpers are defined
// inside, and lists come in `input.options`. Both adapters run this same function (D-026).
export function inspectPage(input: PageInput): PageInspection {
  const { options, screenSelector } = input;
  const warnings: string[] = [];
  const ignored = new Set(options.ignoredTags);
  const imageTags = new Set(options.imageTags);
  const buttonClass = new RegExp(options.buttonClassPattern, 'i');

  const tagOf = (element: Element) => element.tagName.toLowerCase();
  const childElements = (element: Element) => [...element.children].filter((child) => !ignored.has(tagOf(child)));
  const round = (value: number) => Math.round(value * 100) / 100;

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
  const matchesSafely = (element: Element, selector: string) => {
    try {
      return element.matches(selector);
    } catch {
      return false;
    }
  };

  // A selector list split at its top-level commas, so ":is(a, b)" and "[title='a, b']" stay whole.
  function splitSelectors(list: string): string[] {
    const parts: string[] = [];
    let depth = 0;
    let quote = '';
    let start = 0;
    for (let index = 0; index < list.length; index += 1) {
      const char = list[index];
      if (char === '\\') index += 1;
      else if (quote !== '') {
        if (char === quote) quote = '';
      } else if (char === '"' || char === "'") quote = char;
      else if (char === '(' || char === '[') depth += 1;
      else if (char === ')' || char === ']') depth -= 1;
      else if (char === ',' && depth === 0) {
        parts.push(list.slice(start, index).trim());
        start = index + 1;
      }
    }
    return [...parts, list.slice(start).trim()].filter((part) => part !== '');
  }

  // A selector with each `token` outside quotes and attribute brackets replaced, or undefined when it has none.
  function replaceOutside(selector: string, token: string, replacement: string): string | undefined {
    let out = '';
    let quote = '';
    let brackets = 0;
    let found = false;
    for (let index = 0; index < selector.length; index += 1) {
      const char = selector[index];
      if (char === '\\') {
        out += selector.slice(index, index + 2);
        index += 1;
        continue;
      }
      if (quote !== '') {
        if (char === quote) quote = '';
      } else if (char === '"' || char === "'") quote = char;
      else if (char === '[') brackets += 1;
      else if (char === ']') brackets -= 1;
      else if (brackets === 0 && selector.startsWith(token, index)) {
        out += replacement;
        found = true;
        index += token.length - 1;
        continue;
      }
      out += char;
    }
    return found ? out : undefined;
  }

  // Where a rule sits: the selector of the enclosing style rule, whether its conditions hold, the @scope around it,
  // whether it is a direct child of that @scope, and whether it is inside @container.
  interface RuleContext {
    parent: string | null;
    active: boolean;
    scope: { root: string; end: string | null } | null;
    direct: boolean;
    container: boolean;
  }

  // A rule's selector as the browser applies it. A nested rule joins its parent's: "&" stands for the parent, and a
  // selector without "&" is a descendant of the parent (D-046). Inside @scope, ":scope" stands for the scope's start,
  // a direct child without ":scope" or "&" is a descendant of it, and elements inside the scope's end are left out
  // (D-047). A top-level rule keeps its selector, where ":scope" and "&" mean the root, as they do for querySelectorAll.
  function resolveSelector(selector: string, context: RuleContext): string {
    const { parent, scope } = context;
    return splitSelectors(selector)
      .map((part) => {
        const scoped = scope ? replaceOutside(part, ':scope', `:is(${scope.root})`) : undefined;
        const base = scoped ?? part;
        const joined =
          parent === null
            ? base
            : (replaceOutside(base, '&', `:is(${parent})`) ?? (scoped !== undefined && context.direct ? base : `:is(${parent}) ${base}`));
        return scope?.end ? `${joined}:not(:is(${scope.root}) :is(${scope.end}), :is(${scope.root}) :is(${scope.end}) *)` : joined;
      })
      .join(', ');
  }

  // Whether the browser applies the rules of a media or supports block on this page as it is open (D-046).
  const conditionHolds = (rule: CSSRule) => {
    if (rule instanceof CSSMediaRule) return window.matchMedia(rule.media.mediaText).matches;
    if (rule instanceof CSSSupportsRule) return CSS.supports(rule.conditionText);
    return true;
  };

  // The root of an @scope without a start selector: the parent of the style element that holds it, else the root.
  function ownerRoot(rule: CSSRule): string {
    const owner = rule.parentStyleSheet?.ownerNode;
    return owner instanceof HTMLStyleElement && owner.parentElement ? cssPath(owner.parentElement) : ':root';
  }

  // Style rules in document order, nested ones with their resolved selector. Declarations that follow nested rules
  // inside a rule (CSSNestedDeclarations) apply with the enclosing rule's selector. `active` is false under a media or
  // supports condition the page does not meet: such rules apply to no element, but their tokens are still declared.
  // A container condition holds for some elements and not others, so rules under it count as applied (D-047).
  const styleRules: { selector: string; style: CSSStyleDeclaration; active: boolean; container: boolean }[] = [];
  function collectRules(rules: CSSRuleList, context: RuleContext) {
    for (const rule of [...rules]) {
      const kind = rule.constructor.name;
      if (rule instanceof CSSStyleRule) {
        const selector = resolveSelector(rule.selectorText, context);
        styleRules.push({ selector, style: rule.style, active: context.active, container: context.container });
        if (rule.cssRules) collectRules(rule.cssRules, { ...context, parent: selector, direct: false });
      } else if (context.parent !== null && kind === 'CSSNestedDeclarations') {
        const { style } = rule as CSSRule & { style: CSSStyleDeclaration };
        styleRules.push({ selector: context.parent, style, active: context.active, container: context.container });
      } else if (kind === 'CSSScopeRule') {
        const { start, end, cssRules } = rule as CSSRule & { start: string | null; end: string | null; cssRules: CSSRuleList };
        const root = start ? resolveSelector(start, { ...context, direct: true }) : (context.parent ?? ownerRoot(rule));
        const limit = end ? (replaceOutside(end, ':scope', `:is(${root})`) ?? end) : null;
        collectRules(cssRules, { ...context, parent: root, scope: { root, end: limit }, direct: true });
      } else if ('cssRules' in rule && (rule as CSSGroupingRule).cssRules) {
        collectRules((rule as CSSGroupingRule).cssRules, {
          ...context,
          active: context.active && conditionHolds(rule),
          container: context.container || kind === 'CSSContainerRule',
        });
      }
    }
  }
  for (const sheet of [...document.styleSheets]) {
    try {
      collectRules(sheet.cssRules, { parent: null, active: true, scope: null, direct: false, container: false });
    } catch {
      warnings.push(`스타일시트를 읽을 수 없습니다(다른 출처): ${sheet.href ?? '(inline)'}`);
    }
  }

  // Every custom property declaration, in document order. The one that applies to the root element is the recorded
  // value, so `declared`, `selector` and `resolved` describe the same declaration (BASE-01).
  // Declarations under a condition the page does not meet are listed but never chosen as the recorded value.
  const tokenDecls = new Map<string, TokenDeclaration[]>();
  const appliedDecls = new Set<TokenDeclaration>();
  for (const rule of styleRules) {
    for (const [property, value] of declarations(rule.style)) {
      if (!property.startsWith('--')) continue;
      const declaration = { selector: rule.selector, value };
      tokenDecls.set(property, [...(tokenDecls.get(property) ?? []), declaration]);
      if (rule.active) appliedDecls.add(declaration);
    }
  }
  const primaryOf = (name: string) => {
    const all = tokenDecls.get(name) ?? [];
    const onRoot = all.filter((declaration) => appliedDecls.has(declaration) && matchesSafely(document.documentElement, declaration.selector));
    return onRoot.pop() ?? all[0];
  };
  const rolePattern = new RegExp(options.rolePattern);
  const rootStyle = getComputedStyle(document.documentElement);
  const tokens = [...tokenDecls.entries()]
    .map(([name, all]) => {
      const primary = primaryOf(name);
      const chain = [name];
      let next = varNames(primary.value)[0];
      while (next && !chain.includes(next)) {
        chain.push(next);
        next = varNames(primaryOf(next)?.value ?? '')[0];
      }
      return {
        name,
        declared: primary.value,
        resolved: rootStyle.getPropertyValue(name).trim(),
        selector: primary.selector,
        declarations: all,
        chain,
        roleCandidate: name.match(rolePattern)?.[1] ?? null,
      };
    })
    .sort((left, right) => left.name.localeCompare(right.name));

  // Declarations that read custom properties: property to the names it reads. Custom properties themselves are left out.
  const varRefs = (style: CSSStyleDeclaration): [string, string[]][] =>
    declarations(style)
      .filter(([property]) => !property.startsWith('--'))
      .map(([property, value]): [string, string[]] => [property, varNames(value)])
      .filter(([, names]) => names.length > 0);

  // Where the interaction states :hover, :focus, :focus-visible and :active stand in one selector of a list (D-049):
  // the text they span, their name, and whether they are inside :not(). Escaped characters belong to a name, so the
  // colon in ".md\:hover" is part of the class name.
  function stateSpots(part: string): { from: number; to: number; name: string; negated: boolean }[] {
    const spots: { from: number; to: number; name: string; negated: boolean }[] = [];
    const functions: string[] = [];
    let quote = '';
    let brackets = 0;
    for (let index = 0; index < part.length; index += 1) {
      const char = part[index];
      if (char === '\\') index += 1;
      else if (quote !== '') {
        if (char === quote) quote = '';
      } else if (char === '"' || char === "'") quote = char;
      else if (char === '[') brackets += 1;
      else if (char === ']') brackets -= 1;
      else if (brackets === 0 && char === '(') functions.push(/([\w-]+)$/.exec(part.slice(0, index))?.[1] ?? '');
      else if (brackets === 0 && char === ')') functions.pop();
      else if (brackets === 0 && char === ':' && part[index - 1] !== ':' && part[index + 1] !== ':') {
        const name = (/^[\w-]+/.exec(part.slice(index + 1))?.[0] ?? '').toLowerCase();
        const to = index + 1 + name.length;
        if (options.stateClasses.includes(name) && part[to] !== '(') {
          spots.push({ from: index, to, name, negated: functions.includes('not') });
          index = to - 1;
        }
      }
    }
    return spots;
  }

  // The selector as it applies while exactly the states in `on` hold. A state that holds is taken out, with "*" where
  // it stood alone; a state that does not hold becomes ":not(*)", which nothing matches. So ":not(:hover)" matches
  // when hover does not hold, even while the page has a hovered or focused element.
  function withStates(part: string, spots: ReturnType<typeof stateSpots>, on: ReadonlySet<string>): string {
    let out = '';
    let last = 0;
    for (const spot of spots) {
      out += part.slice(last, spot.from);
      last = spot.to;
      if (!on.has(spot.name)) {
        out += ':not(*)';
        continue;
      }
      const before = out.at(-1) ?? '';
      const after = part[spot.to] ?? '';
      out += (before === '' || /[\s(,>+~]/.test(before)) && (after === '' || /[\s),>+~]/.test(after)) ? '*' : '';
    }
    return out + part.slice(last);
  }

  // Style rules that read tokens, in document order, with what they read. A rule whose selector holds an interaction
  // state outside :not() gives one entry for the elements it styles in the default state, where no state holds, and
  // one per set of states it needs (D-049).
  const varRules = styleRules
    .filter((rule) => rule.active)
    .flatMap((rule) => {
      const refs = varRefs(rule.style);
      if (refs.length === 0) return [];
      const parts = splitSelectors(rule.selector).map((part) => ({ part, spots: stateSpots(part) }));
      if (parts.every(({ spots }) => spots.length === 0)) return [{ selector: rule.selector, refs, state: null as string | null }];
      const byState = new Map<string, string[]>();
      for (const { part, spots } of parts) {
        const needed = [...new Set(spots.filter((spot) => !spot.negated).map((spot) => spot.name))].sort();
        if (needed.length === 0) continue;
        const key = needed.join('+');
        byState.set(key, [...(byState.get(key) ?? []), withStates(part, spots, new Set(needed))]);
      }
      return [
        { selector: parts.map(({ part, spots }) => withStates(part, spots, new Set())).join(', '), refs, state: null as string | null },
        ...[...byState.entries()].map(([state, selectors]) => ({ selector: selectors.join(', '), refs, state })),
      ];
    });

  // Rules inside @container are taken as applied to every element they select, which may be more than the page shows.
  const containerRules = styleRules.filter((rule) => rule.active && rule.container && varRefs(rule.style).length > 0).length;
  if (containerRules > 0) {
    warnings.push(`@container 안의 규칙 ${containerRules}개는 요소마다 조건이 달라 판정하지 않고, 적용된다고 보고 토큰 쓰임을 적었습니다(D-047)`);
  }

  // The rules each element matches, as indexes into varRules. Each rule finds its elements once: matching every rule
  // against every element again for each region candidate took many minutes on a long design file with thousands of
  // elements and rules (BASE-01). Built on first use and again after zoom is undone, since that writes style
  // attributes a selector could read.
  let ruleHits: Map<Element, number[]> | undefined;
  function ruleHitsByElement(): Map<Element, number[]> {
    if (ruleHits) return ruleHits;
    const byElement = new Map<Element, number[]>();
    varRules.forEach((rule, index) => {
      let matched: NodeListOf<Element>;
      try {
        matched = document.querySelectorAll(rule.selector);
      } catch {
        return;
      }
      for (const element of matched) {
        const hits = byElement.get(element);
        if (hits) hits.push(index);
        else byElement.set(element, [index]);
      }
    });
    ruleHits = byElement;
    return byElement;
  }

  // The token references an element gets, in rule order so a later rule wins, then its own style attribute.
  // Rules that need an interaction state are left out (D-049).
  function tokenRefsOf(element: Element): Record<string, string[]> {
    const hits = ruleHitsByElement().get(element) ?? [];
    const refs: Record<string, string[]> = {};
    for (const index of hits) {
      if (varRules[index].state !== null) continue;
      for (const [property, names] of varRules[index].refs) refs[property] = names;
    }
    if (element instanceof HTMLElement || element instanceof SVGElement) {
      for (const [property, names] of varRefs(element.style)) refs[property] = names;
    }
    return refs;
  }

  // The token references of the rules that need an interaction state, per set of states ("hover", "active+hover"),
  // in rule order so a later rule wins (D-049).
  function stateTokenRefsOf(element: Element): Record<string, Record<string, string[]>> {
    const byState: Record<string, Record<string, string[]>> = {};
    for (const index of ruleHitsByElement().get(element) ?? []) {
      const { state, refs } = varRules[index];
      if (state === null) continue;
      byState[state] = { ...byState[state], ...Object.fromEntries(refs) };
    }
    return byState;
  }

  const isPicture = (element: Element) =>
    imageTags.has(tagOf(element)) || (tagOf(element) === 'input' && (element as HTMLInputElement).type === 'image');
  const hasBackgroundPicture = (element: Element) => getComputedStyle(element).backgroundImage.includes('url(');
  const areaOf = (element: Element) => {
    const box = element.getBoundingClientRect();
    return Math.round(box.width * box.height);
  };

  // A button candidate is only a proposal; the signals say why, and a person picks the buttons (BASE-01).
  function buttonSignals(element: Element): ButtonSignal[] {
    const signals: ButtonSignal[] = [];
    const tag = tagOf(element);
    if (tag === 'button' || (tag === 'input' && ['button', 'submit', 'reset'].includes((element as HTMLInputElement).type))) signals.push('tag');
    if (element.getAttribute('role') === 'button') signals.push('role');
    if ([...element.classList].some((name) => buttonClass.test(name))) signals.push('class');
    // The cursor is inherited, so only the element where the pointer starts counts. Links show it too and are left out.
    const parent = element.parentElement;
    const pointerStarts = getComputedStyle(element).cursor === 'pointer' && (!parent || getComputedStyle(parent).cursor !== 'pointer');
    if (pointerStarts && !element.matches('a[href]')) signals.push('pointer');
    return signals;
  }
  const isControl = (element: Element) => element.matches(options.controlSelector) || buttonSignals(element).length > 0;

  // The border-box size from the computed width and height, or undefined when they are not px (inline boxes, SVG).
  function computedSize(element: Element): Size | undefined {
    if (!(element instanceof HTMLElement)) return undefined;
    const computed = getComputedStyle(element);
    if (!computed.width.endsWith('px') || !computed.height.endsWith('px')) return undefined;
    const sum = (properties: string[]) => properties.reduce((total, property) => total + parseFloat(computed.getPropertyValue(property) || '0'), 0);
    const extra = computed.boxSizing === 'border-box'
      ? { width: 0, height: 0 }
      : {
          width: sum(['padding-left', 'padding-right', 'border-left-width', 'border-right-width']),
          height: sum(['padding-top', 'padding-bottom', 'border-top-width', 'border-bottom-width']),
        };
    return { width: parseFloat(computed.width) + extra.width, height: parseFloat(computed.height) + extra.height };
  }

  // The transform scale an element is drawn at: painted over computed size of the nearest ancestor that has px sizes.
  function scaleOf(element: Element): { x: number; y: number } {
    for (let current = element.parentElement; current; current = current.parentElement) {
      const size = computedSize(current);
      const painted = current.getBoundingClientRect();
      if (size && size.width > 0 && size.height > 0 && painted.width > 0 && painted.height > 0) {
        return { x: painted.width / size.width, y: painted.height / size.height };
      }
    }
    return { x: 1, y: 1 };
  }

  // The size in the same CSS px as the computed style: transform changes the painted box only, and zoom is undone
  // before measuring (BASE-01). Boxes without px sizes take the painted size over the scale, keeping fractions.
  function layoutSize(element: Element, painted: DOMRect): Size {
    const size = computedSize(element);
    if (size) return { width: round(size.width), height: round(size.height) };
    const scale = scaleOf(element);
    return { width: round(painted.width / scale.x), height: round(painted.height / scale.y) };
  }

  function evidenceOf(region: Element): RegionCandidate['evidence'] {
    const all = [region, ...region.querySelectorAll('*')];
    return {
      proseChars: all
        .filter((element) => options.proseTags.includes(tagOf(element)))
        .reduce((sum, element) => sum + (element.textContent ?? '').replace(/\s+/g, '').length, 0),
      imageArea: all.filter((element) => isPicture(element) || hasBackgroundPicture(element)).reduce((sum, element) => sum + areaOf(element), 0),
      tokenUses: all.filter((element) => Object.keys(tokenRefsOf(element)).length > 0).length,
      controls: all.filter(isControl).length,
      area: areaOf(region),
    };
  }

  // A block whose children split into prose-only ones and screen-like ones (tokens, controls or pictures) mixes the
  // explanation with the screen. Its children become candidates too, so the screen can be picked apart (BASE-01).
  function candidatesOf(region: Element, inside?: string): Omit<RegionCandidate, 'chosen'>[] {
    const selector = cssPath(region);
    const own = { selector, ...(inside === undefined ? {} : { inside }), evidence: evidenceOf(region) };
    let inner = region;
    while (childElements(inner).length === 1) inner = childElements(inner)[0];
    const kids = childElements(inner).map((kid) => ({ kid, evidence: evidenceOf(kid) }));
    const screenLike = kids.filter(({ evidence }) => evidence.tokenUses > 0 || evidence.controls > 0 || evidence.imageArea > 0);
    const proseOnly = kids.filter((item) => item.evidence.proseChars > 0 && !screenLike.includes(item));
    if (screenLike.length === 0 || proseOnly.length === 0) return [own];
    const parts = kids.filter((item) => screenLike.includes(item) || proseOnly.includes(item));
    return [own, ...parts.flatMap(({ kid }) => candidatesOf(kid, selector))];
  }

  // Region candidates: the children of the first element below body that has more than one child (BASE-01).
  let container: Element = document.body;
  while (childElements(container).length === 1) container = childElements(container)[0];
  const regions = childElements(container).flatMap((region) => candidatesOf(region));

  let measurement: PageInspection['measurement'] = null;
  if (screenSelector !== null) {
    const screen = document.querySelector(screenSelector);
    measurement = { found: screen !== null, elements: [], unmeasurable: [] };
    const camel = (property: string) => property.replace(/-([a-z])/g, (_match, letter: string) => letter.toUpperCase());
    // First pass: what is shown, with its painted box while zoom still applies.
    const shown: { element: Element; painted: DOMRect }[] = [];
    const visit = (element: Element) => {
      if (ignored.has(tagOf(element))) return;
      const computed = getComputedStyle(element);
      if (computed.display === 'none' || computed.visibility === 'hidden') return;
      if (isPicture(element) || hasBackgroundPicture(element)) {
        measurement!.unmeasurable.push({ selector: cssPath(element), tag: tagOf(element), reason: isPicture(element) ? '그림' : '배경 그림' });
        return;
      }
      const painted = element.getBoundingClientRect();
      if (painted.width > 0 && painted.height > 0) shown.push({ element, painted });
      for (const child of [...element.children]) visit(child);
    };
    if (screen) visit(screen);
    // Zoom lays the page out again from shrunk fonts, so a "normal" line can differ by a pixel. Undoing it measures the
    // design before zoom, like transform, which never changes layout (BASE-01). The page is closed after this pass.
    for (const element of [...document.querySelectorAll('*')]) {
      if (parseFloat(getComputedStyle(element).zoom || '1') !== 1 && (element instanceof HTMLElement || element instanceof SVGElement)) {
        element.style.setProperty('zoom', '1', 'important');
        ruleHits = undefined;
      }
    }
    for (const { element, painted } of shown) {
      const computed = getComputedStyle(element);
      // The painted box once zoom is undone, divided by the transform scale; `painted` keeps what the page showed.
      const box = layoutSize(element, element.getBoundingClientRect());
      const scaled =
        Math.abs(painted.width - box.width) > options.sizeTolerancePx || Math.abs(painted.height - box.height) > options.sizeTolerancePx;
      const tokenRefs = tokenRefsOf(element);
      const stateTokenRefs = stateTokenRefsOf(element);
      const stateNames = Object.values(stateTokenRefs).flatMap((refs) => Object.values(refs).flat());
      const usedTokens = [...new Set([...Object.values(tokenRefs).flat(), ...stateNames])];
      measurement!.elements.push({
        selector: cssPath(element),
        tag: tagOf(element),
        classes: [...element.classList],
        text: [...element.childNodes]
          .filter((node) => node.nodeType === Node.TEXT_NODE)
          .map((node) => node.textContent ?? '')
          .join(' ')
          .replace(/\s+/g, ' ')
          .trim(),
        box,
        ...(scaled ? { rendered: { width: round(painted.width), height: round(painted.height) } } : {}),
        style: Object.fromEntries(options.styleProperties.map((property) => [camel(property), computed.getPropertyValue(property)])),
        tokenRefs,
        ...(Object.keys(stateTokenRefs).length > 0 ? { stateTokenRefs } : {}),
        tokenValues: Object.fromEntries(usedTokens.map((name) => [name, computed.getPropertyValue(name).trim()])),
        buttonSignals: buttonSignals(element),
      });
    }
  }

  return { regions, tokens, warnings, measurement };
}

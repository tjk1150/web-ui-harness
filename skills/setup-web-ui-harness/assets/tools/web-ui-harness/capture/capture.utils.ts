import { LENGTH_VALUE_PATTERN, ROLE_SIZE_PREFIXES, ROLE_TOKEN_PROPERTIES, TEXT_STYLE_TOKEN_PROPERTIES } from './capture.constants.ts';
import type { MeasuredElement, RegionCandidate, TextStyleGroup, TokenRecord } from './capture.types.ts';

type Ranked = Pick<RegionCandidate, 'selector' | 'evidence'>;

// Orders region candidates, most screen-like first: more token use, then more controls, then more picture area,
// then less prose. The first one is only a proposal; a person approves the screen selector with the baseline (BASE-01).
export function rankRegions<Region extends Ranked>(regions: readonly Region[]): Region[] {
  return [...regions].sort(
    (left, right) =>
      right.evidence.tokenUses - left.evidence.tokenUses ||
      right.evidence.controls - left.evidence.controls ||
      right.evidence.imageArea - left.evidence.imageArea ||
      left.evidence.proseChars - right.evidence.proseChars,
  );
}

export function captureFileName(url: string): string {
  const last = new URL(url).pathname.split('/').filter(Boolean).pop() ?? 'design';
  return `${last.replace(/\.[^.]+$/, '') || 'design'}.json`;
}

// The role a size token's name proposes: "--fs-heading" gives "heading", "--size-15" gives nothing (BASE-01, D-036).
export function roleNameFromUse(tokenName: string): string | null {
  let rest = tokenName.replace(/^--/, '');
  let stripped = true;
  while (stripped) {
    stripped = false;
    for (const prefix of ROLE_SIZE_PREFIXES) {
      if (rest === prefix) return null;
      if (rest.startsWith(`${prefix}-`)) {
        rest = rest.slice(prefix.length + 1);
        stripped = true;
        break;
      }
    }
  }
  return rest === '' || /^[\d._-]+$/.test(rest) ? null : rest;
}

// Tokens the screen's font-size or font declarations read become role candidates too, when their name did not already
// propose one and their value is a length (BASE-01, D-037). The value is the root's, or the first element's when the
// token is declared only inside a scope. Tokens read only outside the screen keep no candidate.
export function withRolesFromUse(tokens: readonly TokenRecord[], elements: readonly MeasuredElement[]): TokenRecord[] {
  const used = new Set(elements.flatMap((element) => ROLE_TOKEN_PROPERTIES.flatMap((property) => element.tokenRefs[property] ?? [])));
  const valueOf = (token: TokenRecord) => token.resolved || elements.find((element) => element.tokenValues[token.name])?.tokenValues[token.name] || '';
  return tokens.map((token) =>
    token.roleCandidate !== null || !used.has(token.name) || !LENGTH_VALUE_PATTERN.test(valueOf(token))
      ? token
      : { ...token, roleCandidate: roleNameFromUse(token.name) },
  );
}

// Texts grouped by font size, line height and weight, largest font first, so the AI and the person can see how many
// text styles a design uses and where, before proposing roles (BASE-01, BASE-02). Only elements with their own text count.
export function groupTextStyles(elements: readonly MeasuredElement[]): TextStyleGroup[] {
  const groups = new Map<string, TextStyleGroup>();
  for (const element of elements) {
    if (element.text === '') continue;
    const { fontSize = '', lineHeight = '', fontWeight = '' } = element.style;
    const key = `${fontSize}|${lineHeight}|${fontWeight}`;
    const group = groups.get(key) ?? { fontSize, lineHeight, fontWeight, count: 0, selectors: [], tokens: [] };
    const tokens = TEXT_STYLE_TOKEN_PROPERTIES.flatMap((property) => element.tokenRefs[property] ?? []);
    groups.set(key, {
      ...group,
      count: group.count + 1,
      selectors: [...group.selectors, element.selector],
      tokens: [...new Set([...group.tokens, ...tokens])],
    });
  }
  return [...groups.values()].sort((left, right) => parseFloat(right.fontSize) - parseFloat(left.fontSize) || right.count - left.count);
}

// One warning per token and value when elements use a value other than the recorded one, for example when a scope such
// as a dark theme overrides the token. The recorded value alone would then not be what the screen shows (BASE-01).
// A token with no value on the root (declared only inside a component's scope) has no recorded value to differ from:
// it is warned about only when elements use two or more different values of it.
export function tokenValueWarnings(elements: readonly MeasuredElement[], tokens: readonly TokenRecord[]): string[] {
  const byName = new Map(tokens.map((token) => [token.name, token]));
  const users = new Map<string, { token: TokenRecord; value: string; selectors: string[] }>();
  for (const element of elements) {
    for (const [name, value] of Object.entries(element.tokenValues)) {
      const token = byName.get(name);
      if (!token || value === token.resolved) continue;
      const key = `${name}|${value}`;
      const entry = users.get(key) ?? { token, value, selectors: [] };
      users.set(key, { ...entry, selectors: [...entry.selectors, element.selector] });
    }
  }
  const valuesOf = (name: string) => [...users.values()].filter((entry) => entry.token.name === name).length;
  const differing = [...users.values()].filter(({ token }) => token.resolved !== '' || valuesOf(token.name) > 1);
  return differing.map(({ token, value, selectors }) => {
    const declared = token.declarations.map((declaration) => `${declaration.selector} { ${token.name}: ${declaration.value} }`).join(', ');
    return `토큰 ${token.name} 을 요소 ${selectors.length}개가 기록 값 ${token.resolved || '(없음)'}(${token.selector}) 과 다른 값 ${value} 로 씁니다. 첫 요소: ${selectors[0]}. 선언: ${declared}`;
  });
}

// Transform and zoom change only the painted size; `box` keeps the size before them, like the style values (BASE-01).
export function scaledWarnings(elements: readonly MeasuredElement[]): string[] {
  const scaled = elements.filter((element) => element.rendered !== undefined);
  if (scaled.length === 0) return [];
  const first = scaled[0];
  return [
    `transform 이나 zoom 배율로 그려진 크기가 다른 요소가 ${scaled.length}개 있습니다. box 는 배율 전 크기이고 rendered 가 그려진 크기입니다. 첫 요소: ${first.selector} (box ${first.box.width}x${first.box.height}, rendered ${first.rendered!.width}x${first.rendered!.height})`,
  ];
}

// The chosen screen holds candidates of its own when it mixes prose-only children with screen-like ones (BASE-01).
export function mixedRegionWarnings(regions: readonly Pick<RegionCandidate, 'selector' | 'inside'>[], screenSelector: string): string[] {
  const inner = regions.filter((region) => region.inside === screenSelector).map((region) => region.selector);
  if (inner.length === 0) return [];
  return [
    `화면 영역 ${screenSelector} 안에 설명 글만 있는 자식과 화면으로 보이는 자식이 섞여 있습니다. 화면만 재려면 --screen 으로 안쪽 후보를 주세요: ${inner.join(', ')}`,
  ];
}

// The design moved while it was open; the record shows it stopped, ends reached and endless ones at their start (D-045).
export function animationWarnings(settled: { elements: number; endless: number; moving: boolean }): string[] {
  return [
    ...(settled.elements > 0
      ? [
          `애니메이션이 걸린 요소가 ${settled.elements}개 있어(숨은 요소 포함) 모든 애니메이션과 전환을 멈추고 쟀습니다. 끝없이 도는 것이 걸린 ${settled.endless}개는 시작 상태로, 나머지는 끝난 상태로 두었습니다`,
        ]
      : []),
    ...(settled.moving ? ['멈춰도 새 애니메이션이 계속 시작되어, 일부 요소는 움직이는 도중에 쟀을 수 있습니다'] : []),
  ];
}

import type { RegionCandidate } from './capture.types.ts';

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

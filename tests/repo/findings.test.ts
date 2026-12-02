import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const repoRoot = fileURLToPath(new URL('../../', import.meta.url));
const findingsText = readFileSync(`${repoRoot}docs/baseline/findings.md`, 'utf8');
const projectConfig = JSON.parse(readFileSync(`${repoRoot}project.config.json`, 'utf8'));

const EVIDENCE = /`ariakit@9942001 [^`\s]+:\d+(?:-\d+)?`/g;

function findingBlocks(): { id: string; evidence: string }[] {
  return findingsText
    .split(/^### /m)
    .slice(1)
    .map((block) => ({
      id: block.split(/\s/)[0],
      evidence: block.match(/^- 증거: (.+)$/m)?.[1] ?? '',
    }));
}

describe('Ariakit 발견 등록(D-027)', () => {
  test('발견 접두어는 AK 하나다', () => {
    assert.deepEqual(projectConfig.findingPrefixes, ['AK']);
  });

  test('발견마다 고정 커밋과 줄 번호가 있는 증거가 있다', () => {
    const blocks = findingBlocks();
    assert.ok(blocks.length > 0, '발견이 하나도 없다');
    for (const block of blocks) {
      assert.match(block.id, /^AK-\d{2}$/);
      const cited = block.evidence.match(EVIDENCE) ?? [];
      const allCode = block.evidence.match(/`[^`]+`/g) ?? [];
      assert.ok(cited.length > 0, `${block.id} 에 ariakit@9942001 <경로>:<줄> 증거가 없다`);
      assert.equal(cited.length, allCode.length, `${block.id} 에 꼴이 다른 증거가 있다: ${block.evidence}`);
    }
  });
});

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import type { Baseline } from '../baseline/baseline.types.ts';
import type { HarnessConfig } from '../config/config.types.ts';
import plugin from './index.ts';
import { runHarnessLint } from './lint.utils.ts';
import type { HarnessLintResult } from './lint-run.types.ts';

const buttonApp = fileURLToPath(new URL('../../../../../../fixtures/button-app/', import.meta.url));
const config = JSON.parse(readFileSync(join(buttonApp, 'config.json'), 'utf8')) as HarnessConfig;
const baseline = JSON.parse(readFileSync(join(buttonApp, 'baseline.proposed.json'), 'utf8')) as Baseline;

function specimenRoot(id: string): string {
  return join(buttonApp, 'specimens', id);
}

function ruleIdsOf(results: HarnessLintResult[]): string[] {
  return results.flatMap((result) => result.messages.map((message) => message.ruleId ?? '(parse)'));
}

describe('lint plugin entry', () => {
  test('registers the rules of every rule file in rules/', () => {
    const registered = Object.keys(plugin.rules ?? {});
    assert.ok(registered.includes('no-raw-font-size'));
    assert.ok(registered.includes('no-size-override'));
  });
});

describe('harness lint runner on the button specimens (CHECK-01, CHECK-02)', () => {
  test('raw-font-size specimen reports uih/no-raw-font-size', async () => {
    const results = await runHarnessLint({ projectRoot: specimenRoot('raw-font-size'), config, baseline });
    const flagged = results.filter((result) => result.messages.some((message) => message.ruleId === 'uih/no-raw-font-size'));
    assert.deepEqual(flagged.map((result) => result.filePath.split('/specimens/')[1]), ['raw-font-size/src/ui/button/button-appearance.css']);
  });

  test('size-override specimen reports uih/no-size-override', async () => {
    const results = await runHarnessLint({ projectRoot: specimenRoot('size-override'), config, baseline });
    const flagged = results.filter((result) => result.messages.some((message) => message.ruleId === 'uih/no-size-override'));
    assert.deepEqual(flagged.map((result) => result.filePath.split('/specimens/')[1]), ['size-override/src/app/home-screen.tsx']);
  });

  test('good specimen reports neither rule', async () => {
    const results = await runHarnessLint({ projectRoot: specimenRoot('good'), config, baseline });
    const ids = ruleIdsOf(results).filter((id) => id === 'uih/no-raw-font-size' || id === 'uih/no-size-override');
    assert.deepEqual(ids, []);
  });

  test('every report names its policy number and a fix in Korean', async () => {
    const results = await runHarnessLint({ projectRoot: specimenRoot('raw-font-size'), config, baseline });
    const message = results.flatMap((result) => result.messages).find((entry) => entry.ruleId === 'uih/no-raw-font-size');
    assert.ok(message);
    assert.match(message.message, /CHECK-01/);
    assert.match(message.message, /고치는 법/);
  });
});

describe('harness lint runner ignores disable comments (CHECK-03)', () => {
  test('eslint-disable comments do not hide a harness rule', async () => {
    const root = mkdtempSync(join(tmpdir(), 'uih-lint-'));
    cpSync(specimenRoot('size-override'), root, { recursive: true });
    const file = join(root, 'src/app/home-screen.tsx');
    const source = readFileSync(file, 'utf8');
    writeFileSync(file, `/* eslint-disable */\n${source.replace('<Button size="md" variant="primary"', '{/* eslint-disable-next-line uih/no-size-override */}\n<Button size="md" variant="primary"')}`);
    const results = await runHarnessLint({ projectRoot: root, config, baseline });
    assert.ok(ruleIdsOf(results).includes('uih/no-size-override'));
  });

  test('a disable comment above a raw font size does not hide it', async () => {
    const root = mkdtempSync(join(tmpdir(), 'uih-lint-'));
    cpSync(specimenRoot('good'), root, { recursive: true });
    writeFileSync(join(root, 'src/app/extra.tsx'), '/* eslint-disable uih/no-raw-font-size */\nexport const view = <p style={{ fontSize: 15 }} />;\n');
    const results = await runHarnessLint({ projectRoot: root, config, baseline });
    assert.ok(ruleIdsOf(results).includes('uih/no-raw-font-size'));
  });
});

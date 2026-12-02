import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import type { BrowserName, VerdictRow } from './acceptance.types.ts';

export const REPO_ROOT = fileURLToPath(new URL('../../', import.meta.url));
export const BUTTON_APP_ROOT = join(REPO_ROOT, 'fixtures', 'button-app');
export const INSTALL_ENTRY = join(REPO_ROOT, 'skills', 'setup-web-ui-harness', 'scripts', 'install.mjs');
export const REPO_NODE_MODULES = join(REPO_ROOT, 'node_modules');
export const CHECK_ENTRY = 'tools/web-ui-harness/cli/index.mjs';
export const EGO_COMMAND = 'ego-browser';

export const BROWSERS: readonly BrowserName[] = ['playwright', 'ego'];
export const GOOD_SPECIMEN_ID = 'good';
export const OFF_TABLE_SPECIMEN_ID = 'layer-import';
export const APPROVED_AT = '2026-12-03T00:00:00.000Z';
export const CHECK_TIMEOUT_MS = 240_000;

// The installed config sits here; the approved baseline and its record sit beside it (architecture 2.2).
export const INSTALLED_CONFIG_PATH = 'ui-harness/config.json';
export const FIXTURE_BASELINE_FILE = 'baseline.proposed.json';

// The wording of the check report that the tests read (report.utils.ts).
export const FINDING_LINE = /^ {2}(?:(?:\d+:\d+|너비 \d+px) {2})?error {2}(.+?) {2}\[([A-Z0-9, -]+)\] {2}/;
export const STAGES_LINE = /^실행한 단계: (.+)$/m;
export const STAGE_SEPARATOR = ' > ';
export const HASH_RULE = '승인 해시';
export const HASH_STAGE_LABEL = '승인 해시 대조';
export const HASH_POLICY = 'CHECK-03';
export const TAMPER_FROM = '"fontSize": 20';
export const TAMPER_TO = '"fontSize": 21';
export const DISABLE_TARGET_FILE = 'src/app/home-screen.tsx';
export const DISABLE_HEADER = '/* eslint-disable */\n/* eslint-disable uih/no-size-override */\n';

// Rows 2 to 11 and the layer-import specimen are judged from specimens.json (the expected rules and policies).
// Rows 1, 12 and 13 are listed here because they are not a plain bad specimen.
export const VERDICT_ROWS: readonly VerdictRow[] = [
  { row: 1, summary: '세 층으로 만든 버튼을 역할대로 쓴 화면은 통과한다', specimenId: 'good', kind: 'specimen' },
  { row: 2, summary: '버튼 글자 크기를 15px 로 직접 쓴다', specimenId: 'raw-font-size', kind: 'specimen' },
  { row: 3, summary: '버튼을 쓰는 곳에서 높이를 style 로 덮어쓴다', specimenId: 'size-override', kind: 'specimen' },
  { row: 4, summary: '모양 층 토큰 대신 비슷한 값을 넣어 높이가 2px 다르다', specimenId: 'token-literal-height', kind: 'specimen' },
  { row: 5, summary: '큰 크기 버튼만 여백 계수가 다르다', specimenId: 'padding-factor-lg', kind: 'specimen' },
  { row: 6, summary: '화면에서 button 을 직접 쓴다', specimenId: 'raw-button', kind: 'specimen' },
  { row: 7, summary: '역할 없이 span 에 글자를 쓴다', specimenId: 'role-less-text', kind: 'specimen' },
  { row: 8, summary: '좁은 너비에서 화면 제목과 소제목 크기가 같아진다', specimenId: 'narrow-title-collapse', kind: 'specimen' },
  { row: 9, summary: '보조 버튼 높이가 주 버튼과 다르다', specimenId: 'secondary-height', kind: 'specimen' },
  { row: 10, summary: 'div onClick 버튼', specimenId: 'div-on-click', kind: 'specimen' },
  { row: 11, summary: 'outline: none 버튼', specimenId: 'outline-none', kind: 'specimen' },
  { row: 12, summary: '승인 기준의 크기를 고친 뒤 검사하면 해시 오류만 나온다', specimenId: 'good', kind: 'tamper-baseline' },
  { row: 13, summary: 'eslint-disable 로 규칙을 꺼도 오류가 그대로 나온다', specimenId: 'size-override', kind: 'eslint-disable' },
];

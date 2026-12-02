import { join } from 'node:path';

import type { InstructionsFile, ToolName } from './install.types.ts';

export const SKILL_DIR = join(import.meta.dirname, '..');
export const SKILLS_ROOT = join(SKILL_DIR, '..');
export const ENGINE_SOURCE = join(SKILL_DIR, 'assets', 'tools', 'web-ui-harness');
export const CONFIG_SOURCE = join(SKILL_DIR, 'assets', 'ui-harness', 'config.json');
export const TEMPLATES_DIR = join(SKILL_DIR, 'templates');

export const ENGINE_TARGET = 'tools/web-ui-harness';
export const CONFIG_TARGET = 'ui-harness/config.json';
export const GUARD_FRAGMENT = 'tools/web-ui-harness/guard/hook.mjs';
export const ENGINE_ENTRY = 'tools/web-ui-harness/cli/index.mjs';

export const TOOLS: readonly ToolName[] = ['claude', 'codex', 'gemini', 'cursor'];
export const INSTRUCTION_FILES: readonly InstructionsFile[] = ['CLAUDE.md', 'AGENTS.md'];
export const DEFAULT_TOOL: ToolName = 'claude';

// Hook file of each tool and the template merged into it. Cursor has no pre-write hook (architecture 8).
export const HOOK_FILES: Readonly<Record<ToolName, { readonly target: string; readonly template: string } | undefined>> = {
  claude: { target: '.claude/settings.json', template: 'hooks/claude.settings.json' },
  codex: { target: '.codex/hooks.json', template: 'hooks/codex.hooks.json' },
  gemini: { target: '.gemini/settings.json', template: 'hooks/gemini.settings.json' },
  cursor: undefined,
};

export const STAGE_SKILLS: readonly string[] = ['capture-design', 'approve-baseline', 'check-ui'];
export const AGENT_SKILLS_DIR = '.agents/skills';

// Left out of the engine copy: tests and what only tests read.
export const ENGINE_EXCLUDED_DIRECTORIES: readonly string[] = ['testdata', 'fixtures', 'node_modules'];
export const ENGINE_EXCLUDED_FILE_PATTERN = /(?:\.test\.ts|-test\.utils\.ts)$/;
export const COPY_EXCLUDED_NAMES: readonly string[] = ['.DS_Store'];

export const BLOCK_START = '<!-- web-ui-harness:start -->';
export const BLOCK_END = '<!-- web-ui-harness:end -->';
export const NEW_INSTRUCTIONS_TITLE = '# 저장소 지침';

export const CODEX_CONFIG = '.codex/config.toml';
export const CODEX_FALLBACK_KEY = 'project_doc_fallback_filenames';
export const GEMINI_DEFAULT_CONTEXT = 'GEMINI.md';

export const EXIT_OK = 0;
export const EXIT_FAILED = 1;
export const EXIT_NEEDS_INSTRUCTIONS = 2;
export const EXIT_UNPAIRED_MARKER = 3;
export const EXIT_BROKEN_FILE = 4;

export const CURSOR_NO_HOOK_WARNING =
  'Cursor 는 쓰기 전에 도는 훅이 없어 보호 경로 쓰기를 훅으로 막지 못한다. 승인 해시 대조와 사람 터미널 승인에 기댄다(CHECK-03).';

export const USAGE = [
  '사용법: node skills/setup-web-ui-harness/scripts/install.mjs <프로젝트> [인자]',
  '',
  '  --tool claude|codex|gemini|cursor   훅을 깔 AI 도구. 여러 번 쓸 수 있다. 없으면 이미 깔린 도구, 그것도 없으면 claude',
  '  --instructions CLAUDE.md|AGENTS.md  지침 파일. 프로젝트에 둘 다 없을 때 만들 파일',
  '  --dry-run                            바뀔 파일 목록만 보이고 아무것도 쓰지 않는다',
  '  --help                               이 도움말',
  '',
  '종료 코드: 0 성공, 2 지침 파일이 없어 --instructions 가 필요함, 3 지침 파일의 표시가 짝이 맞지 않음, 4 합칠 설정 파일이 깨졌음',
  '',
].join('\n');

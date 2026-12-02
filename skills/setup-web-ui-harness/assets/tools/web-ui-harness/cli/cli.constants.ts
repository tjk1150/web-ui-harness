import type { CommandEntry } from './cli.types.ts';

export const TOOL_NAME = 'web-ui-harness';

export const USAGE_CAPTURE = 'capture <시안 주소> [--browser ego|playwright] [--screen <선택자>] [--out <파일>]';
export const USAGE_VALIDATE = 'validate [기준 제안 파일, 기본 ui-harness/baseline.proposed.json]';
export const USAGE_APPROVE = 'approve   (프로젝트 루트에서 사람이 대화형 터미널로 돌린다)';
export const USAGE_CHECK = 'check [프로젝트 루트] [--browser ego|playwright]';
export const HELP_FLAGS: readonly string[] = ['--help', '-h'];

// Each command loads only when it runs, so a broken command cannot stop the others.
export const COMMANDS: Record<string, CommandEntry> = {
  capture: { usage: USAGE_CAPTURE, summary: '시안 주소를 열어 화면 영역의 값과 토큰을 잰다 (BASE-01)', load: () => import('./capture.ts') },
  validate: { usage: USAGE_VALIDATE, summary: '기준 제안의 형식과 근거를 검사한다 (BASE-02)', load: () => import('./validate.ts') },
  approve: { usage: USAGE_APPROVE, summary: '기준 제안을 사람이 자기 터미널에서 승인한다 (BASE-02, CHECK-03)', load: () => import('./approve.ts') },
  check: { usage: USAGE_CHECK, summary: '승인 해시, 계약, 정적, 렌더, 동작 검사를 차례로 돌려 린트 꼴로 보고한다 (CHECK-01~06)', load: () => import('./check.ts') },
};

export const EXIT_OK = 0;
export const EXIT_FAILED = 1;
export const EXIT_USAGE = 2;

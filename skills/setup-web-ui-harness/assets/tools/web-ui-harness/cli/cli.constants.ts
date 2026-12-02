import type { CommandEntry } from './cli.types.ts';

export const TOOL_NAME = 'web-ui-harness';

// Each command loads only when it runs, so a broken command cannot stop the others.
export const COMMANDS: Record<string, CommandEntry> = {
  capture: { summary: '시안 주소를 열어 화면 영역의 값과 토큰을 잰다 (BASE-01)', load: () => import('./capture.ts') },
  validate: { summary: '기준 제안의 형식과 근거를 검사한다 (BASE-02)', load: () => import('./validate.ts') },
  approve: { summary: '기준 제안을 사람이 자기 터미널에서 승인한다 (BASE-02, CHECK-03)', load: () => import('./approve.ts') },
};

export const EXIT_OK = 0;
export const EXIT_FAILED = 1;
export const EXIT_USAGE = 2;

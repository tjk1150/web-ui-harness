import { AGENT_SKILLS_DIR, CONFIG_TARGET, ENGINE_TARGET, HOOK_FILES } from './install.constants.ts';
import type { FilePlan, ReportInput, ToolName } from './install.types.ts';

const TOOL_LABELS: Readonly<Record<ToolName, string>> = {
  claude: 'Claude Code',
  codex: 'Codex CLI',
  gemini: 'Gemini CLI',
  cursor: 'Cursor',
};

const FLOW_FIGURE = [
  '```text',
  ' 시안 (HTML 주소)',
  '   │  capture               엔진이 화면 영역의 값과 토큰을 잰다',
  '   ▼',
  ' ui-harness/capture/<시안>.json            (기계가 만든다, git 에 올리지 않는다)',
  '   │  capture-design 스킬   AI 가 잰 값, 정답지, 기획 기록을 합쳐 제안한다',
  '   ▼',
  ' ui-harness/baseline.proposed.json         (AI 가 쓴다, validate 로 형식 검사)',
  '   │  approve               사람이 자기 터미널에서 승인한다. AI 는 이 명령을 돌릴 수 없다',
  '   ▼',
  ' ui-harness/baseline.approved.json         (보호: 해시를 approval.json 에 남긴다)',
  ' ui-harness/approval.json',
  '   │  check-ui 스킬         AI 가 UI 를 만들고 check 를 돌린다',
  '   ▼',
  ' check  승인 해시 → 계약 → 정적 → 렌더 → 동작',
  '   │',
  '   ├── 통과',
  '   └── 린트 꼴 오류 (정책 번호, 이유, 고치는 법) → AI 가 코드를 고친다',
  '```',
].join('\n');

const GUARD_FIGURE = [
  '```text',
  ' AI 도구가 파일을 쓰거나 셸 명령을 돌리려 한다',
  '   │',
  '   ▼',
  ' 도구 훅 (tools/web-ui-harness/guard/hook.mjs)',
  '   ├── 보호 경로에 쓰는가?   → 막는다',
  '   ├── approve 를 돌리는가?  → 막는다',
  '   └── 그 밖에는             → 통과',
  '',
  ' 훅이 없는 도구에서도 check 가 승인 해시 불일치와 eslint-disable 주석을 잡는다',
  '```',
].join('\n');

function hookRows(tools: readonly ToolName[]): string[] {
  return tools.map((tool) => {
    const target = HOOK_FILES[tool]?.target;
    return target
      ? `| ${TOOL_LABELS[tool]} 훅 | \`${target}\` | 설치 스크립트 | 보호 |`
      : `| ${TOOL_LABELS[tool]} | 훅 파일 없음 | 해시 대조와 승인 명령에 기댄다 | 해당 없음 |`;
  });
}

function skillRow(input: ReportInput): string {
  return input.stageSkillsCopied
    ? `| 단계 스킬 사본 | \`${AGENT_SKILLS_DIR}/\` (capture-design, approve-baseline, check-ui) | Claude Code 밖의 AI 도구 | 보호 안 함 |`
    : '| 단계 스킬 | 플러그인으로 받는다. 복사하지 않는다 | Claude Code | 해당 없음 |';
}

function configNote(input: ReportInput): string {
  return input.kept.includes(CONFIG_TARGET) ? '그대로 둠' : '새로 만듦';
}

function installedTable(input: ReportInput): string {
  const rows = [
    `| 엔진과 Ariakit 정답지 | \`${ENGINE_TARGET}/\` | 설치 스크립트가 쓰고, 사람과 AI 가 명령으로 돌린다 | 보호 |`,
    `| 검사 설정 (${configNote(input)}) | \`${CONFIG_TARGET}\` | 사람 | 보호 |`,
    '| 승인한 기준과 승인 기록 (승인하면 생김) | `ui-harness/baseline.approved.json`, `ui-harness/approval.json` | 승인 명령 | 보호 |',
    '| 기준 제안 (캡처 뒤 생김) | `ui-harness/baseline.proposed.json` | AI | 보호 안 함 |',
    `| 지침 절 | \`${input.instructions}\` 의 web-ui-harness 표시 안 | 설치 스크립트가 쓰고 AI 가 읽는다 | 표시 안만 갱신 |`,
    ...hookRows(input.tools),
    skillRow(input),
    '| 검사 명령과 개발 의존성 | `package.json` (`uih:capture`, `uih:validate`, `uih:check`) | 사람, CI | 보호 안 함 |',
    '| 잰 값 폴더 제외 | `.gitignore` | 설치 스크립트 | 보호 안 함 |',
  ];
  return ['| 깐 것 | 자리 | 누가 쓰나 | 보호 |', '| --- | --- | --- | --- |', ...rows].join('\n');
}

function nextSteps(input: ReportInput): string {
  const hookTools = input.tools.filter((tool) => HOOK_FILES[tool] !== undefined);
  const restart = hookTools.map((tool) => TOOL_LABELS[tool]).join(', ');
  const steps = [
    '`npm install` 으로 개발 의존성(eslint, playwright 등)을 받는다. 설치 스크립트는 이 명령을 돌리지 않았다.',
    '`npx playwright install chromium` 으로 렌더 검사에 쓸 브라우저를 받는다.',
    ...(restart ? [`${restart} 를 다시 연다. 훅은 새로 열 때 읽힌다.${input.tools.includes('codex') ? ' Codex 는 처음 한 번 `/hooks` 에서 새 훅을 신뢰해야 돈다.' : ''}`] : []),
    `\`${CONFIG_TARGET}\` 의 시안 주소(\`design.url\`)와 검사할 화면 주소를 자기 프로젝트의 것으로 바꾼다. 이 파일은 보호 경로라 AI 는 고칠 수 없으니 사람이 직접 고친다.`,
    '시안과 개발 서버를 띄우고 AI 에게 `capture-design` 스킬로 시안을 재라고 한다. 승인은 사람이 터미널에서 `node tools/web-ui-harness/cli/index.mjs approve` 로 한다.',
  ];
  return steps.map((step, index) => `${index + 1}. ${step}`).join('\n');
}

export function formatChangeList(plans: readonly FilePlan[], dryRun: boolean): string {
  const lines = plans.map((plan) => `${plan.verb} ${plan.path}`);
  return [...lines, `${dryRun ? '바뀔 파일' : '바뀐 파일'} ${plans.length}개`].join('\n');
}

export function formatReport(input: ReportInput): string {
  const toolNames = input.tools.map((tool) => TOOL_LABELS[tool]).join(', ');
  const warnings = input.warnings.length > 0 ? `\n주의:\n${input.warnings.map((warning) => `- ${warning}`).join('\n')}\n` : '';
  return [
    `## web-ui-harness 설치 결과`,
    '',
    `\`${input.projectName}\` 에 web-ui-harness 를 깔았다. 바뀐 파일 ${input.plans.length}개, 지침 파일 \`${input.instructions}\`, AI 도구 ${toolNames}.`,
    warnings,
    '### 1. 깐 것',
    '',
    installedTable(input),
    '',
    '### 2. 흐름',
    '',
    FLOW_FIGURE,
    '',
    '### 3. 보호',
    '',
    GUARD_FIGURE,
    '',
    '### 4. 다음 할 일',
    '',
    nextSteps(input),
    '',
  ].join('\n');
}

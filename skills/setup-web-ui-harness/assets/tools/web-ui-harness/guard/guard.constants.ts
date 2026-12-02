// Protected places (architecture 2.2, CHECK-03). Paths are relative to the project root, in lower case.
export const PROTECTED_DIRECTORIES: readonly string[] = ['tools/web-ui-harness'];

export const PROTECTED_FILES: readonly string[] = [
  'ui-harness/config.json',
  'ui-harness/baseline.approved.json',
  'ui-harness/approval.json',
  // Hook files of each supported tool (architecture 8).
  '.claude/settings.json',
  '.claude/settings.local.json',
  '.codex/hooks.json',
  '.gemini/settings.json',
];

export const EXIT_ALLOW = 0;
// Exit code 2 blocks the call in Claude Code, Codex CLI and Gemini CLI. Other non-zero codes let it go on.
export const EXIT_BLOCK = 2;

export const WRITE_PATH_KEYS: readonly string[] = ['file_path', 'notebook_path', 'path', 'absolute_path', 'filePath'];

export const SHELL_WRAPPERS: readonly string[] = ['sh', 'bash', 'zsh', 'dash'];
export const COMMAND_PREFIXES: readonly string[] = ['sudo', 'env', 'command', 'nice', 'time', 'exec', 'nohup'];
export const PACKAGE_MANAGERS: readonly string[] = ['npm', 'pnpm', 'yarn', 'bun', 'npx'];
export const MAX_SHELL_NESTING = 3;

// Commands whose every path argument is written, moved or removed.
export const WRITES_ALL_ARGUMENTS: readonly string[] = ['tee', 'mv', 'touch', 'truncate', 'chmod', 'chown', 'rm', 'rmdir', 'unlink'];
// Of these, removing or moving a folder that holds a protected path also counts.
export const DESTRUCTIVE_COMMANDS: readonly string[] = ['mv', 'rm', 'rmdir', 'unlink'];
// Commands that write only their last argument (or the -t folder).
export const WRITES_DESTINATION: readonly string[] = ['cp', 'install', 'rsync', 'ln'];
export const IN_PLACE_EDITORS: readonly string[] = ['sed', 'perl'];

export const POLICY_ID = 'CHECK-03';

export const PATH_BLOCK_MESSAGE = (target: string): string =>
  `보호 경로에 쓰려 했습니다: ${target}. 승인한 기준과 검사 설정은 AI 가 통과하려고 고칠 수 없습니다(${POLICY_ID}). ` +
  '기준은 사람이 터미널에서 approve 로만 바꿉니다. 바꾸고 싶은 값은 제안으로 적고 사람에게 알리십시오.';

export const APPROVE_BLOCK_MESSAGE =
  `approve 명령은 AI 가 실행할 수 없습니다(${POLICY_ID}). 승인한 기준은 사람이 대화형 터미널에서 approve 로만 바꿉니다. ` +
  '기준 변경이 필요하면 baseline.proposed.json 에 제안을 적고 사람에게 승인을 요청하십시오.';

export const BROKEN_INPUT_MESSAGE =
  `훅 입력을 읽지 못해 막습니다(${POLICY_ID}). 보호 경로 쓰기인지 판단할 수 없으므로 통과시키지 않습니다. ` +
  '훅 설정과 도구 버전을 확인하십시오.';

export const UNKNOWN_TOOL_MESSAGE =
  `--tool 값이 claude, codex, gemini 가운데 하나여야 합니다(${POLICY_ID}). 훅 설정을 확인하십시오.`;

// Where the installer puts the hook, relative to the project root (architecture 2.2). The hook finds the root from
// its own place, so a tool whose working folder moved into a sub-folder is still judged against the right root.
export const INSTALLED_GUARD_SEGMENTS: readonly string[] = ['tools', 'web-ui-harness', 'guard'];

// Commands that change the working folder for the rest of a shell line, so a later relative write is judged from
// the new folder (`cd ui-harness && echo x > approval.json`).
export const CHANGE_DIRECTORY_COMMANDS: readonly string[] = ['cd', 'pushd'];

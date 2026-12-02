import { existsSync, readFileSync } from 'node:fs';
import { basename, join } from 'node:path';

import {
  AGENT_SKILLS_DIR,
  CODEX_CONFIG,
  CONFIG_SOURCE,
  CONFIG_TARGET,
  CURSOR_NO_HOOK_WARNING,
  ENGINE_SOURCE,
  ENGINE_TARGET,
  EXIT_NEEDS_INSTRUCTIONS,
  EXIT_UNPAIRED_MARKER,
  GUARD_FRAGMENT,
  HOOK_FILES,
  INSTRUCTION_FILES,
  DEFAULT_TOOL,
  SKILLS_ROOT,
  STAGE_SKILLS,
  TEMPLATES_DIR,
  TOOLS,
} from './install.constants.ts';
import { InstallError } from './install.types.ts';
import type { FilePlan, InstallOptions, InstructionsFile, JsonObject, StepResult, ToolName } from './install.types.ts';
import { addCodexFallback, addGeminiContextFile, mergeGitignore, mergeHookSettings, mergePackage } from './install-merge.utils.ts';
import {
  applyInstructionsBlock,
  compact,
  detectJsonStyle,
  findUnpairedMarker,
  listFiles,
  parseJsonFile,
  planWrite,
  readIfExists,
  skipEngineExtras,
  stringifyJson,
} from './install.utils.ts';

const NOTHING: StepResult = { plans: [], kept: [], warnings: [] };

function readTemplateJson(name: string): JsonObject {
  return JSON.parse(readFileSync(join(TEMPLATES_DIR, name), 'utf8')) as JsonObject;
}

// A JSON write that leaves the file alone when the merge changed nothing, so a user's own formatting is not rewritten.
function planJson(project: string, path: string, existing: JsonObject | undefined, merged: JsonObject): FilePlan | undefined {
  if (existing && JSON.stringify(existing) === JSON.stringify(merged)) return undefined;
  return planWrite(project, path, stringifyJson(merged, detectJsonStyle(project, path)));
}

// Tools asked for plus those already carrying our hook, in the order of TOOLS; Claude Code when there are none.
export function resolveTools(project: string, requested: readonly ToolName[]): readonly ToolName[] {
  const installed = TOOLS.filter((tool) => {
    const target = HOOK_FILES[tool]?.target;
    return target !== undefined && (readIfExists(join(project, target))?.toString('utf8').includes(GUARD_FRAGMENT) ?? false);
  });
  const wanted = TOOLS.filter((tool) => requested.includes(tool) || installed.includes(tool));
  return wanted.length > 0 ? wanted : [DEFAULT_TOOL];
}

export function resolveInstructions(project: string, requested: InstructionsFile | undefined): InstructionsFile {
  const chosen = requested ?? INSTRUCTION_FILES.find((name) => existsSync(join(project, name)));
  if (!chosen) {
    throw new InstallError(
      '이 프로젝트에는 CLAUDE.md 도 AGENTS.md 도 없습니다. 어느 쪽을 만들지 정한 뒤 --instructions CLAUDE.md 나 --instructions AGENTS.md 를 붙여 다시 돌리십시오.',
      EXIT_NEEDS_INSTRUCTIONS,
    );
  }
  return chosen;
}

export function engineStep(project: string): StepResult {
  const files = listFiles(ENGINE_SOURCE, skipEngineExtras);
  const plans = compact(files.map((file) => planWrite(project, `${ENGINE_TARGET}/${file}`, readFileSync(join(ENGINE_SOURCE, file)))));
  return { ...NOTHING, plans };
}

// The settings template is written only when the project has none; the user's own settings and approvals stay.
export function configStep(project: string): StepResult {
  if (existsSync(join(project, CONFIG_TARGET))) return { ...NOTHING, kept: [CONFIG_TARGET] };
  const plan = planWrite(project, CONFIG_TARGET, readFileSync(CONFIG_SOURCE));
  return { ...NOTHING, plans: compact([plan]) };
}

export function instructionsStep(project: string, name: InstructionsFile): StepResult {
  const existing = readIfExists(join(project, name))?.toString('utf8');
  const unpaired = existing === undefined ? undefined : findUnpairedMarker(existing, name);
  if (unpaired) {
    throw new InstallError(`${unpaired} 에 짝이 되는 시작이나 끝 표시가 없습니다. 남은 표시를 고치거나 지운 뒤 다시 돌리십시오. 아무것도 쓰지 않았습니다.`, EXIT_UNPAIRED_MARKER);
  }
  const block = readFileSync(join(TEMPLATES_DIR, 'claude-block.md'), 'utf8');
  return { ...NOTHING, plans: compact([planWrite(project, name, applyInstructionsBlock(existing, block))]) };
}

function hookStep(project: string, tool: ToolName, instructions: InstructionsFile): StepResult {
  const hookFile = HOOK_FILES[tool];
  if (!hookFile) return { ...NOTHING, warnings: [CURSOR_NO_HOOK_WARNING] };
  const existing = parseJsonFile(project, hookFile.target);
  const merged = mergeHookSettings(existing, readTemplateJson(hookFile.template));
  const finished = tool === 'gemini' ? addGeminiContextFile(merged, instructions) : merged;
  return { ...NOTHING, plans: compact([planJson(project, hookFile.target, existing, finished)]) };
}

function codexConfigStep(project: string, instructions: InstructionsFile): StepResult {
  if (instructions !== 'CLAUDE.md') return NOTHING;
  const existing = readIfExists(join(project, CODEX_CONFIG))?.toString('utf8') ?? '';
  const { text, warning } = addCodexFallback(existing, instructions);
  return { ...NOTHING, plans: compact([planWrite(project, CODEX_CONFIG, text)]), warnings: warning ? [warning] : [] };
}

export function toolsStep(project: string, tools: readonly ToolName[], instructions: InstructionsFile): StepResult {
  const steps = [
    ...tools.map((tool) => hookStep(project, tool, instructions)),
    ...(tools.includes('codex') ? [codexConfigStep(project, instructions)] : []),
    ...(tools.includes('cursor') && instructions !== 'AGENTS.md'
      ? [{ ...NOTHING, warnings: [`Cursor 는 AGENTS.md 를 읽는다. 지침 절이 ${instructions} 에 있어 Cursor 가 읽지 못할 수 있다.`] }]
      : []),
  ];
  return combine(steps);
}

// Tools other than Claude Code get the stage skills as files; Claude Code gets them from the plugin.
export function stageSkillsStep(project: string, tools: readonly ToolName[]): StepResult {
  if (tools.every((tool) => tool === 'claude')) return NOTHING;
  const steps = STAGE_SKILLS.map((skill): StepResult => {
    const source = join(SKILLS_ROOT, skill);
    if (!existsSync(source)) {
      return { ...NOTHING, warnings: [`단계 스킬 ${skill} 폴더를 찾지 못해 ${AGENT_SKILLS_DIR}/${skill} 를 복사하지 못했다. 스킬 묶음 전체를 받은 뒤 다시 돌리십시오.`] };
    }
    const plans = compact(listFiles(source).map((file) => planWrite(project, `${AGENT_SKILLS_DIR}/${skill}/${file}`, readFileSync(join(source, file)))));
    return { ...NOTHING, plans };
  });
  return combine(steps);
}

export function packageStep(project: string): StepResult {
  const template = readTemplateJson('package-scripts.json');
  const existing = parseJsonFile(project, 'package.json');
  if (!existing) {
    const created = { name: basename(project).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'project', private: true, ...template };
    const plan = planWrite(project, 'package.json', stringifyJson(created, { indent: '  ', finalNewline: true }));
    return { ...NOTHING, plans: compact([plan]) };
  }
  const merge = mergePackage(existing, template);
  if (merge.addedScripts.length + merge.addedDevDependencies.length === 0) return NOTHING;
  return { ...NOTHING, plans: compact([planJson(project, 'package.json', existing, merge.value)]) };
}

export function gitignoreStep(project: string): StepResult {
  const existing = readIfExists(join(project, '.gitignore'))?.toString('utf8') ?? '';
  const merged = mergeGitignore(existing, readFileSync(join(TEMPLATES_DIR, 'gitignore.txt'), 'utf8'));
  return { ...NOTHING, plans: merged === existing ? [] : compact([planWrite(project, '.gitignore', merged)]) };
}

export function combine(steps: readonly StepResult[]): StepResult {
  return {
    plans: steps.flatMap((step) => step.plans),
    kept: steps.flatMap((step) => step.kept),
    warnings: steps.flatMap((step) => step.warnings),
  };
}

export function planInstall(options: InstallOptions, tools: readonly ToolName[], instructions: InstructionsFile): StepResult {
  const { project } = options;
  return combine([
    engineStep(project),
    configStep(project),
    instructionsStep(project, instructions),
    toolsStep(project, tools, instructions),
    stageSkillsStep(project, tools),
    packageStep(project),
    gitignoreStep(project),
  ]);
}

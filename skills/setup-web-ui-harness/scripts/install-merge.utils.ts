import { CODEX_FALLBACK_KEY, GEMINI_DEFAULT_CONTEXT, GUARD_FRAGMENT } from './install.constants.ts';
import type { HookTemplateGroup, InstructionsFile, JsonObject } from './install.types.ts';

function isRecord(value: unknown): value is JsonObject {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isOurHook(hook: unknown): boolean {
  return JSON.stringify(hook).includes(GUARD_FRAGMENT);
}

function groupsOf(value: unknown): readonly HookTemplateGroup[] {
  return Array.isArray(value) ? (value as HookTemplateGroup[]) : [];
}

function withoutOurHooks(group: HookTemplateGroup): HookTemplateGroup | undefined {
  const hooks = group.hooks;
  if (!Array.isArray(hooks) || !hooks.some(isOurHook)) return group;
  const remaining = hooks.filter((hook) => !isOurHook(hook));
  return remaining.length > 0 ? { ...group, hooks: remaining } : undefined;
}

// Puts our groups where our hook already is (so the user's hook order survives a re-run), or after the others.
function mergeEvent(existing: readonly HookTemplateGroup[], ours: readonly HookTemplateGroup[]): readonly HookTemplateGroup[] {
  const firstOurs = existing.findIndex((group) => Array.isArray(group.hooks) && group.hooks.some(isOurHook));
  if (firstOurs < 0) return [...existing, ...ours];
  return existing.flatMap((group, index) => {
    const kept = withoutOurHooks(group);
    const keptGroups = kept ? [kept] : [];
    return index === firstOurs ? [...ours, ...keptGroups] : keptGroups;
  });
}

// The tool's hook settings with our hooks added once; every other key and hook is returned untouched.
export function mergeHookSettings(existing: JsonObject | undefined, template: JsonObject): JsonObject {
  const base = existing ?? {};
  const baseHooks = isRecord(base.hooks) ? base.hooks : {};
  const templateHooks = isRecord(template.hooks) ? template.hooks : {};
  const merged = Object.fromEntries(
    Object.entries(templateHooks).map(([event, ours]) => [event, mergeEvent(groupsOf(baseHooks[event]), groupsOf(ours))]),
  );
  const defaults = Object.fromEntries(Object.entries(template).filter(([key]) => key !== 'hooks'));
  return { ...defaults, ...base, hooks: { ...baseHooks, ...merged } };
}

// Gemini CLI reads GEMINI.md unless context.fileName names other files; add the instructions file to that list.
export function addGeminiContextFile(settings: JsonObject, instructions: InstructionsFile): JsonObject {
  const context = isRecord(settings.context) ? settings.context : {};
  const current = context.fileName ?? GEMINI_DEFAULT_CONTEXT;
  const names = typeof current === 'string' ? [current] : Array.isArray(current) ? (current as string[]) : [GEMINI_DEFAULT_CONTEXT];
  if (names.includes(instructions)) return settings;
  return { ...settings, context: { ...context, fileName: [...names, instructions] } };
}

// Codex reads AGENTS.md. When CLAUDE.md holds the block, name it as the fallback in the project config. A top-level key
// has to come before any table, so a new line goes first. Returns the new text, or a warning when the user's line lacks it.
export function addCodexFallback(text: string, instructions: InstructionsFile): { readonly text: string; readonly warning?: string } {
  const line = text.split('\n').find((candidate) => candidate.trim().startsWith(CODEX_FALLBACK_KEY));
  if (line === undefined) return { text: `${CODEX_FALLBACK_KEY} = ["${instructions}"]\n${text}` };
  if (line.includes(instructions)) return { text };
  return { text, warning: `.codex/config.toml 의 ${CODEX_FALLBACK_KEY} 에 "${instructions}" 를 더해야 Codex 가 지침 절을 읽는다.` };
}

export interface PackageMerge {
  readonly value: JsonObject;
  readonly addedScripts: readonly string[];
  readonly addedDevDependencies: readonly string[];
}

function missingEntries(wanted: JsonObject, present: readonly JsonObject[]): readonly [string, unknown][] {
  return Object.entries(wanted).filter(([name]) => present.every((group) => !(name in group)));
}

// Adds our scripts and devDependencies when the project does not already have them. Nothing existing is replaced.
export function mergePackage(existing: JsonObject, template: JsonObject): PackageMerge {
  const scripts = isRecord(existing.scripts) ? existing.scripts : {};
  const devDependencies = isRecord(existing.devDependencies) ? existing.devDependencies : {};
  const dependencies = isRecord(existing.dependencies) ? existing.dependencies : {};
  const newScripts = missingEntries(isRecord(template.scripts) ? template.scripts : {}, [scripts]);
  const newDevDependencies = missingEntries(isRecord(template.devDependencies) ? template.devDependencies : {}, [devDependencies, dependencies]);
  const sortedDevDependencies = Object.fromEntries(
    [...Object.entries(devDependencies), ...newDevDependencies].sort(([left], [right]) => left.localeCompare(right)),
  );
  const value: JsonObject = {
    ...existing,
    ...(newScripts.length > 0 || 'scripts' in existing ? { scripts: { ...scripts, ...Object.fromEntries(newScripts) } } : {}),
    ...(newDevDependencies.length > 0 || 'devDependencies' in existing ? { devDependencies: sortedDevDependencies } : {}),
  };
  return { value, addedScripts: newScripts.map(([name]) => name), addedDevDependencies: newDevDependencies.map(([name]) => name) };
}

// Lines of the template that the .gitignore lacks, with the template's comment lines in front when anything is added.
export function mergeGitignore(existing: string, template: string): string {
  const have = new Set(existing.split('\n').map((line) => line.trim()));
  const lines = template.split('\n').filter((line) => line.trim() !== '');
  const missing = lines.filter((line) => !line.startsWith('#') && !have.has(line.trim()));
  if (missing.length === 0) return existing;
  const header = lines.filter((line) => line.startsWith('#') && !have.has(line.trim()));
  const separator = existing === '' ? '' : `${existing.endsWith('\n') ? '' : '\n'}\n`;
  return `${existing}${separator}${[...header, ...missing].join('\n')}\n`;
}

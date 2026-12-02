import { relative, sep } from 'node:path';

import type { HarnessLintResult } from '../lint/lint-run.types.ts';
import {
  DEFAULT_LINT_FIX,
  DEFAULT_LINT_POLICIES,
  FIX_MARKER,
  LINT_RULE_FIXES,
  NO_LOCATION_LABEL,
  PARSE_ERROR_FIX,
  PARSE_ERROR_POLICIES,
  PARSE_ERROR_RULE,
  POLICY_PATTERN,
  SEVERITY_LABEL,
  STAGE_LABELS,
} from './report.constants.ts';
import type { CheckStage, FindingLocation, HarnessFinding } from './report.types.ts';

interface SplitMessage {
  message: string;
  fix: string | undefined;
}

// A lint message may carry its fix after "고치는 법:". Split them so the report prints each on its own line.
function splitFix(text: string): SplitMessage {
  const at = text.indexOf(FIX_MARKER);
  if (at < 0) return { message: text.trim(), fix: undefined };
  return { message: text.slice(0, at).trim(), fix: text.slice(at + FIX_MARKER.length).trim() };
}

function policiesOf(text: string): string[] {
  return [...new Set(text.match(POLICY_PATTERN) ?? [])];
}

// Turns ESLint results into findings. Every message becomes one finding with a policy and a fix (architecture 5.5, step 6).
export function lintResultsToFindings(results: readonly HarnessLintResult[], projectRoot: string): HarnessFinding[] {
  return results.flatMap((result) => {
    const file = relative(projectRoot, result.filePath).split(sep).join('/');
    return result.messages.map((entry): HarnessFinding => {
      const split = splitFix(entry.message);
      const rule = entry.ruleId ?? PARSE_ERROR_RULE;
      const named = policiesOf(entry.message);
      const policies = named.length > 0 ? named : entry.ruleId === null ? [...PARSE_ERROR_POLICIES] : [...DEFAULT_LINT_POLICIES];
      const fallbackFix = entry.ruleId === null ? PARSE_ERROR_FIX : (LINT_RULE_FIXES[rule] ?? DEFAULT_LINT_FIX);
      return {
        stage: 'lint',
        rule,
        policies,
        message: split.message,
        fix: split.fix ?? fallbackFix,
        location: { file, line: entry.line, column: entry.column },
      };
    });
  });
}

function locationHeading(location: FindingLocation): string {
  return location.file ?? location.url ?? NO_LOCATION_LABEL;
}

function locationPosition(location: FindingLocation): string {
  if (location.file !== undefined) return `${location.line ?? 0}:${location.column ?? 0}`;
  return location.width === undefined ? '' : `너비 ${location.width}px`;
}

function findingLines(finding: HarnessFinding): string[] {
  const position = locationPosition(finding.location);
  const selector = finding.location.selector === undefined ? '' : ` (선택자: ${finding.location.selector})`;
  const head = [position, SEVERITY_LABEL, finding.rule, `[${finding.policies.join(', ')}]`].filter((part) => part !== '').join('  ');
  return [`  ${head}  ${finding.message}${selector}`, `    고치는 법: ${finding.fix}`];
}

// The lint-like report: findings grouped by file or screen address, then a summary line. Group order follows first appearance.
export function formatReport(findings: readonly HarnessFinding[], stages: readonly CheckStage[] = []): string {
  const groups = new Map<string, HarnessFinding[]>();
  for (const finding of findings) {
    const heading = locationHeading(finding.location);
    groups.set(heading, [...(groups.get(heading) ?? []), finding]);
  }
  const lines: string[] = [];
  for (const [heading, group] of groups) {
    lines.push(heading, ...group.flatMap(findingLines), '');
  }
  if (stages.length > 0) lines.push(`실행한 단계: ${stages.map((stage) => STAGE_LABELS[stage]).join(' > ')}`);
  lines.push(findings.length === 0 ? '검사 통과: 오류 0개' : `검사 실패: 오류 ${findings.length}개`, '');
  return lines.join('\n');
}

// 1 when any error was found, 0 otherwise (architecture 5.5, step 6).
export function exitCodeFor(findings: readonly HarnessFinding[]): number {
  return findings.length > 0 ? 1 : 0;
}

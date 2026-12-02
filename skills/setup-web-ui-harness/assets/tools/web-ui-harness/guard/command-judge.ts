import { resolve } from 'node:path';

import {
  APPROVE_BLOCK_MESSAGE,
  CHANGE_DIRECTORY_COMMANDS,
  COMMAND_PREFIXES,
  DESTRUCTIVE_COMMANDS,
  IN_PLACE_EDITORS,
  MAX_SHELL_NESTING,
  PACKAGE_MANAGERS,
  PATH_BLOCK_MESSAGE,
  SHELL_WRAPPERS,
  WRITES_ALL_ARGUMENTS,
  WRITES_DESTINATION,
} from './guard.constants.ts';
import type { Verdict } from './guard.types.ts';
import { isFlag, lastItem, splitSegments, tokenize } from './guard.utils.ts';
import { isProtectedPath, touchesProtectedPath } from './protected-path.ts';

const HARNESS_ENTRY = /harness|(^|\/)(index\.mjs|main\.ts)$/;
const REDIRECT_TARGET = /(?<!>)>>?\s*([^\s;&|<>]+)/g;
const PATCH_FILE_HEADER = /^\*\*\* (?:Update|Add|Delete) File: (.+)$|^\*\*\* Move to: (.+)$/gm;

function blocked(reason: string): Verdict {
  return { reason };
}

function runsApprove(tokens: readonly string[]): boolean {
  const first = tokens[0] ?? '';
  if (PACKAGE_MANAGERS.includes(first)) {
    const script = tokens[1] === 'run' || tokens[1] === 'run-script' ? tokens[2] : tokens[1];
    if (script === 'approve') return true;
  }
  return tokens.some((token, index) => {
    if (/^[\w.-]*harness[\w.-]*:approve$/.test(token) || /^approve[:-][\w.-]*harness/.test(token)) return true;
    return token === 'approve' && tokens.slice(0, index).some((earlier) => HARNESS_ENTRY.test(earlier));
  });
}

// Index of the command word: skips sudo, env, VAR=value and similar prefixes.
function commandIndex(tokens: readonly string[]): number {
  const index = tokens.findIndex((token) => !COMMAND_PREFIXES.includes(token) && !/^\w+=/.test(token) && !isFlag(token));
  return index;
}

function pathArguments(tokens: readonly string[]): string[] {
  return tokens.filter((token) => !isFlag(token));
}

// Destination folder or file of cp, mv and similar, plus the file each source would become inside a destination folder.
function destinationTargets(tokens: readonly string[]): string[] {
  const targetFlagIndex = tokens.findIndex((token) => token === '-t');
  const longFlag = tokens.find((token) => token.startsWith('--target-directory='));
  const folderFlag = targetFlagIndex >= 0 ? tokens[targetFlagIndex + 1] : longFlag?.slice('--target-directory='.length);
  const plain = pathArguments(tokens).filter((token) => token !== folderFlag);
  const destination = folderFlag ?? lastItem(plain);
  if (destination === undefined) return [];
  const sources = folderFlag === undefined ? plain.slice(0, -1) : plain;
  return [destination, ...sources.map((source) => `${destination}/${source.split('/').pop()}`)];
}

function isInPlaceFlag(token: string): boolean {
  return token === '--in-place' || token.startsWith('--in-place=') || (/^-[A-Za-z]*i/.test(token) && !token.startsWith('--'));
}

// The paths a single simple command writes, for the commands this guard knows.
function writtenPaths(tokens: readonly string[]): { paths: string[]; destructive: boolean } {
  const at = commandIndex(tokens);
  if (at < 0) return { paths: [], destructive: false };
  const name = (tokens[at] as string).split('/').pop() as string;
  const args = tokens.slice(at + 1);
  if (WRITES_ALL_ARGUMENTS.includes(name)) {
    const extra = name === 'mv' ? destinationTargets(args) : [];
    return { paths: [...pathArguments(args), ...extra], destructive: DESTRUCTIVE_COMMANDS.includes(name) };
  }
  if (WRITES_DESTINATION.includes(name)) return { paths: destinationTargets(args), destructive: false };
  if (IN_PLACE_EDITORS.includes(name) && args.some(isInPlaceFlag)) return { paths: pathArguments(args), destructive: false };
  if (name === 'dd') {
    return { paths: args.filter((arg) => arg.startsWith('of=')).map((arg) => arg.slice(3)), destructive: false };
  }
  return { paths: [], destructive: false };
}

function judgeSegment(segment: string, cwd: string, root: string, depth: number): Verdict | null {
  for (const match of segment.matchAll(REDIRECT_TARGET)) {
    const target = (match[1] as string).replace(/["'`()]/g, '');
    if (isProtectedPath(target, cwd, root)) return blocked(PATH_BLOCK_MESSAGE(target));
  }
  const tokens = tokenize(segment);
  if (runsApprove(tokens)) return blocked(APPROVE_BLOCK_MESSAGE);

  const at = commandIndex(tokens);
  const name = at >= 0 ? ((tokens[at] as string).split('/').pop() as string) : '';
  if (SHELL_WRAPPERS.includes(name) && depth < MAX_SHELL_NESTING) {
    const flagAt = tokens.indexOf('-c');
    if (flagAt >= 0) return judgeLine(tokens.slice(flagAt + 1).join(' '), cwd, root, depth + 1);
  }

  const { paths, destructive } = writtenPaths(tokens);
  const hit = paths.find((path) => (destructive ? touchesProtectedPath(path, cwd, root) : isProtectedPath(path, cwd, root)));
  return hit === undefined ? null : blocked(PATH_BLOCK_MESSAGE(hit));
}

function judgePatchHeaders(command: string, cwd: string, root: string): Verdict | null {
  for (const match of command.matchAll(PATCH_FILE_HEADER)) {
    const target = (match[1] ?? match[2] ?? '').trim();
    if (isProtectedPath(target, cwd, root)) return blocked(PATH_BLOCK_MESSAGE(target));
  }
  return null;
}

// The working folder after a `cd <folder>` segment, or the same folder for any other segment. A target with a
// variable or `~` cannot be read, so the folder stays as it was (a known limit of reading shell text).
function folderAfter(segment: string, cwd: string, root: string): string {
  const tokens = tokenize(segment);
  if (!CHANGE_DIRECTORY_COMMANDS.includes(tokens[0] ?? '')) return cwd;
  const target = tokens.slice(1).find((token) => !isFlag(token));
  if (target === undefined || target.includes('$') || target.startsWith('~')) return cwd;
  return resolve(root, cwd, target);
}

function judgeLine(command: string, cwd: string, root: string, depth: number): Verdict | null {
  const patchVerdict = judgePatchHeaders(command, cwd, root);
  if (patchVerdict) return patchVerdict;
  let folder = cwd;
  for (const segment of splitSegments(command)) {
    const verdict = judgeSegment(segment, folder, root, depth);
    if (verdict) return verdict;
    folder = folderAfter(segment, folder, root);
  }
  return null;
}

// Blocks a shell command that runs approve or writes a protected path in the usual ways (redirect, tee, cp, mv, rm,
// sed -i, dd of=). Other shell tricks (variables, scripts, other interpreters) are not seen.
export function judgeCommand(command: string, cwd: string, root: string): Verdict | null {
  return judgeLine(command, cwd, root, 0);
}

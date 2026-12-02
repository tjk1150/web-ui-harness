import { isAbsolute, relative, resolve, sep } from 'node:path';

import { PROTECTED_DIRECTORIES, PROTECTED_FILES } from './guard.constants.ts';
import { canonicalPath } from './guard.utils.ts';

// Path of the candidate inside the project root, lower-cased (macOS and Windows disks ignore case), or undefined
// when it is empty, holds a shell variable, or lies outside the root.
function insideRoot(candidate: string, cwd: string, root: string): string | undefined {
  if (candidate === '' || candidate.includes('$')) return undefined;
  const absoluteRoot = canonicalPath(root);
  const base = isAbsolute(cwd) ? resolve(cwd) : resolve(absoluteRoot, cwd);
  const target = canonicalPath(resolve(base, candidate));
  const inside = relative(absoluteRoot, target);
  if (inside === '..' || inside.startsWith(`..${sep}`) || isAbsolute(inside)) return undefined;
  return inside.split(sep).join('/').toLowerCase();
}

function isUnder(inside: string, directory: string): boolean {
  return inside === directory || inside.startsWith(`${directory}/`);
}

// True when writing to the path changes a protected file or folder (CHECK-03).
export function isProtectedPath(candidate: string, cwd: string, root: string): boolean {
  const inside = insideRoot(candidate, cwd, root);
  if (inside === undefined) return false;
  return PROTECTED_DIRECTORIES.some((directory) => isUnder(inside, directory)) || PROTECTED_FILES.includes(inside);
}

// True when the path is protected, or is a folder that holds a protected path (so rm -rf of it removes one).
export function touchesProtectedPath(candidate: string, cwd: string, root: string): boolean {
  if (isProtectedPath(candidate, cwd, root)) return true;
  const inside = insideRoot(candidate, cwd, root);
  if (inside === undefined) return false;
  const entries = [...PROTECTED_DIRECTORIES, ...PROTECTED_FILES];
  return inside === '' || entries.some((entry) => isUnder(entry, inside));
}

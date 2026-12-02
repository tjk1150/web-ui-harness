// Plain JavaScript on purpose: this file must load on Node versions that cannot read .ts files.
import { MIN_NODE_VERSION } from './node-gate.constants.mjs';

function parseVersion(version) {
  return String(version).replace(/^v/, '').split('.').map((part) => Number.parseInt(part, 10) || 0);
}

function isAtLeast(version, minimum) {
  const actual = parseVersion(version);
  const wanted = parseVersion(minimum);
  for (let index = 0; index < wanted.length; index += 1) {
    const difference = (actual[index] ?? 0) - wanted[index];
    if (difference !== 0) return difference > 0;
  }
  return true;
}

// Returns null when the version can run the engine, or the message to show when it cannot.
export function checkNodeVersion(version) {
  if (isAtLeast(version, MIN_NODE_VERSION)) return null;
  return `web-ui-harness 는 Node ${MIN_NODE_VERSION} 이상이 필요합니다. 지금 판은 ${version} 입니다. Node 를 올린 뒤 다시 실행하십시오.`;
}

import { fileURLToPath } from 'node:url';

export const REFERENCE_DIR = fileURLToPath(new URL('../reference/ariakit', import.meta.url));

export const HASH_RULE = '승인 해시';
export const HASH_FIX = '기준 파일을 승인한 상태로 되돌리세요. 기준을 바꾸려면 사람이 자기 터미널에서 approve 명령으로 승인합니다';
export const HASH_POLICIES: readonly string[] = ['CHECK-03'];

export const CONTRACT_RULE = '계약 충돌';
export const CONTRACT_FIX = '승인한 기준과 정답지의 관계가 어긋납니다. 사람이 approve 명령으로 충돌을 다시 풀어 승인하세요';

import { existsSync, statSync } from 'node:fs';
import { isAbsolute, join, normalize, sep } from 'node:path';

import type { FormatProblem, JsonObject } from '../core/format.types.ts';
import {
  checkKnownKeys,
  FormatError,
  formatProblem,
  isNonEmptyString,
  isRecord,
  joinField,
  readJsonFile,
  requireArray,
  requireRecord,
  requireString,
} from '../core/format.utils.ts';
import { ALLOWED_URL_PROTOCOLS, CONFIG_KEYS, CONFIG_PATH, LAYER_NAMES, STATE_ACTION_FIELDS, STATE_NAME_PATTERN } from './config.constants.ts';
import { STATE_EVIDENCE_PATTERN } from '../baseline/baseline.constants.ts';
import type { DesignState, HarnessConfig } from './config.types.ts';

function checkUrl(value: string | undefined, file: string, field: string, problems: FormatProblem[]): void {
  if (value === undefined) return;
  let parsed: URL;
  try {
    parsed = new URL(value);
  } catch {
    problems.push({ file, field, message: `주소가 아닙니다: ${value}` });
    return;
  }
  if (!ALLOWED_URL_PROTOCOLS.includes(parsed.protocol)) {
    problems.push({ file, field, message: `${ALLOWED_URL_PROTOCOLS.join(', ')} 주소만 씁니다: ${value}` });
  }
}

function checkUrlHolder(config: JsonObject, key: string, file: string, problems: FormatProblem[], extraKeys: string[] = []): JsonObject | undefined {
  const holder = requireRecord(config, key, { file, field: '' }, problems);
  if (!holder) return undefined;
  checkKnownKeys(holder, ['url', ...extraKeys], { file, field: key }, problems);
  checkUrl(requireString(holder, 'url', { file, field: key }, problems), file, `${key}.url`, problems);
  return holder;
}

function checkStateAction(action: unknown, field: string, file: string, problems: FormatProblem[]): void {
  const kinds = Object.keys(STATE_ACTION_FIELDS) as (keyof typeof STATE_ACTION_FIELDS)[];
  const kind = isRecord(action) ? kinds.find((name) => name in action) : undefined;
  if (!isRecord(action) || kind === undefined) {
    problems.push({ file, field, message: `${kinds.join(', ')} 가운데 한 동작이어야 합니다`, policy: 'BASE-01' });
    return;
  }
  checkKnownKeys(action, STATE_ACTION_FIELDS[kind], { file, field }, problems);
  for (const name of STATE_ACTION_FIELDS[kind]) {
    const value = action[name];
    const valid = name === 'value' ? typeof value === 'string' : isNonEmptyString(value);
    if (!valid) problems.push({ file, field: joinField(field, name), message: name === 'value' ? '글자여야 합니다' : '빈 글자일 수 없습니다', policy: 'BASE-01' });
  }
}

// design.states (BASE-01): each state has a file-safe name, unique in the list, and at least one action.
export function checkDesignStates(design: JsonObject, file: string = CONFIG_PATH): FormatProblem[] {
  const problems: FormatProblem[] = [];
  if (design.states === undefined) return problems;
  if (!Array.isArray(design.states)) return [{ file, field: 'design.states', message: '상태의 배열이어야 합니다', policy: 'BASE-01' }];
  const names = new Set<string>();
  design.states.forEach((state, index) => {
    const field = joinField('design.states', index);
    if (!isRecord(state)) {
      problems.push({ file, field, message: '객체여야 합니다', policy: 'BASE-01' });
      return;
    }
    checkKnownKeys(state, ['name', 'actions'], { file, field }, problems);
    const name = state.name;
    if (!isNonEmptyString(name) || !STATE_NAME_PATTERN.test(name)) {
      problems.push({ file, field: joinField(field, 'name'), message: '글자, 숫자, -, _ 로만 된 이름이어야 합니다', policy: 'BASE-01' });
    } else if (names.has(name)) {
      problems.push({ file, field: joinField(field, 'name'), message: `이미 있는 상태 이름입니다: ${name}`, policy: 'BASE-01' });
    } else names.add(name);
    const actions = state.actions;
    if (!Array.isArray(actions) || actions.length === 0) {
      problems.push({ file, field: joinField(field, 'actions'), message: '동작이 하나 이상 있어야 합니다', policy: 'BASE-01' });
      return;
    }
    actions.forEach((action, actionIndex) => checkStateAction(action, joinField(joinField(field, 'actions'), actionIndex), file, problems));
  });
  return problems;
}

// design.waitMs (BASE-01, D-048): how long capture waits after opening the page and doing a state's actions, before it
// stops animations. A whole number of milliseconds, 0 or more.
export function checkDesignWait(design: JsonObject, file: string = CONFIG_PATH): FormatProblem[] {
  const value = design.waitMs;
  if (value === undefined || (typeof value === 'number' && Number.isInteger(value) && value >= 0)) return [];
  return [{ file, field: 'design.waitMs', message: '0 이상의 정수(밀리초)여야 합니다', policy: 'BASE-01' }];
}

function checkScreens(config: JsonObject, file: string, problems: FormatProblem[]): void {
  const screens = requireArray(config, 'screens', { file, field: '' }, problems, { nonEmpty: true });
  screens?.forEach((screen, index) => {
    const field = joinField('screens', index);
    if (!isRecord(screen)) {
      problems.push({ file, field, message: '객체여야 합니다' });
      return;
    }
    checkKnownKeys(screen, ['name', 'url', 'widths'], { file, field }, problems);
    requireString(screen, 'name', { file, field }, problems);
    checkUrl(requireString(screen, 'url', { file, field }, problems), file, joinField(field, 'url'), problems);
    const widths = requireArray(screen, 'widths', { file, field }, problems, { nonEmpty: true });
    widths?.forEach((width, widthIndex) => {
      if (!Number.isInteger(width) || (width as number) <= 0) {
        problems.push({ file, field: joinField(joinField(field, 'widths'), widthIndex), message: `양의 정수 px 여야 합니다: ${String(width)}` });
      }
    });
  });
}

function checkLayers(config: JsonObject, file: string, problems: FormatProblem[]): void {
  const layers = requireRecord(config, 'layers', { file, field: '', policy: 'CHECK-04' }, problems);
  if (!layers) return;
  if (Object.keys(layers).length === 0) {
    problems.push({ file, field: 'layers', message: '컴포넌트가 하나 이상 있어야 합니다', policy: 'CHECK-04' });
  }
  for (const [component, value] of Object.entries(layers)) {
    const field = joinField('layers', component);
    if (!isRecord(value)) {
      problems.push({ file, field, message: '객체여야 합니다', policy: 'CHECK-04' });
      continue;
    }
    checkKnownKeys(value, LAYER_NAMES, { file, field }, problems);
    for (const layer of LAYER_NAMES) {
      const paths = requireArray(value, layer, { file, field, policy: 'CHECK-04' }, problems, { nonEmpty: true });
      paths?.forEach((path, index) => {
        if (!isNonEmptyString(path)) {
          problems.push({ file, field: joinField(joinField(field, layer), index), message: '파일 경로 글자여야 합니다', policy: 'CHECK-04' });
        }
      });
    }
  }
}

// Checks the shape only. Returns every problem, so one run names all missing fields.
export function checkConfigShape(value: unknown, file: string = CONFIG_PATH): FormatProblem[] {
  const problems: FormatProblem[] = [];
  if (!isRecord(value)) {
    problems.push({ file, field: '', message: '객체여야 합니다' });
    return problems;
  }
  checkKnownKeys(value, CONFIG_KEYS, { file, field: '' }, problems);
  const design = checkUrlHolder(value, 'design', file, problems, ['states', 'waitMs']);
  if (design) problems.push(...checkDesignStates(design, file), ...checkDesignWait(design, file));
  checkScreens(value, file, problems);
  checkUrlHolder(value, 'specimen', file, problems);
  checkLayers(value, file, problems);
  return problems;
}

function isInsideProject(relativePath: string): boolean {
  if (isAbsolute(relativePath)) return false;
  const normalized = normalize(relativePath);
  return normalized !== '..' && !normalized.startsWith(`..${sep}`);
}

function checkLayerFiles(config: HarnessConfig, projectRoot: string, file: string): FormatProblem[] {
  const problems: FormatProblem[] = [];
  for (const [component, layers] of Object.entries(config.layers)) {
    for (const layer of LAYER_NAMES) {
      layers[layer].forEach((path, index) => {
        const field = `layers.${component}.${layer}[${index}]`;
        if (!isInsideProject(path)) {
          problems.push({ file, field, message: `프로젝트 안의 상대 경로여야 합니다: ${path}`, policy: 'CHECK-04' });
          return;
        }
        let isFile = false;
        try {
          isFile = statSync(join(projectRoot, path)).isFile();
        } catch {
          isFile = false;
        }
        if (!isFile) problems.push({ file, field, message: `층 파일이 없습니다: ${path}`, policy: 'CHECK-04' });
      });
    }
  }
  return problems;
}

// Reads <projectRoot>/ui-harness/config.json and checks that every layer file exists.
export function loadConfig(projectRoot: string): HarnessConfig {
  const problems: FormatProblem[] = [];
  const value = readJsonFile(join(projectRoot, CONFIG_PATH), CONFIG_PATH, problems);
  if (problems.length === 0) problems.push(...checkConfigShape(value));
  if (problems.length === 0) problems.push(...checkLayerFiles(value as HarnessConfig, projectRoot, CONFIG_PATH));
  if (problems.length > 0) throw new FormatError('설정 파일을 읽을 수 없습니다.', problems);
  return value as HarnessConfig;
}

export function sameUrl(left: string, right: string): boolean {
  try {
    return new URL(left).href === new URL(right).href;
  } catch {
    return left === right;
  }
}

// The proposal should be measured from the design the config names (BASE-01). A different address can be deliberate,
// as when the configured page holds only pictures and the values come from another page on the same server, so this
// only warns. Returns undefined when the config is missing or has no design url: validate does not check the config.
export function designUrlWarning(proposal: unknown, projectRoot: string): string | undefined {
  const problems: FormatProblem[] = [];
  const config = readJsonFile(join(projectRoot, CONFIG_PATH), CONFIG_PATH, problems);
  const configUrl = isRecord(config) && isRecord(config.design) ? config.design.url : undefined;
  const proposalUrl = isRecord(proposal) && isRecord(proposal.design) ? proposal.design.url : undefined;
  if (!isNonEmptyString(configUrl) || !isNonEmptyString(proposalUrl) || sameUrl(configUrl, proposalUrl)) return undefined;
  return `제안의 design.url(${proposalUrl}) 이 ${CONFIG_PATH} 의 design.url(${configUrl}) 과 다릅니다. 설정의 시안에서 잰 값인지 확인하세요(BASE-01)`;
}

// The states to capture for a design url (BASE-01), and how long to wait before measuring (D-048): those of
// ui-harness/config.json when its design url is this one. No config means no states and no wait. A config for another
// page means none either, and `skipped` says how many states it has there.
// `matched` is true only when the config names this url, the one case where its state list is known.
// A config whose states or wait are malformed is an error.
export function configStatesFor(
  url: string,
  projectRoot: string,
):
  | { ok: true; states: DesignState[]; waitMs: number; matched: boolean; skipped?: { count: number; configUrl: string } }
  | { ok: false; message: string } {
  const problems: FormatProblem[] = [];
  const config = readJsonFile(join(projectRoot, CONFIG_PATH), CONFIG_PATH, problems);
  const design = isRecord(config) && isRecord(config.design) ? config.design : undefined;
  if (!design || !isNonEmptyString(design.url)) return { ok: true, states: [], waitMs: 0, matched: false };
  // A malformed state list or wait is an error whichever page is measured: the config is wrong either way.
  const designProblems = [...checkDesignStates(design), ...checkDesignWait(design)];
  if (designProblems.length > 0) return { ok: false, message: `설정의 시안 칸을 읽을 수 없습니다:\n${designProblems.map(formatProblem).join('\n')}` };
  const states = (design.states ?? []) as DesignState[];
  if (sameUrl(design.url, url)) return { ok: true, states, waitMs: (design.waitMs as number | undefined) ?? 0, matched: true };
  return states.length > 0
    ? { ok: true, states: [], waitMs: 0, matched: false, skipped: { count: states.length, configUrl: design.url } }
    : { ok: true, states: [], waitMs: 0, matched: false };
}

function evidenceEntries(value: unknown, field: string): { field: string; text: string }[] {
  if (Array.isArray(value)) return value.flatMap((item, index) => evidenceEntries(item, joinField(field, index)));
  if (!isRecord(value)) return [];
  return Object.entries(value).flatMap(([key, child]) => {
    const childField = field === '' ? key : joinField(field, key);
    if (key === 'evidence' && Array.isArray(child)) {
      return child.flatMap((item, index) => (typeof item === 'string' ? [{ field: joinField(childField, index), text: item }] : []));
    }
    return evidenceEntries(child, childField);
  });
}

// Evidence that names a state (capture@<state>:<selector>) must name one of the config's states, since only those
// are measured (BASE-01). Without a config file there is nothing to compare, so nothing is reported. A config file
// that cannot be read leaves each such evidence unchecked, and that is reported.
export function evidenceStateProblems(proposal: unknown, file: string, projectRoot: string): FormatProblem[] {
  const stateEvidence = evidenceEntries(proposal, '').flatMap(({ field, text }) => {
    const name = text.match(STATE_EVIDENCE_PATTERN)?.[1];
    return name === undefined ? [] : [{ field, name }];
  });
  const configPath = join(projectRoot, CONFIG_PATH);
  if (stateEvidence.length === 0 || !existsSync(configPath)) return [];
  const readProblems: FormatProblem[] = [];
  const config = readJsonFile(configPath, CONFIG_PATH, readProblems);
  if (readProblems.length > 0 || !isRecord(config)) {
    const why = readProblems[0]?.message ?? '객체가 아닙니다';
    return stateEvidence.map(({ field }) => ({ file, field, message: `${CONFIG_PATH} 를 읽을 수 없어 상태 이름을 견주지 못했습니다: ${why}`, policy: 'BASE-01' }));
  }
  const design = isRecord(config.design) ? config.design : {};
  const known = new Set((Array.isArray(design.states) ? design.states : []).filter(isRecord).map((state) => state.name));
  return stateEvidence
    .filter(({ name }) => !known.has(name))
    .map(({ field, name }) => ({ file, field, message: `${CONFIG_PATH} 의 design.states 에 없는 상태입니다: ${name}`, policy: 'BASE-01' }));
}

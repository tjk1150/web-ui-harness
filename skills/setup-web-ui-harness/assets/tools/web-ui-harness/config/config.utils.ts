import { statSync } from 'node:fs';
import { isAbsolute, join, normalize, sep } from 'node:path';

import type { FormatProblem, JsonObject } from '../core/format.types.ts';
import {
  checkKnownKeys,
  FormatError,
  isNonEmptyString,
  isRecord,
  joinField,
  readJsonFile,
  requireArray,
  requireRecord,
  requireString,
} from '../core/format.utils.ts';
import { ALLOWED_URL_PROTOCOLS, CONFIG_KEYS, CONFIG_PATH, LAYER_NAMES } from './config.constants.ts';
import type { HarnessConfig } from './config.types.ts';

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

function checkUrlHolder(config: JsonObject, key: string, file: string, problems: FormatProblem[]): void {
  const holder = requireRecord(config, key, { file, field: '' }, problems);
  if (!holder) return;
  checkKnownKeys(holder, ['url'], { file, field: key }, problems);
  checkUrl(requireString(holder, 'url', { file, field: key }, problems), file, `${key}.url`, problems);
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
  checkUrlHolder(value, 'design', file, problems);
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

function sameUrl(left: string, right: string): boolean {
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

import { readJsonFile, formatProblem } from '../core/format.utils.ts';
import type { FormatProblem } from '../core/format.types.ts';
import { PROPOSED_BASELINE_PATH } from '../baseline/baseline.constants.ts';
import { validateBaseline } from '../baseline/baseline.utils.ts';
import { designUrlWarning, evidenceStateProblems } from '../config/config.utils.ts';
import { EXIT_FAILED, EXIT_OK } from './cli.constants.ts';

// validate [file]: checks the shape and evidence of a proposed baseline (BASE-02), that evidence naming a state names
// one of the config's (BASE-01), and warns when its design url is not the one in ui-harness/config.json (BASE-01).
export async function run(args: string[]): Promise<number> {
  const file = args[0] ?? PROPOSED_BASELINE_PATH;
  const problems: FormatProblem[] = [];
  const value = readJsonFile(file, file, problems);
  if (problems.length === 0) problems.push(...validateBaseline(value, file));
  if (problems.length === 0) problems.push(...evidenceStateProblems(value, file, process.cwd()));
  const warning = designUrlWarning(value, process.cwd());
  if (warning) process.stderr.write(`경고: ${warning}\n`);
  if (problems.length > 0) {
    process.stderr.write(`기준 제안을 받을 수 없습니다: ${problems.length} 개 문제\n${problems.map(formatProblem).join('\n')}\n`);
    return EXIT_FAILED;
  }
  process.stdout.write(`기준 제안의 형식과 근거가 맞습니다: ${file}\n`);
  return EXIT_OK;
}

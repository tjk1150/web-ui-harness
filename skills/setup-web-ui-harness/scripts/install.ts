import { mkdirSync, statSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';

import { EXIT_FAILED, EXIT_OK, USAGE } from './install.constants.ts';
import { InstallError } from './install.types.ts';
import type { FilePlan } from './install.types.ts';
import { parseOptions } from './install.utils.ts';
import { formatChangeList, formatReport } from './install-report.utils.ts';
import { planInstall, resolveInstructions, resolveTools } from './install-steps.ts';

function applyPlans(project: string, plans: readonly FilePlan[]): void {
  for (const plan of plans) {
    const target = join(project, plan.path);
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, plan.content);
  }
}

function isFolder(path: string): boolean {
  try {
    return statSync(path).isDirectory();
  } catch {
    return false;
  }
}

// Installs or refreshes web-ui-harness in a project. Every step is planned first and files are written only when the
// whole plan succeeded, so a broken settings file or a stray marker leaves the project untouched.
export async function main(argv: string[]): Promise<number> {
  try {
    const options = parseOptions(argv);
    if (options.help) {
      process.stdout.write(USAGE);
      return EXIT_OK;
    }
    const project = resolve(options.project);
    if (!isFolder(project)) throw new InstallError(`${project} 는 폴더가 아닙니다.`, EXIT_FAILED);
    const tools = resolveTools(project, options.tools);
    const instructions = resolveInstructions(project, options.instructions);
    const { plans, kept, warnings } = planInstall({ ...options, project }, tools, instructions);
    if (!options.dryRun) applyPlans(project, plans);
    const lines = [formatChangeList(plans, options.dryRun)];
    if (options.dryRun) {
      lines.push(...warnings.map((warning) => `warn ${warning}`));
    } else {
      lines.push(
        formatReport({
          projectName: basename(project),
          instructions,
          tools,
          plans,
          kept,
          warnings,
          stageSkillsCopied: tools.some((tool) => tool !== 'claude'),
        }),
      );
    }
    process.stdout.write(`${lines.join('\n\n')}\n`);
    return EXIT_OK;
  } catch (error) {
    if (error instanceof InstallError) {
      process.stderr.write(`${error.message}\n`);
      return error.exitCode;
    }
    throw error;
  }
}

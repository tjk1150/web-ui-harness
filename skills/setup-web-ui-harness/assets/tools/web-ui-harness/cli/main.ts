import { COMMANDS, EXIT_OK, EXIT_USAGE, HELP_FLAGS, TOOL_NAME } from './cli.constants.ts';

function usage(): string {
  const lines = Object.entries(COMMANDS).map(([name, entry]) => `  ${name.padEnd(10)} ${entry.summary}`);
  return [`${TOOL_NAME} <명령> [인자]`, '', '명령:', ...lines, ''].join('\n');
}

export async function main(argv: string[]): Promise<number> {
  const [command, ...rest] = argv;
  if (command === undefined || command === '--help' || command === '-h') {
    process.stdout.write(usage());
    return EXIT_OK;
  }
  const entry = COMMANDS[command];
  if (!entry) {
    process.stderr.write(`모르는 명령입니다: ${command}\n\n${usage()}`);
    return EXIT_USAGE;
  }
  if (rest.some((arg) => HELP_FLAGS.includes(arg))) {
    process.stdout.write(`${TOOL_NAME} ${entry.usage}\n\n${entry.summary}\n`);
    return EXIT_OK;
  }
  const module = await entry.load();
  return module.run(rest);
}

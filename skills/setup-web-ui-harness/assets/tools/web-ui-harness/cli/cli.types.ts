// A command takes its arguments (after the command name) and resolves to the process exit code.
export type CommandRunner = (args: string[]) => Promise<number>;

export interface CommandModule {
  run: CommandRunner;
}

export interface CommandEntry {
  summary: string;
  // One usage line, without the tool name. Printed for `<command> --help` without loading the command.
  usage: string;
  load: () => Promise<CommandModule>;
}

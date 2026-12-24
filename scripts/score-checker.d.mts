// What a TypeScript test imports from the score checker's command.

/** What a command run for the checker came back with. */
interface CommandResult {
  code: number;
  stdout: string;
  stderr: string;
}

export function checkScores(options: {
  prod?: boolean;
  league?: string;
  gameweek?: number;
  workings?: boolean;
  cwd?: string;
  exec?: (command: string, args: string[]) => Promise<CommandResult>;
  print?: (line: string) => void;
}): Promise<boolean>;

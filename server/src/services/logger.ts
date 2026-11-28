type Level = "debug" | "info" | "warn" | "error";

const COLORS: Record<Level, string> = {
  debug: "\u001b[90m",
  info: "\u001b[36m",
  warn: "\u001b[33m",
  error: "\u001b[31m",
};
const RESET = "\u001b[0m";

const stamp = (): string => new Date().toISOString().slice(11, 23);

const write = (level: Level, scope: string, message: string, extra?: unknown): void => {
  const line = `${COLORS[level]}${stamp()} ${level.toUpperCase().padEnd(5)}${RESET} [${scope}] ${message}`;
  if (extra === undefined) {
    console.log(line);
  } else {
    console.log(line, extra);
  }
};

export const createLogger = (scope: string) => ({
  debug: (message: string, extra?: unknown) => write("debug", scope, message, extra),
  info: (message: string, extra?: unknown) => write("info", scope, message, extra),
  warn: (message: string, extra?: unknown) => write("warn", scope, message, extra),
  error: (message: string, extra?: unknown) => write("error", scope, message, extra),
});

export const logger = createLogger("app");

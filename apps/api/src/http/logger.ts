export type LogLevel = "info" | "warn" | "error";

export type LogFields = Record<
    string,
    string | number | boolean | null | undefined
>;

type LogSink = (level: LogLevel, line: string) => void;

function consoleSink(level: LogLevel, line: string): void {
    if (level === "error") console.error(line);
    else if (level === "warn") console.warn(line);
    else console.info(line);
}

// Tests run the whole app in-process: its request lines would drown the test output.
let sink: LogSink | null = process.env.NODE_ENV === "test" ? null : consoleSink;

export function setLogSink(next: LogSink | null): void {
    sink = next;
}

export function log(
    level: LogLevel,
    message: string,
    fields: LogFields = {},
): void {
    if (!sink) return;
    sink(
        level,
        JSON.stringify({
            time: new Date().toISOString(),
            level,
            msg: message,
            ...fields,
        }),
    );
}

export function errorFields(error: unknown): LogFields {
    if (error instanceof Error) {
        return {
            error: error.name,
            errorMessage: error.message,
            stack: error.stack,
        };
    }
    return { error: typeof error, errorMessage: String(error) };
}

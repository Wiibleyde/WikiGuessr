import { type ReactNode, useState } from "react";
import { cn } from "@/lib/cn";

interface CodeInputProps {
    id: string;
    length: number;
    value: string;
    onChange: (value: string) => void;
    autoFocus?: boolean;
}

/**
 * One real input (single tab stop, native paste and mobile keyboard) drawn as a row of
 * character boxes.
 */
export function CodeInput({
    id,
    length,
    value,
    onChange,
    autoFocus,
}: CodeInputProps): ReactNode {
    const [focused, setFocused] = useState(false);
    const chars = value.split("");
    const activeIndex = Math.min(value.length, length - 1);
    return (
        <div className="relative mx-auto w-fit">
            <div aria-hidden="true" className="flex gap-2">
                {Array.from({ length }, (_, i) => (
                    <span
                        // biome-ignore lint/suspicious/noArrayIndexKey: boxes are positional
                        key={i}
                        className={cn(
                            "flex size-11 items-center justify-center rounded-lg border bg-surface font-bold font-heading text-lg text-text uppercase transition-colors sm:size-12",
                            focused && i === activeIndex
                                ? "border-primary ring-2 ring-primary/25"
                                : "border-border",
                        )}
                    >
                        {chars[i] ?? ""}
                    </span>
                ))}
            </div>
            <input
                id={id}
                value={value}
                onChange={(event) =>
                    onChange(
                        event.target.value
                            .toUpperCase()
                            .replace(/[^A-Z0-9]/g, "")
                            .slice(0, length),
                    )
                }
                onFocus={() => setFocused(true)}
                onBlur={() => setFocused(false)}
                // biome-ignore lint/a11y/noAutofocus: the code is the only field of the join form
                autoFocus={autoFocus}
                autoComplete="one-time-code"
                autoCapitalize="characters"
                autoCorrect="off"
                spellCheck={false}
                inputMode="text"
                maxLength={length}
                className="absolute inset-0 h-full w-full cursor-text bg-transparent text-transparent caret-transparent outline-none selection:bg-transparent"
            />
        </div>
    );
}

import { MAX_GUESS_LENGTH } from "@wikiguessr/shared/constants";
import {
    type FormEvent,
    type ReactNode,
    useEffect,
    useRef,
    useState,
} from "react";
import { buttonClass } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Spinner } from "@/components/ui/Spinner";
import { cn } from "@/lib/cn";
import type { GameNotice } from "@/lib/game/notice";
import { splitGuessInput } from "@/lib/game/words";

const NOTICE_TIMEOUT_MS = 6000;

interface GameInputProps {
    onSubmit: (input: string) => void;
    guessing: boolean;
    notice: GameNotice | null;
}

export function GameInput({
    onSubmit,
    guessing,
    notice,
}: GameInputProps): ReactNode {
    const [value, setValue] = useState("");
    const inputRef = useRef<HTMLInputElement>(null);
    const letterCounts = splitGuessInput(value).map((word) => word.length);
    // A notice fades after a few seconds; a new one (even with the same text) shows again.
    const [shownNotice, setShownNotice] = useState(notice);
    useEffect(() => {
        setShownNotice(notice);
        if (notice === null) return;
        const timer = setTimeout(() => setShownNotice(null), NOTICE_TIMEOUT_MS);
        return () => clearTimeout(timer);
    }, [notice]);

    const submit = (event: FormEvent): void => {
        event.preventDefault();
        if (guessing) return;
        if (letterCounts.length === 0) {
            inputRef.current?.focus();
            return;
        }
        onSubmit(value);
        setValue("");
        inputRef.current?.focus();
    };

    return (
        <form onSubmit={submit} className="space-y-1">
            <div className="flex gap-2">
                <div className="relative flex min-w-0 flex-1">
                    <label htmlFor="guess-input" className="sr-only">
                        Proposer un mot
                    </label>
                    <Input
                        ref={inputRef}
                        id="guess-input"
                        value={value}
                        onChange={(event) => setValue(event.target.value)}
                        placeholder="Devinez un mot…"
                        maxLength={MAX_GUESS_LENGTH}
                        autoComplete="off"
                        autoCorrect="off"
                        autoCapitalize="none"
                        spellCheck={false}
                        enterKeyHint="send"
                        aria-describedby="guess-notice"
                        className="w-full flex-1 pr-14"
                    />
                    {letterCounts.length > 0 && (
                        <span
                            aria-hidden="true"
                            className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 select-none text-muted text-xs tabular-nums"
                        >
                            {letterCounts.join("+")}
                        </span>
                    )}
                </div>
                <button
                    type="submit"
                    aria-busy={guessing}
                    className={buttonClass("primary", "md", "w-24 shrink-0")}
                >
                    {guessing ? <Spinner /> : "Deviner"}
                    <span className="sr-only">
                        {guessing ? "Envoi en cours" : ""}
                    </span>
                </button>
            </div>
            <p
                id="guess-notice"
                role="status"
                className={cn(
                    "min-h-4 text-xs",
                    shownNotice?.tone === "error"
                        ? "text-danger"
                        : "text-text-secondary",
                )}
            >
                {shownNotice?.text}
            </p>
        </form>
    );
}

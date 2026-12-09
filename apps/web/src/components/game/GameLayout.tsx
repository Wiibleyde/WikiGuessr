import type {
    HintMap,
    MaskedArticle,
    RevealedMap,
    StoredGuess,
} from "@wikiguessr/shared/game";
import {
    type ReactNode,
    useCallback,
    useEffect,
    useMemo,
    useRef,
    useState,
} from "react";
import { Confetti } from "@/components/ui/Confetti";
import { guessSlots } from "@/lib/game/highlight";
import { ArticleView } from "./ArticleView";
import { GuessList } from "./GuessList";

const NO_KEYS: ReadonlySet<string> = new Set();

interface GameLayoutProps {
    header: ReactNode;
    /** Panels between the header and the article (image hints, players, leaderboard). */
    panels?: ReactNode;
    article: MaskedArticle;
    revealed: RevealedMap;
    hints: HintMap;
    lastFoundKeys: ReadonlySet<string>;
    guesses: StoredGuess[];
    latestWords: ReadonlySet<string>;
    won: boolean;
    /** Won or abandoned: the whole article is shown, so no word is "just found" any more. */
    over?: boolean;
}

export function GameLayout({
    header,
    panels,
    article,
    revealed,
    hints,
    lastFoundKeys,
    guesses,
    latestWords,
    won,
    over = won,
}: GameLayoutProps): ReactNode {
    const rootRef = useRef<HTMLDivElement>(null);
    const headerRef = useRef<HTMLDivElement>(null);
    // Celebrate a win that happens now, not a game already won when the page opened.
    const wonAtMount = useRef(won);
    const [celebrate, setCelebrate] = useState(false);
    const [selectedWord, setSelectedWord] = useState<string | null>(null);

    const slotsByWord = useMemo(
        () => guessSlots(guesses, revealed, hints),
        [guesses, revealed, hints],
    );
    const selectedSlots = selectedWord
        ? (slotsByWord.get(selectedWord) ?? [])
        : [];
    const selectedKeys = useMemo(
        (): ReadonlySet<string> =>
            selectedSlots.length > 0 ? new Set(selectedSlots) : NO_KEYS,
        [selectedSlots],
    );

    // A better guess can take over every hint of the selected one: nothing left to point at.
    useEffect(() => {
        if (selectedWord !== null && selectedSlots.length === 0) {
            setSelectedWord(null);
        }
    }, [selectedWord, selectedSlots.length]);

    useEffect(() => {
        if (selectedWord === null) return;
        const onKey = (event: KeyboardEvent) => {
            if (event.key === "Escape") setSelectedWord(null);
        };
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
    }, [selectedWord]);

    const selectGuess = useCallback(
        (word: string) => {
            const next = selectedWord === word ? null : word;
            setSelectedWord(next);
            const first = next ? slotsByWord.get(next)?.[0] : undefined;
            if (!first) return;
            // After the render that rings the slots, so the scroll lands on a painted target.
            requestAnimationFrame(() => {
                const target = rootRef.current?.querySelector(
                    `[data-slot="${first}"]`,
                );
                const reduce = window.matchMedia(
                    "(prefers-reduced-motion: reduce)",
                ).matches;
                target?.scrollIntoView({
                    block: "center",
                    behavior: reduce ? "auto" : "smooth",
                });
            });
        },
        [selectedWord, slotsByWord],
    );
    useEffect(() => {
        if (won && !wonAtMount.current) setCelebrate(true);
    }, [won]);

    // The guess list sticks below the sticky header, whose height changes (notice, win banner).
    useEffect(() => {
        const root = rootRef.current;
        const headerEl = headerRef.current;
        if (!root || !headerEl) return;
        const observer = new ResizeObserver(([entry]) => {
            if (!entry) return;
            root.style.setProperty(
                "--game-header-h",
                `${entry.borderBoxSize[0]?.blockSize ?? headerEl.offsetHeight}px`,
            );
        });
        observer.observe(headerEl);
        return () => observer.disconnect();
    }, []);

    return (
        <div ref={rootRef} className="flex-1">
            <Confetti active={celebrate} />
            <div
                ref={headerRef}
                className="sticky top-(--navbar-h) z-40 border-border border-b bg-surface/95 backdrop-blur supports-[backdrop-filter]:bg-surface/85"
            >
                <div className="mx-auto max-w-5xl px-4 pt-3 pb-1">{header}</div>
            </div>
            <div className="mx-auto max-w-5xl space-y-4 px-4 py-4 lg:py-6">
                {panels}
                <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:gap-6">
                    <ArticleView
                        article={article}
                        revealed={revealed}
                        hints={hints}
                        lastFoundKeys={over ? NO_KEYS : lastFoundKeys}
                        selectedKeys={selectedKeys}
                    />
                    {/* Above the article on mobile: no scrolling to the bottom to read results. */}
                    <GuessList
                        guesses={guesses}
                        latestWords={latestWords}
                        slotsByWord={slotsByWord}
                        selectedWord={selectedWord}
                        onSelect={selectGuess}
                        className="order-first lg:order-none"
                    />
                </div>
            </div>
        </div>
    );
}

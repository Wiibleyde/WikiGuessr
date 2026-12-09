import { useQuery, useQueryClient } from "@tanstack/react-query";
import type {
    GameCache,
    MaskedArticle,
    StoredGuess,
} from "@wikiguessr/shared/game";
import { normalizeWord } from "@wikiguessr/shared/normalize";
import {
    applyNearby,
    applyPositions,
    checkWinCondition,
    computeRevealPercentage,
    posKey,
} from "@wikiguessr/shared/positions";
import { useCallback, useEffect, useRef, useState } from "react";
import { errorText } from "@/lib/api/client";
import {
    fetchGameState,
    postComplete,
    postGuess,
    postHint,
    postReveal,
    saveGameState,
} from "@/lib/api/endpoints";
import {
    clearOldCaches,
    EMPTY_CACHE,
    loadCache,
    sanitizeCache,
    saveCache,
} from "@/lib/game/cache";
import { type GameNotice, skippedWordsNotice } from "@/lib/game/notice";
import { splitGuessInput } from "@/lib/game/words";
import { reportPlayedToday } from "@/lib/push";
import {
    gameQueryKey,
    gameQueryOptions,
    yesterdayQueryOptions,
} from "@/lib/queries";
import { useSessionUser } from "@/lib/session";

const STATE_PUSH_DELAY_MS = 1500;

/** Hint image URLs stored by v1 clients were unsigned and no longer load. */
function needsFreshUrl(url: string): boolean {
    return !url.includes("sig=");
}

export interface DailyGame {
    article: MaskedArticle | undefined;
    loading: boolean;
    loadError: string | null;
    retry: () => void;
    cache: GameCache;
    won: boolean;
    percentage: number;
    lastFoundKeys: ReadonlySet<string>;
    latestWords: ReadonlySet<string>;
    guessing: boolean;
    notice: GameNotice | null;
    submit: (input: string) => void;
    /** Hint images to show: every image once the game is won. */
    images: string[];
    revealHint: () => void;
    revealingHint: boolean;
    hintError: string | null;
    todayRank: number | null;
    yesterday: string | null;
}

/**
 * The daily game: masked article, guesses and reveals persisted per day in localStorage,
 * mirrored to the server for signed-in players, and the win flow (full reveal, all images,
 * result saved).
 */
export function useDailyGame(): DailyGame {
    const queryClient = useQueryClient();
    const { user } = useSessionUser();
    const gameQuery = useQuery(gameQueryOptions);
    const yesterdayQuery = useQuery(yesterdayQueryOptions);
    const article = gameQuery.data;
    const date = article?.date ?? null;

    // The ref is the source of truth for the async flows (a batch of guesses reads the state its
    // previous guess just wrote); the state mirrors it for rendering.
    const cacheRef = useRef<GameCache>(EMPTY_CACHE);
    const [cache, setCacheState] = useState<GameCache>(EMPTY_CACHE);
    const [hydratedDate, setHydratedDate] = useState<string | null>(null);
    const setCache = useCallback((update: (prev: GameCache) => GameCache) => {
        const next = update(cacheRef.current);
        cacheRef.current = next;
        setCacheState(next);
    }, []);

    const [lastFoundKeys, setLastFoundKeys] = useState<ReadonlySet<string>>(
        new Set(),
    );
    const [latestWords, setLatestWords] = useState<ReadonlySet<string>>(
        new Set(),
    );
    const [guessing, setGuessing] = useState(false);
    const guessingRef = useRef(false);
    const [notice, setNotice] = useState<GameNotice | null>(null);
    const [revealingHint, setRevealingHint] = useState(false);
    const [hintError, setHintError] = useState<string | null>(null);
    const [winImages, setWinImages] = useState<string[]>([]);
    const [todayRank, setTodayRank] = useState<number | null>(null);
    const [syncedDate, setSyncedDate] = useState<string | null>(null);

    // Once per article day (sticky across re-renders, reset on a new day).
    const revealRequested = useRef<string | null>(null);
    const imagesRequested = useRef<string | null>(null);
    const completeRequested = useRef<string | null>(null);
    const urlsRefreshed = useRef<string | null>(null);
    const lastPushed = useRef<string | null>(null);

    const ready = date !== null && hydratedDate === date;
    const won =
        article !== undefined &&
        ready &&
        checkWinCondition(article, cache.revealed);

    // ─── Load the day's local progress ────────────────────────────────────────
    useEffect(() => {
        if (date === null) return;
        clearOldCaches(date);
        const local = loadCache(date) ?? EMPTY_CACHE;
        cacheRef.current = local;
        setCacheState(local);
        setLastFoundKeys(new Set());
        setLatestWords(new Set());
        setNotice(null);
        setWinImages([]);
        setTodayRank(null);
        setHintError(null);
        setHydratedDate(date);
    }, [date]);

    useEffect(() => {
        if (ready && date !== null) saveCache(date, cache);
    }, [ready, date, cache]);

    // ─── Server copy for signed-in players ────────────────────────────────────
    useEffect(() => {
        if (!ready || !user || date === null || syncedDate === date) return;
        let cancelled = false;
        void (async () => {
            try {
                const { state } = await fetchGameState();
                if (cancelled) return;
                const remote = state ? sanitizeCache(state) : null;
                const local = cacheRef.current;
                if (
                    remote &&
                    remote.guesses.length > 0 &&
                    remote.guesses.length >= local.guesses.length
                ) {
                    setCache(() => remote);
                } else if (local.guesses.length > 0) {
                    await saveGameState(local);
                }
            } catch {
                // Offline or API down: keep playing locally, the next guess pushes again.
            }
            if (!cancelled) setSyncedDate(date);
        })();
        return () => {
            cancelled = true;
        };
    }, [ready, user, date, syncedDate, setCache]);

    // Debounced: a multi-word submission changes the cache once per word, and the edge WAF
    // bans a client that hammers one endpoint. localStorage holds anything a closed tab drops,
    // and the next visit's sync pushes it.
    const pushSignature = `${cache.guesses.length}:${cache.revealedImages?.length ?? 0}:${cache.saved === true}:${Object.keys(cache.revealed).length}`;
    useEffect(() => {
        if (!user || syncedDate === null || syncedDate !== date) return;
        if (cacheRef.current.guesses.length === 0) return;
        if (lastPushed.current === pushSignature) return;
        const timer = setTimeout(() => {
            lastPushed.current = pushSignature;
            saveGameState(cacheRef.current).catch(() => {
                lastPushed.current = null;
            });
        }, STATE_PUSH_DELAY_MS);
        return () => clearTimeout(timer);
    }, [user, syncedDate, date, pushSignature]);

    // ─── Hint image URLs from v1 clients ──────────────────────────────────────
    useEffect(() => {
        if (!ready || date === null || urlsRefreshed.current === date) return;
        const images = cache.revealedImages ?? [];
        if (!images.some(needsFreshUrl)) return;
        urlsRefreshed.current = date;
        void (async () => {
            const fresh = [...images];
            for (const [index, url] of images.entries()) {
                if (!needsFreshUrl(url)) continue;
                try {
                    const hint = await postHint({
                        hintIndex: index,
                        guessCount: cacheRef.current.guesses.length,
                        won,
                    });
                    fresh[index] = hint.imageUrl;
                } catch {
                    // Left as is: the image shows broken, the hint count stays right.
                }
            }
            setCache((prev) => ({ ...prev, revealedImages: fresh }));
        })();
    }, [ready, date, cache.revealedImages, won, setCache]);

    // ─── Win: full reveal, every image, result saved ──────────────────────────
    useEffect(() => {
        if (!won || !article || revealRequested.current === article.date)
            return;
        if (Object.keys(cacheRef.current.revealed).length >= article.totalWords)
            return;
        revealRequested.current = article.date;
        postReveal(cacheRef.current.guesses.map((guess) => guess.word))
            .then(({ positions }) =>
                setCache((prev) => ({
                    ...prev,
                    revealed: applyPositions(prev.revealed, positions),
                })),
            )
            .catch(() => {
                revealRequested.current = null;
            });
    }, [won, article, setCache]);

    // Today's reminder is pointless once the article is found on this device.
    const playedReported = useRef<string | null>(null);
    useEffect(() => {
        if (!won || !article || playedReported.current === article.date) return;
        playedReported.current = article.date;
        void reportPlayedToday();
    }, [won, article]);

    useEffect(() => {
        if (!won || !article || imagesRequested.current === article.date)
            return;
        if (article.imageCount === 0) return;
        imagesRequested.current = article.date;
        void (async () => {
            const known = cacheRef.current.revealedImages ?? [];
            const all: string[] = [];
            for (let index = 0; index < article.imageCount; index++) {
                const existing = known[index];
                if (existing && !needsFreshUrl(existing)) {
                    all.push(existing);
                    continue;
                }
                try {
                    const hint = await postHint({
                        hintIndex: index,
                        guessCount: cacheRef.current.guesses.length,
                        won: true,
                    });
                    all.push(hint.imageUrl);
                } catch {
                    // One missing image does not hide the others.
                }
            }
            setWinImages(all);
        })();
    }, [won, article]);

    useEffect(() => {
        if (!won || !user || !article || syncedDate !== article.date) return;
        if (
            cacheRef.current.saved ||
            completeRequested.current === article.date
        )
            return;
        completeRequested.current = article.date;
        const { guesses, revealedImages } = cacheRef.current;
        postComplete({
            guessCount: guesses.length,
            guessedWords: guesses.map((guess) => guess.word),
            hintsUsed: revealedImages?.length ?? 0,
        })
            .then(({ rank }) => {
                setTodayRank(rank);
                setCache((prev) => ({ ...prev, saved: true }));
                void queryClient.invalidateQueries({
                    queryKey: ["leaderboard"],
                });
                void queryClient.invalidateQueries({ queryKey: ["profile"] });
            })
            .catch(() => {
                // Not retried in a loop: a refused result (unverified win) stays refused.
            });
    }, [won, user, article, syncedDate, setCache, queryClient]);

    // ─── Actions ──────────────────────────────────────────────────────────────
    const reloadDay = useCallback(async () => {
        await queryClient.invalidateQueries({ queryKey: gameQueryKey });
        setNotice({ tone: "info", text: "Un nouvel article est disponible !" });
    }, [queryClient]);

    const submit = useCallback(
        (input: string) => {
            if (!article || guessingRef.current || !ready) return;
            if (checkWinCondition(article, cacheRef.current.revealed)) return;
            const words = splitGuessInput(input);
            if (words.length === 0) return;

            guessingRef.current = true;
            setGuessing(true);
            setNotice(null);
            const unknown: string[] = [];
            const duplicates: string[] = [];
            const batchWords = new Set<string>();
            const batchKeys = new Set<string>();

            void (async () => {
                try {
                    for (const raw of words) {
                        const already = (word: string): boolean =>
                            cacheRef.current.guesses.some(
                                (guess) => guess.word === word,
                            );
                        if (already(normalizeWord(raw))) {
                            duplicates.push(raw);
                            continue;
                        }
                        const result = await postGuess(raw);
                        if (result.serverDate !== article.date) {
                            await reloadDay();
                            return;
                        }
                        if (!result.known) {
                            unknown.push(raw);
                            continue;
                        }
                        if (already(result.word)) {
                            duplicates.push(raw);
                            continue;
                        }
                        const guess: StoredGuess = {
                            word: result.word,
                            found: result.found,
                            match: result.match,
                            occurrences: result.occurrences,
                            temperature: result.temperature,
                            slots: result.positions.map((pos) =>
                                posKey(pos.section, pos.part, pos.wordIndex),
                            ),
                        };
                        setCache((prev) => {
                            const revealed = applyPositions(
                                prev.revealed,
                                result.positions,
                            );
                            return {
                                ...prev,
                                guesses: [guess, ...prev.guesses],
                                revealed,
                                hints: applyNearby(
                                    prev.hints,
                                    result.word,
                                    result.nearby,
                                    revealed,
                                ),
                            };
                        });
                        batchWords.add(result.word);
                        for (const pos of result.positions) {
                            batchKeys.add(
                                posKey(pos.section, pos.part, pos.wordIndex),
                            );
                        }
                        if (
                            checkWinCondition(
                                article,
                                cacheRef.current.revealed,
                            )
                        )
                            break;
                    }
                    setNotice(skippedWordsNotice(unknown, duplicates));
                } catch (error) {
                    setNotice({ tone: "error", text: errorText(error) });
                } finally {
                    if (batchWords.size > 0) setLatestWords(batchWords);
                    if (batchKeys.size > 0) setLastFoundKeys(batchKeys);
                    guessingRef.current = false;
                    setGuessing(false);
                }
            })();
        },
        [article, ready, reloadDay, setCache],
    );

    const revealHint = useCallback(() => {
        if (!article || revealingHint || won) return;
        const images = cacheRef.current.revealedImages ?? [];
        if (images.length >= article.imageCount) return;
        setRevealingHint(true);
        setHintError(null);
        postHint({
            hintIndex: images.length,
            guessCount: cacheRef.current.guesses.length,
        })
            .then((hint) =>
                setCache((prev) => ({
                    ...prev,
                    revealedImages: [
                        ...(prev.revealedImages ?? []),
                        hint.imageUrl,
                    ],
                })),
            )
            .catch((error: unknown) => setHintError(errorText(error)))
            .finally(() => setRevealingHint(false));
    }, [article, revealingHint, won, setCache]);

    const retry = useCallback(() => {
        void gameQuery.refetch();
    }, [gameQuery]);

    const revealedImages = cache.revealedImages ?? [];

    return {
        article,
        loading: gameQuery.isPending || (article !== undefined && !ready),
        loadError:
            gameQuery.isError && !article ? errorText(gameQuery.error) : null,
        retry,
        cache,
        won,
        percentage: computeRevealPercentage(cache.revealed, article ?? null),
        lastFoundKeys,
        latestWords,
        guessing,
        notice,
        submit,
        images: won && winImages.length > 0 ? winImages : revealedImages,
        revealHint,
        revealingHint,
        hintError,
        todayRank,
        yesterday: yesterdayQuery.data?.title ?? null,
    };
}

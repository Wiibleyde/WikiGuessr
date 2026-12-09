import { normalizeWord } from "@wikiguessr/shared/normalize";
import { useCallback, useMemo, useReducer, useRef, useState } from "react";
import { ApiError, errorText } from "@/lib/api/client";
import {
    fetchLobby,
    postCoopAction,
    postCoopGuess,
    startLobby,
} from "@/lib/api/endpoints";
import {
    coopHints,
    coopLastFoundKeys,
    coopReducer,
    coopRevealed,
    INITIAL_COOP_STATE,
} from "@/lib/coop/reducer";
import type { CoopSession } from "@/lib/coop/session";
import { type GameNotice, skippedWordsNotice } from "@/lib/game/notice";
import { splitGuessInput } from "@/lib/game/words";
import {
    type SocketStatus,
    useCoopSocket,
    WS_CLOSE_UNAUTHORIZED,
} from "./useCoopSocket";

export type LobbyProblem = "gone" | "not-a-player" | null;

export function useCoopLobby(code: string, session: CoopSession) {
    const [state, dispatch] = useReducer(coopReducer, INITIAL_COOP_STATE);
    const [loaded, setLoaded] = useState(false);
    const [loadError, setLoadError] = useState<string | null>(null);
    const [problem, setProblem] = useState<LobbyProblem>(null);
    const [actionPending, setActionPending] = useState(false);
    const [actionError, setActionError] = useState<string | null>(null);
    const [guessing, setGuessing] = useState(false);
    const [notice, setNotice] = useState<GameNotice | null>(null);
    const [latestWords, setLatestWords] = useState<ReadonlySet<string>>(
        new Set(),
    );
    const guessingRef = useRef(false);
    const stateRef = useRef(state);
    stateRef.current = state;

    const load = useCallback(async () => {
        try {
            dispatch({ type: "loaded", state: await fetchLobby(code) });
            setLoaded(true);
            setLoadError(null);
        } catch (error) {
            if (error instanceof ApiError && error.status === 404)
                setProblem("gone");
            else setLoadError(errorText(error));
        }
    }, [code]);

    const socketStatus: SocketStatus = useCoopSocket({
        code,
        playerToken: session.playerToken,
        onEvent: (event) => dispatch({ type: "event", event }),
        onOpen: () => void load(),
        onFatalClose: (closeCode) =>
            setProblem(
                closeCode === WS_CLOSE_UNAUTHORIZED ? "not-a-player" : "gone",
            ),
    });

    const revealed = useMemo(() => coopRevealed(state), [state]);
    const hints = useMemo(() => coopHints(state, revealed), [state, revealed]);
    const lastFoundKeys = useMemo(() => coopLastFoundKeys(state), [state]);
    const me = state.players.find((player) => player.id === session.playerId);

    const runAction = useCallback(async (action: () => Promise<unknown>) => {
        setActionPending(true);
        setActionError(null);
        try {
            await action();
        } catch (error) {
            setActionError(errorText(error));
        } finally {
            setActionPending(false);
        }
    }, []);

    const start = useCallback(
        () =>
            runAction(async () => {
                const { article } = await startLobby(code, session.playerToken);
                dispatch({ type: "started", article });
            }),
        [runAction, code, session.playerToken],
    );

    const restart = useCallback(
        () =>
            runAction(() =>
                postCoopAction(code, "restart", session.playerToken),
            ),
        [runAction, code, session.playerToken],
    );

    const abandon = useCallback(
        () =>
            runAction(() =>
                postCoopAction(code, "abandon", session.playerToken),
            ),
        [runAction, code, session.playerToken],
    );

    const submit = useCallback(
        (input: string) => {
            if (
                guessingRef.current ||
                stateRef.current.lobby?.status !== "playing"
            )
                return;
            const words = splitGuessInput(input);
            if (words.length === 0) return;
            guessingRef.current = true;
            setGuessing(true);
            setNotice(null);
            const unknown: string[] = [];
            const duplicates: string[] = [];
            const batch = new Set<string>();
            void (async () => {
                try {
                    for (const raw of words) {
                        const normalized = normalizeWord(raw);
                        if (
                            stateRef.current.guesses.some(
                                (guess) => guess.word === normalized,
                            )
                        ) {
                            duplicates.push(raw);
                            continue;
                        }
                        const result = await postCoopGuess(
                            code,
                            session.playerToken,
                            raw,
                        );
                        if (!result.known || !result.guess) {
                            unknown.push(raw);
                            continue;
                        }
                        // Already listed when the socket broadcast beat this response: the reducer dedupes.
                        dispatch({ type: "guess", guess: result.guess });
                        batch.add(result.guess.word);
                        if (result.won) {
                            await load();
                            break;
                        }
                    }
                    setNotice(skippedWordsNotice(unknown, duplicates));
                } catch (error) {
                    setNotice({ tone: "error", text: errorText(error) });
                } finally {
                    if (batch.size > 0) setLatestWords(batch);
                    guessingRef.current = false;
                    setGuessing(false);
                }
            })();
        },
        [code, session.playerToken, load],
    );

    return {
        state,
        loaded,
        loadError,
        problem,
        retry: load,
        socketStatus,
        revealed,
        hints,
        lastFoundKeys,
        latestWords,
        isLeader: me?.isLeader ?? false,
        actionPending,
        actionError,
        start,
        restart,
        abandon,
        guessing,
        notice,
        submit,
    };
}

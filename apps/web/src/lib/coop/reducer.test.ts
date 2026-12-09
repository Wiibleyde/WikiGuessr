import { describe, expect, test } from "bun:test";
import type { CoopGuessEntry, CoopLobbyState } from "@wikiguessr/shared/coop";
import {
    coopHints,
    coopReducer,
    coopRevealed,
    INITIAL_COOP_STATE,
} from "./reducer";

const LOBBY: CoopLobbyState = {
    lobby: {
        code: "ABCDEF",
        status: "playing",
        maxPlayers: 4,
        createdAt: "2026-12-09T10:00:00Z",
    },
    players: [
        { id: 1, displayName: "Alice", isLeader: true, guessCount: 0 },
        { id: 2, displayName: "Bob", isLeader: false, guessCount: 0 },
    ],
    guesses: [],
    article: null,
};

function guess(
    id: number,
    word: string,
    extra: Partial<CoopGuessEntry> = {},
): CoopGuessEntry {
    return {
        id,
        word,
        found: false,
        match: null,
        occurrences: 0,
        temperature: 40,
        positions: [],
        nearby: [],
        player: { id: 2, displayName: "Bob" },
        createdAt: "2026-12-09T10:01:00Z",
        ...extra,
    };
}

describe("coopReducer", () => {
    test("a guess seen from the POST response and the broadcast counts once", () => {
        const loaded = coopReducer(INITIAL_COOP_STATE, {
            type: "loaded",
            state: LOBBY,
        });
        const entry = guess(7, "roi");
        const afterPost = coopReducer(loaded, { type: "guess", guess: entry });
        const afterBroadcast = coopReducer(afterPost, {
            type: "event",
            event: { type: "guess_result", payload: { guess: entry } },
        });
        expect(afterBroadcast.guesses).toHaveLength(1);
        expect(afterBroadcast.players.find((p) => p.id === 2)?.guessCount).toBe(
            1,
        );
    });

    test("a reset sends the lobby back to waiting with no game left", () => {
        const playing = coopReducer(
            coopReducer(INITIAL_COOP_STATE, { type: "loaded", state: LOBBY }),
            { type: "guess", guess: guess(1, "roi") },
        );
        const reset = coopReducer(playing, {
            type: "event",
            event: { type: "game_reset", payload: {} },
        });
        expect(reset.lobby?.status).toBe("waiting");
        expect(reset.guesses).toEqual([]);
        expect(reset.players.every((p) => p.guessCount === 0)).toBe(true);
    });
});

describe("coop derived state", () => {
    test("hints keep the closest guess per slot and drop revealed slots", () => {
        const slotA = { section: 0, part: "content" as const, wordIndex: 3 };
        const slotB = { section: 0, part: "content" as const, wordIndex: 5 };
        const state = coopReducer(INITIAL_COOP_STATE, {
            type: "loaded",
            state: {
                ...LOBBY,
                // Newest first.
                guesses: [
                    guess(3, "reine", {
                        found: true,
                        match: "exact",
                        occurrences: 1,
                        positions: [{ ...slotB, display: "reine" }],
                    }),
                    guess(2, "prince", {
                        nearby: [{ score: 0.6, slots: [slotA] }],
                    }),
                    guess(1, "roi", {
                        nearby: [{ score: 0.8, slots: [slotA, slotB] }],
                    }),
                ],
            },
        });
        const revealed = coopRevealed(state);
        const hints = coopHints(state, revealed);
        expect(hints["0:content:3"]).toEqual({ word: "roi", score: 0.8 });
        expect(hints["0:content:5"]).toBeUndefined();
        expect(revealed["0:content:5"]).toBe("reine");
    });
});

import type {
    CoopEvent,
    CoopGuessEntry,
    CoopLobbyInfo,
    CoopLobbyState,
    CoopPlayerInfo,
} from "@wikiguessr/shared/coop";
import type {
    HintMap,
    MaskedArticle,
    RevealedMap,
    WordPosition,
} from "@wikiguessr/shared/game";
import {
    applyNearby,
    applyPositions,
    posKey,
} from "@wikiguessr/shared/positions";

export interface CoopState {
    lobby: CoopLobbyInfo | null;
    players: CoopPlayerInfo[];
    /** Newest first, like GET /api/coop/:code. */
    guesses: CoopGuessEntry[];
    article: MaskedArticle | null;
    /** Every word of the article, once the game is won or abandoned. */
    revealAll: WordPosition[];
}

export type CoopAction =
    | { type: "loaded"; state: CoopLobbyState }
    | { type: "event"; event: CoopEvent }
    | { type: "guess"; guess: CoopGuessEntry }
    | { type: "started"; article: MaskedArticle };

export const INITIAL_COOP_STATE: CoopState = {
    lobby: null,
    players: [],
    guesses: [],
    article: null,
    revealAll: [],
};

function withStatus(
    lobby: CoopLobbyInfo | null,
    status: CoopLobbyInfo["status"],
): CoopLobbyInfo | null {
    return lobby ? { ...lobby, status } : lobby;
}

// The same guess arrives twice: from the POST response and from the socket broadcast.
function addGuess(state: CoopState, guess: CoopGuessEntry): CoopState {
    if (
        state.guesses.some(
            (entry) => entry.id === guess.id || entry.word === guess.word,
        )
    ) {
        return state;
    }
    return {
        ...state,
        guesses: [guess, ...state.guesses],
        players: state.players.map((player) =>
            player.id === guess.player.id
                ? { ...player, guessCount: player.guessCount + 1 }
                : player,
        ),
    };
}

function applyEvent(state: CoopState, event: CoopEvent): CoopState {
    switch (event.type) {
        case "player_joined": {
            const { playerId, displayName } = event.payload;
            if (state.players.some((player) => player.id === playerId)) {
                return state;
            }
            return {
                ...state,
                players: [
                    ...state.players,
                    {
                        id: playerId,
                        displayName,
                        isLeader: false,
                        guessCount: 0,
                    },
                ],
            };
        }
        case "player_left":
            return {
                ...state,
                players: state.players.filter(
                    (player) => player.id !== event.payload.playerId,
                ),
            };
        case "leader_changed":
            return {
                ...state,
                players: state.players.map((player) => ({
                    ...player,
                    isLeader: player.id === event.payload.newLeaderId,
                })),
            };
        case "game_started":
            return {
                ...state,
                lobby: withStatus(state.lobby, "playing"),
                article: event.payload.article,
                guesses: [],
                revealAll: [],
                players: state.players.map((player) => ({
                    ...player,
                    guessCount: 0,
                })),
            };
        case "guess_result":
            return addGuess(state, event.payload.guess);
        case "game_won":
            return {
                ...state,
                lobby: withStatus(state.lobby, "finished"),
                revealAll: event.payload.positions,
            };
        case "game_abandoned":
            return {
                ...state,
                lobby: withStatus(state.lobby, "abandoned"),
                revealAll: event.payload.positions,
            };
        case "game_reset":
            return {
                ...state,
                lobby: withStatus(state.lobby, "waiting"),
                article: null,
                guesses: [],
                revealAll: [],
                players: state.players.map((player) => ({
                    ...player,
                    guessCount: 0,
                })),
            };
    }
}

export function coopReducer(state: CoopState, action: CoopAction): CoopState {
    switch (action.type) {
        case "loaded":
            return {
                lobby: action.state.lobby,
                players: action.state.players,
                guesses: action.state.guesses,
                article: action.state.article,
                revealAll: action.state.revealAll ?? [],
            };
        case "event":
            return applyEvent(state, action.event);
        case "guess":
            return addGuess(state, action.guess);
        case "started":
            return {
                ...state,
                lobby: withStatus(state.lobby, "playing"),
                article: action.article,
            };
    }
}

export function coopRevealed(state: CoopState): RevealedMap {
    let revealed: RevealedMap = {};
    for (const guess of state.guesses) {
        if (guess.found) revealed = applyPositions(revealed, guess.positions);
    }
    return applyPositions(revealed, state.revealAll);
}

/** Best semantic hint per hidden slot, replayed oldest guess first. */
export function coopHints(state: CoopState, revealed: RevealedMap): HintMap {
    let hints: HintMap = {};
    for (let i = state.guesses.length - 1; i >= 0; i--) {
        const guess = state.guesses[i];
        if (guess)
            hints = applyNearby(hints, guess.word, guess.nearby, revealed);
    }
    return hints;
}

export function coopLastFoundKeys(state: CoopState): Set<string> {
    const latest = state.guesses.find((guess) => guess.found);
    return new Set(
        latest?.positions.map((pos) =>
            posKey(pos.section, pos.part, pos.wordIndex),
        ) ?? [],
    );
}

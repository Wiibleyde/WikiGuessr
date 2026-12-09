import type {
    MaskedArticle,
    MatchKind,
    NearbyGroup,
    Player,
    WordPosition,
} from "./game";

export type CoopLobbyStatus = "waiting" | "playing" | "finished" | "abandoned";

export interface CoopLobbyInfo {
    code: string;
    status: CoopLobbyStatus;
    maxPlayers: number;
    createdAt: string;
}

export interface CoopPlayerInfo {
    id: number;
    displayName: string;
    isLeader: boolean;
    guessCount: number;
}

export interface CoopGuessEntry {
    id: number;
    word: string;
    found: boolean;
    match: MatchKind | null;
    occurrences: number;
    temperature: number | null;
    positions: WordPosition[];
    nearby: NearbyGroup[];
    player: Player;
    createdAt: string;
}

export interface CoopLobbyState {
    lobby: CoopLobbyInfo;
    players: CoopPlayerInfo[];
    guesses: CoopGuessEntry[];
    article: MaskedArticle | null;
    /** Every word of the article, once the game is won or abandoned. */
    revealAll?: WordPosition[];
}

export interface CoopJoinResponse {
    code: string;
    playerId: number;
    playerToken: string;
    isLeader: boolean;
}

/** Result of POST /api/coop/:code/guess. `known: false` guesses are not recorded. */
export interface CoopGuessResponse {
    known: boolean;
    guess: CoopGuessEntry | null;
    won: boolean;
}

/** Server → client messages on the lobby WebSocket. */
export type CoopEvent =
    | {
          type: "player_joined";
          payload: { playerId: number; displayName: string };
      }
    | {
          type: "player_left";
          payload: { playerId: number; displayName: string };
      }
    | {
          type: "leader_changed";
          payload: { newLeaderId: number; displayName: string };
      }
    | { type: "game_started"; payload: { article: MaskedArticle } }
    | { type: "guess_result"; payload: { guess: CoopGuessEntry } }
    | {
          type: "game_won";
          payload: {
              totalGuesses: number;
              playerCount: number;
              positions: WordPosition[];
          };
      }
    | { type: "game_reset"; payload: Record<string, never> }
    | { type: "game_abandoned"; payload: { positions: WordPosition[] } };

export type CoopEventType = CoopEvent["type"];

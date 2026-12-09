import type { CoopJoinResponse } from "@wikiguessr/shared/coop";

export interface CoopSession {
    playerToken: string;
    playerId: number;
}

const tokenKey = (code: string): string => `coop:${code}:token`;
const playerIdKey = (code: string): string => `coop:${code}:playerId`;

// Per tab on purpose: two tabs of the same browser are two players.
export function storeCoopSession(result: CoopJoinResponse): void {
    sessionStorage.setItem(tokenKey(result.code), result.playerToken);
    sessionStorage.setItem(playerIdKey(result.code), String(result.playerId));
}

export function clearCoopSession(code: string): void {
    sessionStorage.removeItem(tokenKey(code));
    sessionStorage.removeItem(playerIdKey(code));
}

export function readCoopSession(code: string): CoopSession | null {
    const playerToken = sessionStorage.getItem(tokenKey(code));
    const playerId = Number(sessionStorage.getItem(playerIdKey(code)));
    if (!playerToken || !Number.isInteger(playerId) || playerId <= 0) {
        return null;
    }
    return { playerToken, playerId };
}

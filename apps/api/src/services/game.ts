import { getPrisma, type Prisma } from "@wikiguessr/db/client";
import { MIN_GUESSES_FOR_HINT } from "@wikiguessr/shared/constants";
import type {
    CompleteGameResponse,
    GameCache,
    GuessResult,
    HintMap,
    HintResponse,
    MaskedArticle,
    RevealedMap,
    RevealResponse,
    StoredGuess,
} from "@wikiguessr/shared/game";
import { allPositions, evaluateGuess, verifyWin } from "#api/game/engine";
import { HttpError } from "#api/http/errors";
import { getDailyGame } from "#api/services/daily-game";
import { getHintImage } from "#api/services/hint-image";
import { hintImageUrl, verifyHint } from "#api/services/hint-signature";

export async function getMaskedArticle(): Promise<MaskedArticle> {
    return (await getDailyGame()).index.article.maskedArticle;
}

export async function submitGuess(word: string): Promise<GuessResult> {
    return evaluateGuess((await getDailyGame()).index, word);
}

function stateKey(userId: string, dailyWikiPageId: number) {
    return { userId_dailyWikiPageId: { userId, dailyWikiPageId } };
}

export async function getGameState(userId: string): Promise<GameCache | null> {
    const { page } = await getDailyGame();
    const state = await getPrisma().gameState.findUnique({
        where: stateKey(userId, page.id),
    });
    if (!state) return null;
    return {
        guesses: state.guesses as unknown as StoredGuess[],
        revealed: state.revealed as unknown as RevealedMap,
        hints: state.hints as unknown as HintMap,
        saved: state.won,
        revealedImages: state.revealedImages as unknown as string[],
    };
}

export async function saveGameState(
    userId: string,
    cache: GameCache,
): Promise<void> {
    const { page } = await getDailyGame();
    const data = {
        guesses: cache.guesses as unknown as Prisma.InputJsonValue,
        revealed: cache.revealed,
        hints: cache.hints as unknown as Prisma.InputJsonValue,
        revealedImages: cache.revealedImages ?? [],
        won: cache.saved ?? false,
    };
    await getPrisma().gameState.upsert({
        where: stateKey(userId, page.id),
        update: data,
        create: { userId, dailyWikiPageId: page.id, ...data },
    });
}

export const WIN_NOT_VERIFIED_MESSAGE =
    "Victoire non vérifiée : tous les mots du titre n'ont pas été trouvés";

export interface CompleteGameInput {
    guessCount: number;
    guessedWords: string[];
    hintsUsed: number;
}

export async function completeGame(
    userId: string,
    input: CompleteGameInput,
): Promise<CompleteGameResponse> {
    const { page, index } = await getDailyGame();
    if (!verifyWin(index, input.guessedWords)) {
        throw new HttpError(400, WIN_NOT_VERIFIED_MESSAGE);
    }
    const prisma = getPrisma();
    // The first completion counts: replaying the request never improves a score or a rank.
    const result = await prisma.gameResult.upsert({
        where: stateKey(userId, page.id),
        update: {},
        create: {
            userId,
            dailyWikiPageId: page.id,
            guessCount: input.guessCount,
            hintsUsed: input.hintsUsed,
            won: true,
        },
    });
    // Arrival order, ties on the timestamp broken by id: the order of the daily leaderboard.
    const rank = await prisma.gameResult.count({
        where: {
            dailyWikiPageId: page.id,
            won: true,
            OR: [
                { createdAt: { lt: result.createdAt } },
                { createdAt: result.createdAt, id: { lte: result.id } },
            ],
        },
    });
    return { success: true, resultId: result.id, rank };
}

export async function revealAll(words: string[]): Promise<RevealResponse> {
    const { index } = await getDailyGame();
    if (!verifyWin(index, words)) {
        throw new HttpError(403, WIN_NOT_VERIFIED_MESSAGE);
    }
    return { positions: allPositions(index.article) };
}

export interface HintRequest {
    hintIndex: number;
    guessCount: number;
    won: boolean;
}

export const HINT_LOCKED_MESSAGE = `Les indices images se débloquent après ${MIN_GUESSES_FOR_HINT} essais`;

/**
 * Anonymous players are trusted with their own count; a signed-in player's comes from the state
 * they saved, so that the lock holds for the leaderboard accounts.
 */
async function isHintUnlocked(
    userId: string | null,
    pageId: number,
    request: HintRequest,
): Promise<boolean> {
    if (userId === null) {
        return request.won || request.guessCount >= MIN_GUESSES_FOR_HINT;
    }
    const state = await getPrisma().gameState.findUnique({
        where: stateKey(userId, pageId),
        select: { guesses: true, won: true },
    });
    if (!state) return false;
    const guessCount = Array.isArray(state.guesses) ? state.guesses.length : 0;
    return state.won || guessCount >= MIN_GUESSES_FOR_HINT;
}

export async function getHint(
    userId: string | null,
    request: HintRequest,
): Promise<HintResponse> {
    const { page, dayKey } = await getDailyGame();
    if (!(await isHintUnlocked(userId, page.id, request))) {
        throw new HttpError(403, HINT_LOCKED_MESSAGE);
    }
    if (request.hintIndex >= page.images.length) {
        throw new HttpError(
            404,
            `Aucune image disponible pour l'indice ${request.hintIndex}`,
        );
    }
    return {
        imageUrl: hintImageUrl(dayKey, request.hintIndex),
        hintIndex: request.hintIndex,
        totalImages: page.images.length,
    };
}

export async function getHintImageBytes(
    index: number,
    sig: string,
): Promise<Uint8Array> {
    const { page, dayKey } = await getDailyGame();
    if (!verifyHint(dayKey, index, sig)) {
        throw new HttpError(403, "Indice non débloqué");
    }
    const imageUrl = page.images[index];
    if (imageUrl === undefined) {
        throw new HttpError(404, "Aucune image disponible pour cet indice");
    }
    const image = await getHintImage(dayKey, index, imageUrl);
    if (!image) throw new HttpError(502, "Impossible de récupérer l'image");
    return image;
}

export interface GameResultData {
    id: number;
    guessCount: number;
    hintsUsed: number;
    won: boolean;
    createdAt: string;
    date: string;
    articleTitle: string;
}

export interface ProfileStats {
    totalGames: number;
    totalWins: number;
    winRate: number;
    averageGuesses: number;
    averageHints: number;
    results: GameResultData[];
}

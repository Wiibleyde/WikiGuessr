import type { ReactNode } from "react";
import { ErrorMessage } from "@/components/ui/ErrorMessage";
import { Loader } from "@/components/ui/Loader";
import { useDailyGame } from "@/hooks/useDailyGame";
import { DailyLeaderboard } from "./DailyLeaderboard";
import { GameHeader } from "./GameHeader";
import { GameLayout } from "./GameLayout";
import { ImageHints } from "./ImageHints";

export function SingleMode(): ReactNode {
    const game = useDailyGame();

    if (game.loadError) {
        return (
            <ErrorMessage
                title="Impossible de charger l'article du jour"
                message={game.loadError}
                onRetry={game.retry}
            />
        );
    }
    if (game.loading || !game.article) {
        return <Loader message="Chargement de l'article du jour…" />;
    }

    const { article, cache } = game;
    const hintsUsed = cache.revealedImages?.length ?? 0;

    return (
        <GameLayout
            header={
                <GameHeader
                    date={article.date}
                    percentage={game.percentage}
                    guessCount={cache.guesses.length}
                    hintsUsed={hintsUsed}
                    won={game.won}
                    yesterday={game.yesterday}
                    todayRank={game.todayRank}
                    guessing={game.guessing}
                    notice={game.notice}
                    onSubmit={game.submit}
                />
            }
            panels={
                <>
                    <ImageHints
                        imageCount={article.imageCount}
                        images={game.images}
                        hintsUsed={hintsUsed}
                        guessCount={cache.guesses.length}
                        won={game.won}
                        revealing={game.revealingHint}
                        error={game.hintError}
                        onReveal={game.revealHint}
                    />
                    {game.won && <DailyLeaderboard />}
                </>
            }
            article={article}
            revealed={cache.revealed}
            hints={cache.hints}
            lastFoundKeys={game.lastFoundKeys}
            guesses={cache.guesses}
            latestWords={game.latestWords}
            won={game.won}
        />
    );
}

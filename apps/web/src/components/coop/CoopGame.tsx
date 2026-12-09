import type { MaskedArticle, StoredGuess } from "@wikiguessr/shared/game";
import { computeRevealPercentage, posKey } from "@wikiguessr/shared/positions";
import { LogOut, RotateCcw, WifiOff } from "lucide-react";
import { type ReactNode, useMemo, useState } from "react";
import { GameHeader } from "@/components/game/GameHeader";
import { GameLayout } from "@/components/game/GameLayout";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { Spinner } from "@/components/ui/Spinner";
import type { useCoopLobby } from "@/hooks/useCoopLobby";
import { CoopCodeShare } from "./CoopCodeShare";
import { PlayerList } from "./PlayerList";

interface CoopGameProps {
    code: string;
    meId: number;
    article: MaskedArticle;
    lobby: ReturnType<typeof useCoopLobby>;
    onLeave: () => void;
}

export function CoopGame({
    code,
    meId,
    article,
    lobby,
    onLeave,
}: CoopGameProps): ReactNode {
    const [confirmAbandon, setConfirmAbandon] = useState(false);
    const { state } = lobby;
    const status = state.lobby?.status;
    const won = status === "finished";
    const abandoned = status === "abandoned";
    const over = won || abandoned;
    const guesses = useMemo(
        (): StoredGuess[] =>
            state.guesses.map((guess) => ({
                ...guess,
                slots: guess.positions.map((pos) =>
                    posKey(pos.section, pos.part, pos.wordIndex),
                ),
            })),
        [state.guesses],
    );

    return (
        <>
            <GameLayout
                header={
                    <GameHeader
                        coop
                        date={article.date}
                        percentage={computeRevealPercentage(
                            lobby.revealed,
                            article,
                        )}
                        guessCount={state.guesses.length}
                        hintsUsed={0}
                        won={won}
                        abandoned={abandoned}
                        guessing={lobby.guessing}
                        notice={lobby.notice}
                        onSubmit={lobby.submit}
                    />
                }
                panels={
                    <div className="flex flex-col gap-3 rounded-xl border border-border bg-surface p-3 shadow-sm sm:flex-row sm:items-center sm:justify-between">
                        <div className="flex flex-wrap items-center gap-3">
                            <CoopCodeShare code={code} variant="compact" />
                            <PlayerList
                                players={state.players}
                                meId={meId}
                                variant="chips"
                            />
                            {lobby.socketStatus === "reconnecting" && (
                                <span
                                    role="status"
                                    className="inline-flex items-center gap-1.5 text-warning-text text-xs"
                                >
                                    <WifiOff
                                        aria-hidden="true"
                                        className="size-3.5"
                                    />
                                    Reconnexion…
                                </span>
                            )}
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                            {lobby.isLeader && over && (
                                <Button
                                    size="md"
                                    onClick={lobby.restart}
                                    disabled={lobby.actionPending}
                                >
                                    {lobby.actionPending ? (
                                        <Spinner />
                                    ) : (
                                        <RotateCcw
                                            aria-hidden="true"
                                            className="size-4"
                                        />
                                    )}
                                    Nouvelle partie
                                </Button>
                            )}
                            {lobby.isLeader && !over && (
                                <Button
                                    variant="danger"
                                    onClick={() => setConfirmAbandon(true)}
                                    disabled={lobby.actionPending}
                                >
                                    Abandonner
                                </Button>
                            )}
                            <Button variant="outline" onClick={onLeave}>
                                <LogOut aria-hidden="true" className="size-4" />
                                Quitter
                            </Button>
                        </div>
                        {lobby.actionError && (
                            <p
                                role="alert"
                                className="text-danger text-sm sm:basis-full"
                            >
                                {lobby.actionError}
                            </p>
                        )}
                        {!lobby.isLeader && over && (
                            <p className="text-muted text-sm sm:basis-full">
                                L'hôte peut lancer une nouvelle partie.
                            </p>
                        )}
                    </div>
                }
                article={article}
                revealed={lobby.revealed}
                hints={lobby.hints}
                lastFoundKeys={lobby.lastFoundKeys}
                guesses={guesses}
                latestWords={lobby.latestWords}
                won={won}
                over={over}
            />
            <Modal
                open={confirmAbandon}
                onClose={() => setConfirmAbandon(false)}
                title="Abandonner la partie ?"
                subtitle="La réponse sera révélée pour tout le monde."
            >
                <div className="flex gap-3">
                    <Button
                        variant="outline"
                        className="flex-1"
                        onClick={() => setConfirmAbandon(false)}
                    >
                        Continuer
                    </Button>
                    <Button
                        variant="dangerSolid"
                        className="flex-1"
                        onClick={() => {
                            setConfirmAbandon(false);
                            void lobby.abandon();
                        }}
                    >
                        Abandonner
                    </Button>
                </div>
            </Modal>
        </>
    );
}

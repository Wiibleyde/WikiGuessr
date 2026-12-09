import { COOP_MAX_PLAYERS } from "@wikiguessr/shared/constants";
import type { CoopPlayerInfo } from "@wikiguessr/shared/coop";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/Button";
import { PageLayout } from "@/components/ui/PageLayout";
import { Spinner } from "@/components/ui/Spinner";
import { plural } from "@/lib/format";
import { CoopCodeShare } from "./CoopCodeShare";
import { PlayerList } from "./PlayerList";

interface CoopWaitingProps {
    code: string;
    players: CoopPlayerInfo[];
    meId: number;
    isLeader: boolean;
    pending: boolean;
    error: string | null;
    onStart: () => void;
    onLeave: () => void;
}

export function CoopWaiting({
    code,
    players,
    meId,
    isLeader,
    pending,
    error,
    onStart,
    onLeave,
}: CoopWaitingProps): ReactNode {
    return (
        <PageLayout
            icon="🤝"
            title="Lobby Co-op"
            subtitle="En attente du lancement de la partie"
        >
            <CoopCodeShare code={code} />

            <section className="overflow-hidden rounded-xl border border-border bg-surface shadow-sm">
                <h2 className="border-subtle border-b bg-page px-4 py-2.5 font-semibold text-sm text-text-secondary">
                    {plural(players.length, "joueur", "joueurs")} (max{" "}
                    {COOP_MAX_PLAYERS})
                </h2>
                <PlayerList players={players} meId={meId} />
            </section>

            {isLeader ? (
                <Button
                    size="lg"
                    className="w-full"
                    onClick={onStart}
                    disabled={pending}
                >
                    {pending && <Spinner />}
                    Lancer la partie
                </Button>
            ) : (
                <p
                    className="py-3 text-center text-muted text-sm"
                    aria-live="polite"
                >
                    En attente de l'hôte pour lancer la partie…
                </p>
            )}
            {error && (
                <p role="alert" className="text-center text-danger text-sm">
                    {error}
                </p>
            )}
            <Button variant="danger" className="w-full" onClick={onLeave}>
                Quitter le lobby
            </Button>
        </PageLayout>
    );
}

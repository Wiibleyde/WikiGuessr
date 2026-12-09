import { useNavigate } from "@tanstack/react-router";
import { type ReactNode, useCallback, useEffect, useState } from "react";
import { ErrorMessage } from "@/components/ui/ErrorMessage";
import { Loader } from "@/components/ui/Loader";
import { useCoopLobby } from "@/hooks/useCoopLobby";
import { postCoopAction } from "@/lib/api/endpoints";
import {
    type CoopSession,
    clearCoopSession,
    readCoopSession,
} from "@/lib/coop/session";
import { CoopGame } from "./CoopGame";
import { CoopJoinForm } from "./CoopJoinForm";
import { CoopWaiting } from "./CoopWaiting";

export function Lobby({ code }: { code: string }): ReactNode {
    // undefined until mounted: the session lives in this tab's sessionStorage.
    const [session, setSession] = useState<CoopSession | null | undefined>(
        undefined,
    );
    const [joinNotice, setJoinNotice] = useState<string | undefined>(undefined);

    useEffect(() => {
        setSession(readCoopSession(code));
    }, [code]);

    const dropSession = useCallback(
        (notice: string) => {
            clearCoopSession(code);
            setJoinNotice(notice);
            setSession(null);
        },
        [code],
    );

    if (session === undefined) return <Loader message="Chargement du lobby…" />;
    if (session === null) {
        return (
            <CoopJoinForm
                code={code}
                notice={joinNotice}
                onJoined={setSession}
            />
        );
    }
    return (
        <JoinedLobby
            code={code}
            session={session}
            onSessionInvalid={dropSession}
        />
    );
}

interface JoinedLobbyProps {
    code: string;
    session: CoopSession;
    onSessionInvalid: (notice: string) => void;
}

function JoinedLobby({
    code,
    session,
    onSessionInvalid,
}: JoinedLobbyProps): ReactNode {
    const navigate = useNavigate();
    const lobby = useCoopLobby(code, session);
    const { problem } = lobby;

    useEffect(() => {
        if (problem === "not-a-player") {
            onSessionInvalid(
                "Vous ne faites plus partie de ce lobby. Rejoignez-le à nouveau.",
            );
        }
    }, [problem, onSessionInvalid]);

    const leave = useCallback(async () => {
        try {
            await postCoopAction(code, "leave", session.playerToken);
        } catch {
            // Best effort: the local session is dropped either way.
        }
        clearCoopSession(code);
        await navigate({ to: "/coop" });
    }, [code, session.playerToken, navigate]);

    if (problem === "gone") {
        return (
            <ErrorMessage
                title="Lobby introuvable"
                message="Ce lobby n'existe plus. Créez-en un nouveau depuis la page Co-op."
            />
        );
    }
    if (!lobby.loaded) {
        if (lobby.loadError) {
            return (
                <ErrorMessage
                    message={lobby.loadError}
                    onRetry={() => void lobby.retry()}
                />
            );
        }
        return <Loader message="Chargement du lobby…" />;
    }

    const { state } = lobby;
    const status = state.lobby?.status ?? "waiting";
    if (status === "waiting" || !state.article) {
        return (
            <CoopWaiting
                code={code}
                players={state.players}
                meId={session.playerId}
                isLeader={lobby.isLeader}
                pending={lobby.actionPending}
                error={lobby.actionError}
                onStart={() => void lobby.start()}
                onLeave={() => void leave()}
            />
        );
    }
    return (
        <CoopGame
            code={code}
            meId={session.playerId}
            article={state.article}
            lobby={lobby}
            onLeave={() => void leave()}
        />
    );
}

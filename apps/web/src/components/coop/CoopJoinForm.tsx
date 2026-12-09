import { type FormEvent, type ReactNode, useState } from "react";
import { Button } from "@/components/ui/Button";
import { PageLayout } from "@/components/ui/PageLayout";
import { Spinner } from "@/components/ui/Spinner";
import { errorText } from "@/lib/api/client";
import { joinLobby } from "@/lib/api/endpoints";
import { type CoopSession, storeCoopSession } from "@/lib/coop/session";
import { useSessionUser } from "@/lib/session";
import { DisplayNameField } from "./DisplayNameField";

interface CoopJoinFormProps {
    code: string;
    notice?: string;
    onJoined: (session: CoopSession) => void;
}

export function CoopJoinForm({
    code,
    notice,
    onJoined,
}: CoopJoinFormProps): ReactNode {
    const { user } = useSessionUser();
    const [displayName, setDisplayName] = useState(user?.name ?? "");
    const [joining, setJoining] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const submit = async (event: FormEvent): Promise<void> => {
        event.preventDefault();
        const name = displayName.trim();
        if (joining) return;
        if (!name) {
            setError("Choisissez un pseudo.");
            return;
        }
        setJoining(true);
        setError(null);
        try {
            const result = await joinLobby(code, name);
            storeCoopSession(result);
            onJoined({
                playerToken: result.playerToken,
                playerId: result.playerId,
            });
        } catch (err) {
            setError(errorText(err));
            setJoining(false);
        }
    };

    return (
        <PageLayout
            icon="🤝"
            title="Rejoindre la partie"
            subtitle={`Lobby ${code}`}
        >
            <form
                onSubmit={submit}
                className="mx-auto flex max-w-sm flex-col gap-4"
            >
                {notice && (
                    <p className="rounded-lg border border-warning/30 bg-warning-light/60 px-4 py-3 text-sm text-warning-text">
                        {notice}
                    </p>
                )}
                <DisplayNameField
                    id="join-display-name"
                    value={displayName}
                    onChange={setDisplayName}
                />
                <Button type="submit" size="lg" disabled={joining}>
                    {joining && <Spinner />}
                    Rejoindre le lobby
                </Button>
                {error && (
                    <p role="alert" className="text-center text-danger text-sm">
                        {error}
                    </p>
                )}
            </form>
        </PageLayout>
    );
}

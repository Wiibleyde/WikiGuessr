import { useNavigate } from "@tanstack/react-router";
import { COOP_CODE_REGEX } from "@wikiguessr/shared/constants";
import { type FormEvent, type ReactNode, useState } from "react";
import { Button } from "@/components/ui/Button";
import { CodeInput } from "@/components/ui/CodeInput";
import { PageLayout } from "@/components/ui/PageLayout";
import { Spinner } from "@/components/ui/Spinner";
import { errorText } from "@/lib/api/client";
import { createLobby } from "@/lib/api/endpoints";
import { cn } from "@/lib/cn";
import { storeCoopSession } from "@/lib/coop/session";
import { useSessionUser } from "@/lib/session";
import { DisplayNameField } from "./DisplayNameField";

type Mode = "join" | "create";

export function CoopHome(): ReactNode {
    const navigate = useNavigate();
    const { user } = useSessionUser();
    const [mode, setMode] = useState<Mode>("join");
    const [displayName, setDisplayName] = useState(user?.name ?? "");
    const [code, setCode] = useState("");
    const [creating, setCreating] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const create = async (event: FormEvent): Promise<void> => {
        event.preventDefault();
        const name = displayName.trim();
        if (creating) return;
        if (!name) {
            setError("Choisissez un pseudo.");
            return;
        }
        setCreating(true);
        setError(null);
        try {
            const result = await createLobby(name);
            storeCoopSession(result);
            await navigate({
                to: "/coop/$code",
                params: { code: result.code },
            });
        } catch (err) {
            setError(errorText(err));
            setCreating(false);
        }
    };

    const join = (event: FormEvent): void => {
        event.preventDefault();
        if (!COOP_CODE_REGEX.test(code)) {
            setError("Le code d'un lobby fait 6 caractères.");
            return;
        }
        void navigate({ to: "/coop/$code", params: { code } });
    };

    const tab = (value: Mode, label: string): ReactNode => (
        <button
            type="button"
            onClick={() => {
                setMode(value);
                setError(null);
            }}
            aria-pressed={mode === value}
            className={cn(
                "h-10 flex-1 rounded-md px-4 font-medium text-sm transition-colors",
                mode === value
                    ? "bg-surface text-primary-text shadow-sm"
                    : "text-muted hover:text-text",
            )}
        >
            {label}
        </button>
    );

    return (
        <PageLayout
            icon="🤝"
            title="Mode Co-op"
            subtitle="Jouez à plusieurs pour deviner l'article Wikipédia !"
        >
            <div className="mx-auto max-w-sm space-y-6">
                <div className="flex rounded-lg bg-subtle/70 p-1">
                    {tab("join", "Rejoindre un lobby")}
                    {tab("create", "Créer un lobby")}
                </div>

                {mode === "create" ? (
                    <form onSubmit={create} className="flex flex-col gap-4">
                        <DisplayNameField
                            id="create-display-name"
                            value={displayName}
                            onChange={setDisplayName}
                        />
                        <Button type="submit" size="lg" disabled={creating}>
                            {creating && <Spinner />}
                            Créer le lobby
                        </Button>
                    </form>
                ) : (
                    <form onSubmit={join} className="flex flex-col gap-4">
                        <div>
                            <label
                                htmlFor="join-code"
                                className="mb-3 block text-center font-medium text-sm text-text-secondary"
                            >
                                Code du lobby
                            </label>
                            <CodeInput
                                id="join-code"
                                length={6}
                                value={code}
                                onChange={setCode}
                            />
                        </div>
                        <Button type="submit" size="lg">
                            Rejoindre le lobby
                        </Button>
                    </form>
                )}

                {error && (
                    <p role="alert" className="text-center text-danger text-sm">
                        {error}
                    </p>
                )}
            </div>
        </PageLayout>
    );
}

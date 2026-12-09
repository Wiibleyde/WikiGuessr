import { useQuery } from "@tanstack/react-query";
import { type ReactNode, useState } from "react";
import { DiscordMark } from "@/components/brand/DiscordMark";
import { Modal } from "@/components/ui/Modal";
import { Spinner } from "@/components/ui/Spinner";
import { signInWithDiscord } from "@/lib/auth";
import { authConfigQueryOptions } from "@/lib/queries";

interface LoginDialogProps {
    open: boolean;
    onClose: () => void;
}

export function LoginDialog({ open, onClose }: LoginDialogProps): ReactNode {
    const { data, isPending, isError } = useQuery({
        ...authConfigQueryOptions,
        enabled: open,
    });
    const [redirecting, setRedirecting] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const signIn = async (): Promise<void> => {
        setRedirecting(true);
        setError(null);
        try {
            await signInWithDiscord();
        } catch {
            setError("Connexion impossible pour le moment. Réessayez.");
            setRedirecting(false);
        }
    };

    return (
        <Modal
            open={open}
            onClose={onClose}
            title="Se connecter"
            subtitle="Sauvegardez votre progression et entrez au classement"
        >
            {isPending && open ? (
                <div className="flex justify-center py-3 text-muted">
                    <Spinner className="size-5" />
                </div>
            ) : data?.discord ? (
                <button
                    type="button"
                    onClick={signIn}
                    disabled={redirecting}
                    className="flex h-12 w-full items-center justify-center gap-3 rounded-xl bg-[#4752c4] px-4 font-semibold text-sm text-white shadow-sm transition-colors hover:bg-[#3c45a5] disabled:opacity-70"
                >
                    {redirecting ? (
                        <Spinner />
                    ) : (
                        <DiscordMark className="size-5" />
                    )}
                    Continuer avec Discord
                </button>
            ) : (
                <p role="alert" className="text-center text-muted text-sm">
                    {isError
                        ? "Impossible de joindre le serveur. Réessayez plus tard."
                        : "La connexion n'est pas disponible pour le moment."}
                </p>
            )}
            {error && (
                <p role="alert" className="text-center text-danger text-sm">
                    {error}
                </p>
            )}
        </Modal>
    );
}

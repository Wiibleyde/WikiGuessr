import {
    type ErrorComponentProps,
    Link,
    useRouter,
} from "@tanstack/react-router";
import type { ReactNode } from "react";
import { buttonClass } from "@/components/ui/Button";
import { errorText } from "@/lib/api/client";

export function RouteError({ error, reset }: ErrorComponentProps): ReactNode {
    const router = useRouter();
    return (
        <div className="flex min-h-[70vh] items-center justify-center px-6">
            <div className="mx-auto max-w-md text-center">
                <div className="mx-auto mb-8 flex size-24 items-center justify-center rounded-full bg-danger-light shadow-inner">
                    <span aria-hidden="true" className="select-none text-5xl">
                        🚫
                    </span>
                </div>
                <h1 className="mb-2 font-extrabold font-heading text-3xl text-text tracking-tight">
                    Une erreur s'est produite
                </h1>
                <p className="mb-6 text-muted text-sm">
                    Si le problème persiste, revenez à l'accueil.
                </p>
                <div
                    className="mb-8 rounded-xl border border-danger/20 bg-danger-light/50 px-5 py-4 text-left"
                    role="alert"
                >
                    <p className="break-words text-danger-text text-sm">
                        {errorText(error)}
                    </p>
                </div>
                <div className="flex flex-wrap items-center justify-center gap-3">
                    <button
                        type="button"
                        onClick={() => {
                            reset();
                            void router.invalidate();
                        }}
                        className={buttonClass("outline", "lg")}
                    >
                        ↻ Réessayer
                    </button>
                    <Link to="/" className={buttonClass("primary", "lg")}>
                        ← Retour à l'accueil
                    </Link>
                </div>
            </div>
        </div>
    );
}

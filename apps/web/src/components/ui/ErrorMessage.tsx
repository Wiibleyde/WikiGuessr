import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { buttonClass } from "./Button";

interface ErrorMessageProps {
    message: string;
    title?: string;
    onRetry?: () => void;
}

export function ErrorMessage({
    message,
    title = "Quelque chose s'est mal passé",
    onRetry,
}: ErrorMessageProps): ReactNode {
    return (
        <div className="flex min-h-[50vh] w-full items-center justify-center px-6 py-10">
            <div className="mx-auto max-w-md text-center">
                <div className="mx-auto mb-6 flex size-20 items-center justify-center rounded-full bg-danger-light">
                    <span aria-hidden="true" className="select-none text-4xl">
                        ⚠️
                    </span>
                </div>
                <h2 className="mb-3 font-extrabold font-heading text-2xl text-text tracking-tight">
                    {title}
                </h2>
                <div
                    className="mb-8 rounded-xl border border-danger/20 bg-danger-light/50 px-5 py-4"
                    role="alert"
                >
                    <p className="text-danger-text text-sm">{message}</p>
                </div>
                <div className="flex flex-wrap items-center justify-center gap-3">
                    {onRetry && (
                        <button
                            type="button"
                            onClick={onRetry}
                            className={buttonClass("outline", "lg")}
                        >
                            ↻ Réessayer
                        </button>
                    )}
                    <Link to="/" className={buttonClass("primary", "lg")}>
                        ← Retour à l'accueil
                    </Link>
                </div>
            </div>
        </div>
    );
}

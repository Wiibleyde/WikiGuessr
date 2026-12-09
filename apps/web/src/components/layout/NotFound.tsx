import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { buttonClass } from "@/components/ui/Button";

export function NotFound(): ReactNode {
    return (
        <div className="flex min-h-[70vh] items-center justify-center px-6">
            <div className="mx-auto max-w-md text-center">
                <div aria-hidden="true" className="relative mb-8 select-none">
                    <span className="block font-black text-[7rem] text-subtle leading-none sm:text-[9rem]">
                        404
                    </span>
                    <span className="pointer-events-none absolute inset-0 flex items-center justify-center text-6xl drop-shadow-sm">
                        🔍
                    </span>
                </div>
                <h1 className="mb-3 font-extrabold font-heading text-3xl text-text tracking-tight">
                    Page introuvable
                </h1>
                <p className="mb-8 text-base text-muted leading-relaxed">
                    Cette page n'existe pas ou a été déplacée. Revenez à
                    l'accueil pour continuer à jouer !
                </p>
                <Link to="/" className={buttonClass("primary", "lg")}>
                    ← Retour à l'accueil
                </Link>
            </div>
        </div>
    );
}

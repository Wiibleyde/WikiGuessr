import {
    HINT_PENALTY,
    MIN_GUESSES_FOR_HINT,
} from "@wikiguessr/shared/constants";
import { ChevronDown } from "lucide-react";
import { type ReactNode, useId, useState } from "react";
import { buttonClass } from "@/components/ui/Button";
import { ImageLightbox } from "@/components/ui/ImageLightbox";
import { Spinner } from "@/components/ui/Spinner";
import { cn } from "@/lib/cn";

interface ImageHintsProps {
    imageCount: number;
    /** Revealed hint images (all of them once the game is won). */
    images: string[];
    hintsUsed: number;
    guessCount: number;
    won: boolean;
    revealing: boolean;
    error: string | null;
    onReveal: () => void;
}

export function ImageHints({
    imageCount,
    images,
    hintsUsed,
    guessCount,
    won,
    revealing,
    error,
    onReveal,
}: ImageHintsProps): ReactNode {
    const [expanded, setExpanded] = useState(true);
    const [zoomed, setZoomed] = useState<number | null>(null);
    const panelId = useId();

    if (imageCount === 0) return null;

    const unlocked = won || guessCount >= MIN_GUESSES_FOR_HINT;
    const canReveal = !won && unlocked && hintsUsed < imageCount;
    const zoomedUrl = zoomed === null ? undefined : images[zoomed];

    return (
        <section
            aria-labelledby={`${panelId}-title`}
            className="overflow-hidden rounded-xl border border-border bg-surface shadow-sm"
        >
            <div className="flex flex-wrap items-center justify-between gap-2 border-subtle border-b px-4 py-2.5">
                <h2
                    id={`${panelId}-title`}
                    className="flex items-center gap-2 font-medium text-sm text-text-secondary"
                >
                    <span aria-hidden="true">🖼️</span>
                    Indices images
                    <span className="text-muted text-xs tabular-nums">
                        ({hintsUsed}/{imageCount})
                    </span>
                </h2>
                <div className="flex items-center gap-2">
                    {canReveal && (
                        <button
                            type="button"
                            onClick={onReveal}
                            disabled={revealing}
                            className={buttonClass("warning", "sm")}
                        >
                            {revealing && <Spinner className="size-3" />}
                            Révéler une image (+{HINT_PENALTY} essais)
                        </button>
                    )}
                    {images.length > 0 && (
                        <button
                            type="button"
                            onClick={() => setExpanded((value) => !value)}
                            aria-expanded={expanded}
                            aria-controls={panelId}
                            className={buttonClass("ghost", "sm", "px-2")}
                        >
                            {expanded ? "Masquer" : "Afficher"}
                            <ChevronDown
                                aria-hidden="true"
                                className={cn(
                                    "size-3.5 transition-transform",
                                    expanded && "rotate-180",
                                )}
                            />
                        </button>
                    )}
                </div>
            </div>

            {images.length > 0 && expanded && (
                <div
                    id={panelId}
                    className="flex gap-3 overflow-x-auto p-3 sm:flex-wrap sm:gap-4 sm:p-4"
                >
                    {images.map((url, i) => (
                        <button
                            key={url}
                            type="button"
                            onClick={() => setZoomed(i)}
                            aria-label={`Agrandir l'indice ${i + 1}`}
                            className="shrink-0 cursor-zoom-in overflow-hidden rounded-lg border border-subtle bg-page shadow-sm"
                        >
                            <img
                                src={url}
                                alt={`Indice ${i + 1}`}
                                loading="lazy"
                                className="pointer-events-none h-36 w-auto select-none object-contain sm:h-48"
                                draggable={false}
                            />
                        </button>
                    ))}
                </div>
            )}

            {images.length === 0 && (
                <div className="space-y-2 px-4 py-3 text-center">
                    <p className="text-muted text-xs">
                        {unlocked
                            ? `Révélez des images de l'article pour vous aider. Chaque image ajoute ${HINT_PENALTY} essais à votre score.`
                            : `Les indices images se débloquent après ${MIN_GUESSES_FOR_HINT} essais. Chaque image ajoutera ${HINT_PENALTY} essais à votre score.`}
                    </p>
                    {!unlocked && (
                        <div className="mx-auto flex max-w-56 items-center gap-2">
                            <div
                                className="h-1.5 flex-1 overflow-hidden rounded-full bg-subtle"
                                role="progressbar"
                                aria-label="Essais avant les indices"
                                aria-valuenow={guessCount}
                                aria-valuemin={0}
                                aria-valuemax={MIN_GUESSES_FOR_HINT}
                            >
                                <div
                                    className="h-full rounded-full bg-warning"
                                    style={{
                                        width: `${(guessCount / MIN_GUESSES_FOR_HINT) * 100}%`,
                                    }}
                                />
                            </div>
                            <span className="text-muted text-xs tabular-nums">
                                {guessCount}/{MIN_GUESSES_FOR_HINT}
                            </span>
                        </div>
                    )}
                </div>
            )}

            {error && (
                <p
                    role="alert"
                    className="px-4 pb-3 text-center text-danger text-xs"
                >
                    {error}
                </p>
            )}

            {zoomedUrl && (
                <ImageLightbox
                    url={zoomedUrl}
                    alt={`Indice ${(zoomed ?? 0) + 1}`}
                    onClose={() => setZoomed(null)}
                />
            )}
        </section>
    );
}

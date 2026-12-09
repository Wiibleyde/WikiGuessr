import { X } from "lucide-react";
import { type ReactNode, useEffect, useRef } from "react";

interface ImageLightboxProps {
    url: string;
    alt: string;
    onClose: () => void;
}

export function ImageLightbox({
    url,
    alt,
    onClose,
}: ImageLightboxProps): ReactNode {
    const ref = useRef<HTMLDialogElement>(null);

    useEffect(() => {
        ref.current?.showModal();
    }, []);

    return (
        // biome-ignore lint/a11y/useKeyWithClickEvents: a click outside the image closes; the keyboard closes with Escape natively
        <dialog
            ref={ref}
            aria-label={alt}
            onClose={onClose}
            onClick={(event) => {
                if (event.target === event.currentTarget) onClose();
            }}
            className="m-auto max-h-none max-w-none cursor-zoom-out bg-transparent p-4 open:animate-fade-in"
        >
            <div className="relative cursor-default">
                <img
                    src={url}
                    alt={alt}
                    className="max-h-[85vh] max-w-[90vw] select-none rounded-xl object-contain shadow-2xl"
                    draggable={false}
                />
                <button
                    type="button"
                    aria-label="Fermer"
                    onClick={onClose}
                    className="absolute -top-3 -right-3 rounded-full bg-surface p-1.5 text-text shadow-lg transition-colors hover:text-danger"
                >
                    <X aria-hidden="true" className="size-5" />
                </button>
            </div>
        </dialog>
    );
}

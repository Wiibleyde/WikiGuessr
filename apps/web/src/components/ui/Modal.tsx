import { X } from "lucide-react";
import { type ReactNode, useEffect, useId, useRef } from "react";
import { cn } from "@/lib/cn";

interface ModalProps {
    open: boolean;
    onClose: () => void;
    title: string;
    subtitle?: string;
    children?: ReactNode;
    className?: string;
}

/** A native modal <dialog>: focus trap, Escape and inert background come from the browser. */
export function Modal({
    open,
    onClose,
    title,
    subtitle,
    children,
    className,
}: ModalProps): ReactNode {
    const ref = useRef<HTMLDialogElement>(null);
    const titleId = useId();

    useEffect(() => {
        const dialog = ref.current;
        if (!dialog) return;
        if (open && !dialog.open) dialog.showModal();
        if (!open && dialog.open) dialog.close();
    }, [open]);

    return (
        // biome-ignore lint/a11y/useKeyWithClickEvents: a click on the backdrop closes; the keyboard closes with Escape natively
        <dialog
            ref={ref}
            aria-labelledby={titleId}
            onClose={onClose}
            onClick={(event) => {
                if (event.target === event.currentTarget) onClose();
            }}
            className="m-auto w-[calc(100%-2rem)] max-w-sm rounded-2xl bg-transparent p-0 text-text open:animate-bounce-in"
        >
            <div
                className={cn(
                    "relative flex flex-col gap-6 rounded-2xl bg-surface p-6 shadow-2xl sm:p-8",
                    className,
                )}
            >
                <button
                    type="button"
                    aria-label="Fermer"
                    onClick={onClose}
                    className="absolute top-3 right-3 rounded-lg p-1.5 text-muted transition-colors hover:bg-page hover:text-text"
                >
                    <X aria-hidden="true" className="size-5" />
                </button>
                <div className="pr-6 text-center sm:px-6">
                    <h2
                        id={titleId}
                        className="font-extrabold font-heading text-2xl text-text"
                    >
                        {title}
                    </h2>
                    {subtitle && (
                        <p className="mt-1 text-muted text-sm">{subtitle}</p>
                    )}
                </div>
                <div className="flex flex-col gap-3">{children}</div>
            </div>
        </dialog>
    );
}

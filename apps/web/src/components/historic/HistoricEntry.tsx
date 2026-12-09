import type { PageEntry } from "@wikiguessr/shared/historic";
import { ExternalLink } from "lucide-react";
import type { ReactNode } from "react";
import { buttonClass } from "@/components/ui/Button";
import { formatLongDate, plural } from "@/lib/format";

export function HistoricEntry({ page }: { page: PageEntry }): ReactNode {
    return (
        <li className="flex flex-col gap-3 rounded-xl border border-border bg-surface px-4 py-3 shadow-sm sm:flex-row sm:items-center sm:justify-between">
            <div className="flex min-w-0 flex-col">
                <span className="text-muted text-xs">
                    {formatLongDate(page.date)} ·{" "}
                    {plural(
                        page.resolvedCount,
                        "joueur a trouvé",
                        "joueurs ont trouvé",
                    )}
                </span>
                <span className="break-words font-medium text-sm text-text">
                    {page.title}
                </span>
            </div>
            {page.url ? (
                <a
                    href={page.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={buttonClass("outline", "md", "shrink-0")}
                    aria-label={`Lire « ${page.title} » sur Wikipédia (nouvel onglet)`}
                >
                    Lire sur Wikipédia
                    <ExternalLink aria-hidden="true" className="size-3.5" />
                </a>
            ) : null}
        </li>
    );
}

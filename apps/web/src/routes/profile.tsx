import { useQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import type { GameResultData } from "@wikiguessr/shared/profile";
import type { ReactNode } from "react";
import { useLogin } from "@/components/layout/LoginContext";
import { Badge } from "@/components/ui/Badge";
import { buttonClass } from "@/components/ui/Button";
import { ErrorMessage } from "@/components/ui/ErrorMessage";
import { Loader } from "@/components/ui/Loader";
import { NoData } from "@/components/ui/NoData";
import { PageLayout } from "@/components/ui/PageLayout";
import { errorText } from "@/lib/api/client";
import { formatLongDate, plural } from "@/lib/format";
import { profileStatsQueryOptions, sessionQueryOptions } from "@/lib/queries";
import { seo } from "@/lib/seo";
import { useSessionUser } from "@/lib/session";

export const Route = createFileRoute("/profile")({
    loader: async ({ context }) => {
        const user =
            await context.queryClient.ensureQueryData(sessionQueryOptions);
        if (user)
            await context.queryClient.prefetchQuery(
                profileStatsQueryOptions(user.id),
            );
    },
    head: () => ({ meta: seo({ title: "Profil", noindex: true }) }),
    component: ProfilePage,
});

function ProfilePage(): ReactNode {
    const { user, pending } = useSessionUser();
    if (pending) return <Loader message="Chargement de votre profil…" />;
    if (!user) return <SignInRequired />;
    return <ProfileStatsView userId={user.id} name={user.name} />;
}

function SignInRequired(): ReactNode {
    const { openLogin } = useLogin();
    return (
        <div className="mx-auto flex min-h-[60vh] max-w-md flex-col items-center justify-center gap-4 px-6 text-center">
            <span aria-hidden="true" className="select-none text-4xl">
                🔒
            </span>
            <h1 className="font-bold font-heading text-2xl text-text">
                Connexion requise
            </h1>
            <p className="text-lg text-text-secondary">
                Connectez-vous pour voir votre profil et visualiser vos
                statistiques de jeu.
            </p>
            <button
                type="button"
                onClick={openLogin}
                className={buttonClass("primary", "lg")}
            >
                Se connecter
            </button>
        </div>
    );
}

function ProfileStatsView({
    userId,
    name,
}: {
    userId: string;
    name: string;
}): ReactNode {
    const {
        data: stats,
        isPending,
        isError,
        error,
        refetch,
    } = useQuery(profileStatsQueryOptions(userId));
    if (isPending) return <Loader message="Chargement de votre profil…" />;
    if (isError) {
        return (
            <ErrorMessage
                message={errorText(error)}
                onRetry={() => void refetch()}
            />
        );
    }

    const cards = [
        { label: "Parties", value: stats.totalGames },
        { label: "Victoires", value: stats.totalWins },
        { label: "Taux de victoire", value: `${stats.winRate} %` },
        {
            label: "Série en cours",
            value: plural(stats.currentStreak, "jour", "jours"),
        },
        { label: "Moy. essais", value: stats.averageGuesses },
        { label: "Moy. indices", value: stats.averageHints },
    ];

    return (
        <PageLayout
            icon="👤"
            title={name}
            subtitle="Vos statistiques et votre historique de parties"
        >
            <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4">
                {cards.map((card) => (
                    <div
                        key={card.label}
                        className="flex flex-col-reverse rounded-xl border border-border bg-surface p-4 text-center shadow-sm"
                    >
                        <dt className="mt-1 text-muted text-xs">
                            {card.label}
                        </dt>
                        <dd className="font-bold font-heading text-2xl text-text tabular-nums">
                            {card.value}
                        </dd>
                    </div>
                ))}
            </dl>

            {stats.results.length > 0 ? (
                <section className="overflow-hidden rounded-xl border border-border bg-surface shadow-sm">
                    <h2 className="border-subtle border-b px-4 py-3 font-heading font-semibold text-text">
                        Historique
                    </h2>
                    <ul className="divide-y divide-subtle">
                        {stats.results.map((result) => (
                            <ResultRow key={result.id} result={result} />
                        ))}
                    </ul>
                </section>
            ) : (
                <NoData message="Aucune partie enregistrée." />
            )}
        </PageLayout>
    );
}

function ResultRow({ result }: { result: GameResultData }): ReactNode {
    return (
        <li className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0">
                <p className="break-words font-medium text-sm text-text">
                    {result.articleTitle}
                </p>
                <p className="text-muted text-xs">
                    {formatLongDate(result.date)}
                </p>
            </div>
            <div className="flex shrink-0 flex-wrap items-center gap-2">
                <Badge color={result.won ? "success" : "danger"}>
                    {result.won ? "Deviné" : "Échoué"}
                </Badge>
                <span className="text-sm text-text-secondary">
                    {plural(result.guessCount, "essai", "essais")}
                </span>
                {result.hintsUsed > 0 && (
                    <span className="text-warning-text text-xs">
                        +{plural(result.hintsUsed, "indice", "indices")}
                    </span>
                )}
            </div>
        </li>
    );
}

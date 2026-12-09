import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowLeft } from "lucide-react";
import type { ReactNode } from "react";
import { seo } from "@/lib/seo";

export const Route = createFileRoute("/mentions-legales")({
    head: () => ({
        meta: seo({
            title: "Mentions légales",
            description: "Mentions légales du site WikiGuessr.",
        }),
    }),
    component: LegalPage,
});

const LINK =
    "text-primary-text underline-offset-2 hover:underline dark:text-primary-text";

function External({
    href,
    children,
}: {
    href: string;
    children: ReactNode;
}): ReactNode {
    return (
        <a
            href={href}
            target="_blank"
            rel="noopener noreferrer"
            className={LINK}
        >
            {children}
        </a>
    );
}

function Section({
    title,
    children,
}: {
    title: string;
    children: ReactNode;
}): ReactNode {
    return (
        <section className="mb-8">
            <h2 className="mb-4 border-border border-b pb-2 font-bold font-heading text-text text-xl">
                {title}
            </h2>
            <div className="space-y-3 text-text-secondary">{children}</div>
        </section>
    );
}

function LegalPage(): ReactNode {
    return (
        <div className="mx-auto w-full max-w-3xl px-4 py-12">
            <h1 className="mb-2 font-extrabold font-heading text-3xl text-text">
                Mentions légales
            </h1>
            <p className="mb-10 text-muted text-sm">
                Informations légales relatives au site WikiGuessr.
            </p>

            <Section title="Éditeurs du site">
                <p>Ce site est co-édité par :</p>
                <ul className="space-y-3">
                    <li>
                        <span className="font-semibold text-text">
                            Nathan Bonnell
                        </span>
                        {" — "}
                        <External href="https://nathan.bonnell.fr">
                            nathan.bonnell.fr
                        </External>
                        {" · "}
                        <a href="mailto:nathan@bonnell.fr" className={LINK}>
                            nathan@bonnell.fr
                        </a>
                    </li>
                    <li>
                        <span className="font-semibold text-text">
                            Mathéo Lang
                        </span>
                        {" — "}
                        <External href="https://matheolang.fr">
                            matheolang.fr
                        </External>
                    </li>
                </ul>
            </Section>

            <Section title="Hébergement">
                <p>
                    Le site est hébergé sur un serveur personnel géré par Nathan
                    Bonnell. Le nom de domaine{" "}
                    <span className="font-semibold text-text">
                        wikiguessr.wiibleyde.dev
                    </span>{" "}
                    est enregistré chez OVH.
                </p>
            </Section>

            <Section title="Technologies utilisées">
                <p>
                    WikiGuessr est développé avec TanStack Start, React, Elysia,
                    TypeScript, Tailwind CSS et Prisma. Le code source est
                    disponible sur{" "}
                    <External href="https://github.com/Wiibleyde/WikiGuessr">
                        GitHub
                    </External>
                    .
                </p>
            </Section>

            <Section title="Propriété intellectuelle">
                <p>
                    Les contenus originaux de ce site (code source, textes,
                    graphismes) sont la propriété de Nathan Bonnell et Mathéo
                    Lang, sauf mention contraire.
                </p>
                <p>
                    Les articles affichés dans le jeu sont issus de{" "}
                    <External href="https://fr.wikipedia.org">
                        Wikipédia
                    </External>{" "}
                    et sont soumis à la licence{" "}
                    <External href="https://creativecommons.org/licenses/by-sa/4.0/deed.fr">
                        Creative Commons Attribution-Partage dans les Mêmes
                        Conditions 4.0 (CC BY-SA 4.0)
                    </External>
                    .
                </p>
            </Section>

            <Section title="Données personnelles">
                <p>
                    WikiGuessr propose une authentification optionnelle via
                    Discord permettant de sauvegarder la progression et
                    d'accéder aux classements. Les données collectées dans ce
                    cadre sont limitées aux informations nécessaires au
                    fonctionnement du service.
                </p>
                <p>
                    Pour toute demande relative à vos données personnelles, vous
                    pouvez contacter les éditeurs à l'adresse{" "}
                    <a href="mailto:nathan@bonnell.fr" className={LINK}>
                        nathan@bonnell.fr
                    </a>
                    .
                </p>
            </Section>

            <Section title="Responsabilité">
                <p>
                    Les éditeurs s'efforcent d'assurer l'exactitude des
                    informations publiées, mais ne sauraient être tenus
                    responsables des erreurs ou omissions, ni de l'utilisation
                    qui en est faite par les utilisateurs.
                </p>
            </Section>

            <Section title="Droit applicable">
                <p>
                    Les présentes mentions légales sont soumises au droit
                    français. En cas de litige, les tribunaux français seront
                    seuls compétents.
                </p>
            </Section>

            <Link
                to="/"
                className="inline-flex items-center gap-2 rounded text-muted text-sm transition-colors hover:text-text"
            >
                <ArrowLeft aria-hidden="true" className="size-4" />
                Retour à l'accueil
            </Link>
        </div>
    );
}

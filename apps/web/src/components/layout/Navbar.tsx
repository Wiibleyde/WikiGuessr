import { Link, useRouterState } from "@tanstack/react-router";
import { Menu, X } from "lucide-react";
import { type ReactNode, useEffect, useId, useState } from "react";
import { buttonClass } from "@/components/ui/Button";
import { ThemeToggle } from "@/components/ui/ThemeToggle";
import { cn } from "@/lib/cn";
import { useSessionUser } from "@/lib/session";
import { useLogin } from "./LoginContext";
import { ReminderToggle } from "./ReminderToggle";
import { UserMenu } from "./UserMenu";

const NAV_LINKS = [
    { to: "/", label: "Jouer" },
    { to: "/coop", label: "Co-op" },
    { to: "/historic", label: "Historique" },
    { to: "/leaderboard", label: "Classement" },
] as const;

function isActive(pathname: string, to: string): boolean {
    return to === "/" ? pathname === "/" : pathname.startsWith(to);
}

export function Navbar(): ReactNode {
    const pathname = useRouterState({ select: (s) => s.location.pathname });
    const [open, setOpen] = useState(false);
    const menuId = useId();
    const { user, pending } = useSessionUser();
    const { openLogin } = useLogin();

    // Any navigation closes the mobile menu.
    // biome-ignore lint/correctness/useExhaustiveDependencies: pathname is the trigger
    useEffect(() => setOpen(false), [pathname]);

    return (
        <header className="sticky top-0 z-50 border-border border-b bg-surface/95 shadow-sm backdrop-blur supports-[backdrop-filter]:bg-surface/85">
            <div className="mx-auto flex h-(--navbar-h) max-w-5xl items-center justify-between gap-3 px-4">
                <Link
                    to="/"
                    className="flex items-center gap-2.5 rounded-lg font-extrabold font-heading text-text text-xl tracking-tight transition-colors hover:text-primary"
                >
                    <img
                        src="/logo-wikiguessr.svg"
                        alt=""
                        width={32}
                        height={32}
                        className="size-8"
                    />
                    WikiGuessr
                </Link>

                <div className="hidden items-center gap-3 md:flex">
                    <nav
                        aria-label="Navigation principale"
                        className="flex items-center gap-1"
                    >
                        {NAV_LINKS.map((link) => {
                            const active = isActive(pathname, link.to);
                            return (
                                <Link
                                    key={link.to}
                                    to={link.to}
                                    aria-current={active ? "page" : undefined}
                                    className={buttonClass(
                                        active ? "ghostActive" : "ghost",
                                        "md",
                                    )}
                                >
                                    {link.label}
                                </Link>
                            );
                        })}
                    </nav>
                    <div className="flex items-center gap-2 border-border border-l pl-3">
                        <ReminderToggle />
                        <ThemeToggle />
                        <AuthArea
                            user={user}
                            pending={pending}
                            onLogin={openLogin}
                        />
                    </div>
                </div>

                <div className="flex items-center gap-1 md:hidden">
                    <ReminderToggle />
                    <ThemeToggle />
                    <button
                        type="button"
                        onClick={() => setOpen((value) => !value)}
                        className="flex size-10 items-center justify-center rounded-lg text-text transition-colors hover:bg-primary-light/50"
                        aria-label={open ? "Fermer le menu" : "Ouvrir le menu"}
                        aria-expanded={open}
                        aria-controls={menuId}
                    >
                        {open ? (
                            <X aria-hidden="true" className="size-5" />
                        ) : (
                            <Menu aria-hidden="true" className="size-5" />
                        )}
                    </button>
                </div>
            </div>

            <div
                id={menuId}
                className={cn(
                    "border-border border-t px-4 pt-2 pb-4 md:hidden",
                    open ? "block animate-fade-in" : "hidden",
                )}
            >
                <nav
                    aria-label="Navigation principale"
                    className="flex flex-col gap-1"
                >
                    {NAV_LINKS.map((link) => {
                        const active = isActive(pathname, link.to);
                        return (
                            <Link
                                key={link.to}
                                to={link.to}
                                aria-current={active ? "page" : undefined}
                                className={buttonClass(
                                    active ? "ghostActive" : "ghost",
                                    "lg",
                                    "justify-start px-3 text-sm",
                                )}
                            >
                                {link.label}
                            </Link>
                        );
                    })}
                </nav>
                <div className="mt-3 border-subtle border-t pt-3">
                    <AuthArea
                        user={user}
                        pending={pending}
                        onLogin={() => {
                            setOpen(false);
                            openLogin();
                        }}
                        mobile
                    />
                </div>
            </div>
        </header>
    );
}

interface AuthAreaProps {
    user: ReturnType<typeof useSessionUser>["user"];
    pending: boolean;
    onLogin: () => void;
    mobile?: boolean;
}

function AuthArea({
    user,
    pending,
    onLogin,
    mobile = false,
}: AuthAreaProps): ReactNode {
    if (pending) {
        return (
            <span
                aria-hidden="true"
                className={cn(
                    "h-10 animate-pulse rounded-lg bg-subtle",
                    mobile ? "w-full" : "w-28",
                )}
            />
        );
    }
    if (user) return <UserMenu user={user} mobile={mobile} />;
    return (
        <button
            type="button"
            onClick={onLogin}
            className={buttonClass(
                "primary",
                "md",
                mobile ? "w-full" : undefined,
            )}
        >
            Connexion
        </button>
    );
}

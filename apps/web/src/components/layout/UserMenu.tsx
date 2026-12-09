import { Link } from "@tanstack/react-router";
import { LogOut } from "lucide-react";
import { type ReactNode, useState } from "react";
import { buttonClass } from "@/components/ui/Button";
import { UserAvatar } from "@/components/ui/UserAvatar";
import { cn } from "@/lib/cn";
import type { SessionUser } from "@/lib/queries";
import { useSignOut } from "@/lib/session";

interface UserMenuProps {
    user: SessionUser;
    mobile?: boolean;
}

export function UserMenu({ user, mobile = false }: UserMenuProps): ReactNode {
    const signOut = useSignOut();
    const [busy, setBusy] = useState(false);
    return (
        <div className={cn("flex items-center gap-2", mobile && "w-full")}>
            <Link
                to="/profile"
                className={cn(
                    "flex h-10 min-w-0 items-center rounded-lg bg-primary-light px-3 text-primary-text transition-colors hover:bg-primary-light/70",
                    mobile ? "flex-1" : "max-w-44",
                )}
                activeProps={{ "aria-current": "page" }}
                title="Mon profil"
            >
                <UserAvatar name={user.name} image={user.image} />
            </Link>
            <button
                type="button"
                disabled={busy}
                onClick={async () => {
                    setBusy(true);
                    try {
                        await signOut();
                    } finally {
                        setBusy(false);
                    }
                }}
                className={buttonClass(
                    "danger",
                    "md",
                    mobile ? undefined : "w-10 px-0",
                )}
                aria-label="Déconnexion"
                title="Déconnexion"
            >
                <LogOut aria-hidden="true" className="size-4" />
                {mobile && "Déconnexion"}
            </button>
        </div>
    );
}

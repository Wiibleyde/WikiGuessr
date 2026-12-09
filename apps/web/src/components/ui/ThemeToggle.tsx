import { Moon, Sun } from "lucide-react";
import type { ReactNode } from "react";
import { isDarkNow, setTheme } from "@/lib/theme";

/** Icons swap through CSS, so the server render never guesses the system theme. */
export function ThemeToggle(): ReactNode {
    return (
        <button
            type="button"
            onClick={() => setTheme(!isDarkNow())}
            aria-label="Basculer entre thème clair et sombre"
            title="Thème clair / sombre"
            className="flex size-10 items-center justify-center rounded-lg text-muted transition-colors hover:bg-page hover:text-text"
        >
            <Moon aria-hidden="true" className="size-[18px] dark:hidden" />
            <Sun aria-hidden="true" className="hidden size-[18px] dark:block" />
        </button>
    );
}

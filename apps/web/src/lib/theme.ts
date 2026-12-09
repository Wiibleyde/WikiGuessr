import { createIsomorphicFn } from "@tanstack/react-start";
import { getCookie } from "@tanstack/react-start/server";
import { THEME_STORAGE_KEY } from "@wikiguessr/shared/constants";

/** Explicit choice from the toggle; absent means "follow the system". */
export type ThemePreference = "light" | "dark" | "system";

export const THEME_COOKIE = THEME_STORAGE_KEY;

const MAX_AGE = 60 * 60 * 24 * 365;

const DARK_QUERY = "(prefers-color-scheme: dark)";

export const THEME_COLORS = { light: "#ffffff", dark: "#1e293b" } as const;

// Runs before first paint. An explicit cookie choice is already on <html> from SSR; "system"
// (and the v1 localStorage choice, migrated to the cookie here) only the browser can resolve.
// The interpolated values are module constants made of [a-z0-9-:() ]: no quoting needed.
export const THEME_SCRIPT = `(function(){try{var d=document.documentElement,p=d.dataset.theme;if(p!=="light"&&p!=="dark"){var s=localStorage.getItem("${THEME_STORAGE_KEY}");if(s==="light"||s==="dark"){p=s;document.cookie="${THEME_COOKIE}="+s+"; Path=/; Max-Age=${MAX_AGE}; SameSite=Lax";d.dataset.theme=s}}var dark=p==="dark"||(p!=="light"&&matchMedia("${DARK_QUERY}").matches);d.classList.toggle("dark",dark);d.style.colorScheme=dark?"dark":"light"}catch(e){}})()`;

function parse(value: unknown): ThemePreference {
    return value === "light" || value === "dark" ? value : "system";
}

function readDocumentCookie(name: string): string | undefined {
    const prefix = `${name}=`;
    const entry = document.cookie
        .split("; ")
        .find((part) => part.startsWith(prefix));
    return entry === undefined
        ? undefined
        : decodeURIComponent(entry.slice(prefix.length));
}

export const getThemePreference = createIsomorphicFn()
    .server((): ThemePreference => parse(getCookie(THEME_COOKIE)))
    .client((): ThemePreference => parse(readDocumentCookie(THEME_COOKIE)));

export function isDarkNow(): boolean {
    return document.documentElement.classList.contains("dark");
}

export function setTheme(dark: boolean): void {
    const value = dark ? "dark" : "light";
    const secure = window.location.protocol === "https:" ? "; Secure" : "";
    // biome-ignore lint/suspicious/noDocumentCookie: the Cookie Store API is missing from older Safari
    document.cookie = `${THEME_COOKIE}=${value}; Path=/; Max-Age=${MAX_AGE}; SameSite=Lax${secure}`;
    try {
        localStorage.setItem(THEME_STORAGE_KEY, value);
    } catch {
        // Private browsing: the cookie alone carries the choice.
    }
    const root = document.documentElement;
    root.dataset.theme = value;
    // Without this every transition-colors element fades to the new theme on its own schedule.
    const freeze = document.createElement("style");
    freeze.textContent = "*,*::before,*::after{transition:none!important}";
    document.head.appendChild(freeze);
    root.classList.toggle("dark", dark);
    root.style.colorScheme = value;
    void window.getComputedStyle(document.body).opacity;
    window.requestAnimationFrame(() => freeze.remove());
    for (const meta of document.querySelectorAll<HTMLMetaElement>(
        'meta[name="theme-color"]',
    )) {
        meta.content = THEME_COLORS[value];
    }
}

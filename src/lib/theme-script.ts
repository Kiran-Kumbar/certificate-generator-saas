/* Shared by the server root layout (inline script) and the client theme toggle. */

export type ThemeChoice = "light" | "dark" | "system";

export const THEME_STORAGE_KEY = "onqeva-theme";
export const DEFAULT_THEME: ThemeChoice = "dark";

/**
 * Runs before first paint (inlined in the root layout <head>) so the right theme is applied
 * with no light/dark flash. Keep in sync with applyTheme() below.
 */
export const themeInitScript = `(function(){try{var k=${JSON.stringify(THEME_STORAGE_KEY)};var c=localStorage.getItem(k)||${JSON.stringify(DEFAULT_THEME)};var d=c==="dark"||(c==="system"&&window.matchMedia("(prefers-color-scheme: dark)").matches);var e=document.documentElement;e.classList.toggle("dark",d);e.style.colorScheme=d?"dark":"light";}catch(_){document.documentElement.classList.add("dark");}})();`;


export const THEMES = ["lavender", "sand", "mint", "peach", "sky", "rose", "dark", "midnight"] as const;
export type Theme = (typeof THEMES)[number];
export const themeLabel = (t: Theme) => t.charAt(0).toUpperCase() + t.slice(1);
export const isDark = (t: Theme) => t === "dark" || t === "midnight";

const META: Record<Theme, string> = {
  lavender: "#d9dcf5", sand: "#efe5d2", mint: "#d5efe3", peach: "#f8ddcd",
  sky: "#d4e7f6", rose: "#f5d7e1", dark: "#15161d", midnight: "#0e1430",
};

export function loadTheme(): Theme {
  try {
    const t = localStorage.getItem("dp.theme") as Theme | null;
    if (t && THEMES.includes(t)) return t;
  } catch {}
  return "lavender";
}

export function applyTheme(t: Theme) {
  document.documentElement.dataset.theme = t;
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", META[t]);
  try { localStorage.setItem("dp.theme", t); } catch {}
}

export const nextTheme = (t: Theme): Theme => THEMES[(THEMES.indexOf(t) + 1) % THEMES.length];

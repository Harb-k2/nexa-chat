import AsyncStorage from "@react-native-async-storage/async-storage";
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { Appearance, View, useColorScheme as useSystemColorScheme } from "react-native";
import { colorScheme as nativewindColorScheme, vars } from "nativewind";

import { SchemeColors, type ColorScheme } from "@/constants/theme";

export type AppearanceMode = "system" | "light" | "dark";
export type AccentId = "blue" | "violet" | "emerald" | "rose" | "amber";
export type FontScaleId = "compact" | "standard" | "large" | "xlarge";

export const ACCENT_OPTIONS: Record<AccentId, { label: string; color: string; soft: string }> = {
  blue: { label: "أزرق Nexa", color: "#2563EB", soft: "#DBEAFE" },
  violet: { label: "بنفسجي", color: "#7C3AED", soft: "#EDE9FE" },
  emerald: { label: "زمردي", color: "#059669", soft: "#D1FAE5" },
  rose: { label: "وردي", color: "#E11D48", soft: "#FFE4E6" },
  amber: { label: "كهرماني", color: "#D97706", soft: "#FEF3C7" },
};

export const FONT_SCALE_OPTIONS: Record<FontScaleId, { label: string; value: number }> = {
  compact: { label: "صغير", value: 0.9 },
  standard: { label: "قياسي", value: 1 },
  large: { label: "كبير", value: 1.15 },
  xlarge: { label: "كبير جدًا", value: 1.3 },
};

type AppearancePalette = {
  primary: string;
  primarySoft: string;
  background: string;
  surface: string;
  foreground: string;
  muted: string;
  border: string;
  sent: string;
};

type ThemeContextValue = {
  colorScheme: ColorScheme;
  setColorScheme: (scheme: ColorScheme) => void;
  appearanceMode: AppearanceMode;
  setAppearanceMode: (mode: AppearanceMode) => void;
  accent: AccentId;
  setAccent: (accent: AccentId) => void;
  fontScaleId: FontScaleId;
  setFontScaleId: (fontScale: FontScaleId) => void;
  fontScale: number;
  palette: AppearancePalette;
  isAppearanceReady: boolean;
};

const PREFERENCES_KEY = "nexa.appearance.v1";
const ThemeContext = createContext<ThemeContextValue | null>(null);
const isAccent = (value: unknown): value is AccentId => typeof value === "string" && value in ACCENT_OPTIONS;
const isScale = (value: unknown): value is FontScaleId => typeof value === "string" && value in FONT_SCALE_OPTIONS;
const isMode = (value: unknown): value is AppearanceMode => value === "system" || value === "light" || value === "dark";

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const systemScheme = useSystemColorScheme() ?? "light";
  const [appearanceMode, setAppearanceModeState] = useState<AppearanceMode>("system");
  const [accent, setAccentState] = useState<AccentId>("blue");
  const [fontScaleId, setFontScaleIdState] = useState<FontScaleId>("standard");
  const [isAppearanceReady, setAppearanceReady] = useState(false);
  const colorScheme: ColorScheme = appearanceMode === "system" ? systemScheme : appearanceMode;

  const persist = useCallback((next: { appearanceMode: AppearanceMode; accent: AccentId; fontScaleId: FontScaleId }) => {
    void AsyncStorage.setItem(PREFERENCES_KEY, JSON.stringify(next));
  }, []);

  useEffect(() => {
    void AsyncStorage.getItem(PREFERENCES_KEY).then((raw) => {
      if (!raw) return;
      try {
        const parsed = JSON.parse(raw) as Partial<{ appearanceMode: unknown; accent: unknown; fontScaleId: unknown }>;
        if (isMode(parsed.appearanceMode)) setAppearanceModeState(parsed.appearanceMode);
        if (isAccent(parsed.accent)) setAccentState(parsed.accent);
        if (isScale(parsed.fontScaleId)) setFontScaleIdState(parsed.fontScaleId);
      } catch {
        void AsyncStorage.removeItem(PREFERENCES_KEY);
      }
    }).finally(() => setAppearanceReady(true));
  }, []);

  const palette = useMemo<AppearancePalette>(() => {
    const base = SchemeColors[colorScheme];
    const selectedAccent = ACCENT_OPTIONS[accent];
    return {
      primary: selectedAccent.color,
      primarySoft: selectedAccent.soft,
      background: base.background,
      surface: base.surface,
      foreground: base.foreground,
      muted: base.muted,
      border: base.border,
      sent: colorScheme === "dark" ? "#1E3A8A" : selectedAccent.soft,
    };
  }, [accent, colorScheme]);

  const applyScheme = useCallback((scheme: ColorScheme, activePalette: AppearancePalette) => {
    nativewindColorScheme.set(scheme);
    Appearance.setColorScheme?.(scheme);
    if (typeof document !== "undefined") {
      const root = document.documentElement;
      root.dataset.theme = scheme;
      root.classList.toggle("dark", scheme === "dark");
      Object.entries({ ...SchemeColors[scheme], primary: activePalette.primary, background: activePalette.background, surface: activePalette.surface, foreground: activePalette.foreground, muted: activePalette.muted, border: activePalette.border }).forEach(([token, value]) => root.style.setProperty(`--color-${token}`, value));
    }
  }, []);

  useEffect(() => { applyScheme(colorScheme, palette); }, [applyScheme, colorScheme, palette]);

  const setAppearanceMode = useCallback((mode: AppearanceMode) => {
    setAppearanceModeState(mode);
    persist({ appearanceMode: mode, accent, fontScaleId });
  }, [accent, fontScaleId, persist]);
  const setAccent = useCallback((nextAccent: AccentId) => {
    setAccentState(nextAccent);
    persist({ appearanceMode, accent: nextAccent, fontScaleId });
  }, [appearanceMode, fontScaleId, persist]);
  const setFontScaleId = useCallback((nextScale: FontScaleId) => {
    setFontScaleIdState(nextScale);
    persist({ appearanceMode, accent, fontScaleId: nextScale });
  }, [accent, appearanceMode, persist]);
  const setColorScheme = useCallback((scheme: ColorScheme) => setAppearanceMode(scheme), [setAppearanceMode]);

  const themeVariables = useMemo(() => vars({
    "color-primary": palette.primary,
    "color-background": palette.background,
    "color-surface": palette.surface,
    "color-foreground": palette.foreground,
    "color-muted": palette.muted,
    "color-border": palette.border,
    "color-success": SchemeColors[colorScheme].success,
    "color-warning": SchemeColors[colorScheme].warning,
    "color-error": SchemeColors[colorScheme].error,
  }), [colorScheme, palette]);

  const value = useMemo<ThemeContextValue>(() => ({
    colorScheme,
    setColorScheme,
    appearanceMode,
    setAppearanceMode,
    accent,
    setAccent,
    fontScaleId,
    setFontScaleId,
    fontScale: FONT_SCALE_OPTIONS[fontScaleId].value,
    palette,
    isAppearanceReady,
  }), [accent, appearanceMode, colorScheme, fontScaleId, isAppearanceReady, palette, setAccent, setAppearanceMode, setColorScheme, setFontScaleId]);

  return <ThemeContext.Provider value={value}><View style={[{ flex: 1, backgroundColor: palette.background }, themeVariables]}>{children}</View></ThemeContext.Provider>;
}

export function useThemeContext(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error("useThemeContext must be used within ThemeProvider");
  return ctx;
}

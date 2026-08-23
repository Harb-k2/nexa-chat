import AsyncStorage from "@react-native-async-storage/async-storage";
import { Directory, File, Paths } from "expo-file-system";
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { Platform } from "react-native";

export type PresetWallpaperId = "default" | "mist" | "dawn" | "forest" | "night";
export type ChatWallpaper = { kind: "preset"; id: PresetWallpaperId } | { kind: "image"; uri: string; updatedAt: number };

export const WALLPAPER_PRESETS: Record<PresetWallpaperId, { label: string; color: string }> = {
  default: { label: "افتراضي", color: "#F8FAFC" },
  mist: { label: "ضباب هادئ", color: "#E0F2FE" },
  dawn: { label: "فجر دافئ", color: "#FFF7ED" },
  forest: { label: "غابة ناعمة", color: "#ECFDF5" },
  night: { label: "ليل عميق", color: "#EDE9FE" },
};

type WallpaperContextValue = {
  getWallpaper: (conversationId: string) => ChatWallpaper;
  setPresetWallpaper: (conversationId: string, preset: PresetWallpaperId) => void;
  setImageWallpaper: (conversationId: string, sourceUri: string, fileName?: string | null) => Promise<void>;
  resetWallpaper: (conversationId: string) => void;
  isReady: boolean;
};

const STORAGE_KEY = "nexa.chat.wallpapers.v1";
const WallpaperContext = createContext<WallpaperContextValue | null>(null);
const defaultWallpaper: ChatWallpaper = { kind: "preset", id: "default" };

function normalizeWallpaper(value: unknown): ChatWallpaper | null {
  if (!value || typeof value !== "object") return null;
  const wallpaper = value as Partial<ChatWallpaper>;
  if (wallpaper.kind === "image" && typeof wallpaper.uri === "string") return { kind: "image", uri: wallpaper.uri, updatedAt: typeof wallpaper.updatedAt === "number" ? wallpaper.updatedAt : Date.now() };
  if (wallpaper.kind === "preset" && typeof wallpaper.id === "string" && wallpaper.id in WALLPAPER_PRESETS) return { kind: "preset", id: wallpaper.id as PresetWallpaperId };
  return null;
}

export function ChatWallpaperProvider({ children }: { children: React.ReactNode }) {
  const [wallpapers, setWallpapers] = useState<Record<string, ChatWallpaper>>({});
  const [isReady, setReady] = useState(false);

  useEffect(() => {
    void AsyncStorage.getItem(STORAGE_KEY).then((raw) => {
      if (!raw) return;
      try {
        const parsed = JSON.parse(raw) as Record<string, unknown>;
        const safe = Object.fromEntries(Object.entries(parsed).flatMap(([id, value]) => {
          const wallpaper = normalizeWallpaper(value);
          return wallpaper ? [[id, wallpaper]] : [];
        }));
        setWallpapers(safe);
      } catch {
        void AsyncStorage.removeItem(STORAGE_KEY);
      }
    }).finally(() => setReady(true));
  }, []);

  const persist = useCallback((next: Record<string, ChatWallpaper>) => void AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(next)), []);
  const update = useCallback((conversationId: string, wallpaper: ChatWallpaper | null) => {
    setWallpapers((current) => {
      const next = { ...current };
      if (wallpaper) next[conversationId] = wallpaper;
      else delete next[conversationId];
      persist(next);
      return next;
    });
  }, [persist]);

  const getWallpaper = useCallback((conversationId: string) => wallpapers[conversationId] ?? defaultWallpaper, [wallpapers]);
  const setPresetWallpaper = useCallback((conversationId: string, preset: PresetWallpaperId) => update(conversationId, preset === "default" ? null : { kind: "preset", id: preset }), [update]);
  const setImageWallpaper = useCallback(async (conversationId: string, sourceUri: string, fileName?: string | null) => {
    let uri = sourceUri;
    if (Platform.OS !== "web") {
      const extension = (fileName?.split(".").pop() || "jpg").replace(/[^a-zA-Z0-9]/g, "") || "jpg";
      const directory = new Directory(Paths.document, "nexa-wallpapers");
      directory.create({ idempotent: true, intermediates: true });
      const destination = new File(directory, `${conversationId}-${Date.now()}.${extension}`);
      destination.create({ overwrite: true, intermediates: true });
      new File(sourceUri).copy(destination);
      uri = destination.uri;
    }
    update(conversationId, { kind: "image", uri, updatedAt: Date.now() });
  }, [update]);
  const resetWallpaper = useCallback((conversationId: string) => update(conversationId, null), [update]);

  const value = useMemo(() => ({ getWallpaper, setPresetWallpaper, setImageWallpaper, resetWallpaper, isReady }), [getWallpaper, isReady, resetWallpaper, setImageWallpaper, setPresetWallpaper]);
  return <WallpaperContext.Provider value={value}>{children}</WallpaperContext.Provider>;
}

export function useChatWallpapers(): WallpaperContextValue {
  const context = useContext(WallpaperContext);
  if (!context) throw new Error("useChatWallpapers must be used within ChatWallpaperProvider");
  return context;
}

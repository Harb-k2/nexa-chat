import { createContext, useCallback, useContext, useEffect, useRef, type PropsWithChildren } from "react";
import { AppState, Platform } from "react-native";
import { getApiBaseUrl } from "@/constants/oauth";
import { useAuth } from "@/hooks/use-auth";
import * as Auth from "@/lib/_core/auth";
import { trpc } from "@/lib/trpc";

type RealtimeValue = { subscribe: (conversationId: number) => void; sendTyping: (conversationId: number, active: boolean) => void; setPresence: (status: "online" | "away" | "offline") => void };
const RealtimeContext = createContext<RealtimeValue>({ subscribe: () => undefined, sendTyping: () => undefined, setPresence: () => undefined });

function getRealtimeUrl() {
  const base = getApiBaseUrl();
  if (!base) return null;
  return `${base.replace(/^http/, "ws")}/api/realtime`;
}

export function RealtimeProvider({ children }: PropsWithChildren) {
  const { isAuthenticated } = useAuth();
  const utils = trpc.useUtils();
  const socketRef = useRef<WebSocket | null>(null);
  const subscriptions = useRef(new Set<number>());
  const ready = useRef(false);

  useEffect(() => {
    if (!isAuthenticated) return;
    const url = getRealtimeUrl(); if (!url) return;
    const socket = new WebSocket(url); socketRef.current = socket;
    socket.onopen = async () => {
      const token = await Auth.getSessionToken();
      if (token) socket.send(JSON.stringify({ type: "auth", token }));
    };
    socket.onmessage = (message) => {
      try {
        const event = JSON.parse(String(message.data)) as { type?: string; conversationId?: number };
        if (event.type === "ready") { ready.current = true; for (const conversationId of subscriptions.current) socket.send(JSON.stringify({ type: "subscribe", conversationId })); }
        if (event.type === "message" || event.type === "typing" || event.type === "presence") { void utils.conversations.list.invalidate(); if (event.conversationId) void utils.e2ee.list.invalidate({ conversationId: event.conversationId, deviceId: undefined as never, limit: undefined as never }); }
      } catch { /* malformed server event is ignored */ }
    };
    const subscription = AppState.addEventListener("change", (state) => { if (ready.current) socket.send(JSON.stringify({ type: "presence", status: state === "active" ? "online" : "away" })); });
    return () => { ready.current = false; socket.close(); socketRef.current = null; };
  }, [isAuthenticated, utils]);

  const subscribe = useCallback((conversationId: number) => { subscriptions.current.add(conversationId); if (ready.current) socketRef.current?.send(JSON.stringify({ type: "subscribe", conversationId })); }, []);
  const sendTyping = useCallback((conversationId: number, active: boolean) => { if (ready.current) socketRef.current?.send(JSON.stringify({ type: "typing", conversationId, active })); }, []);
  const setPresence = useCallback((status: "online" | "away" | "offline") => { if (ready.current) socketRef.current?.send(JSON.stringify({ type: "presence", status })); }, []);
  return <RealtimeContext.Provider value={{ subscribe, sendTyping, setPresence }}>{children}</RealtimeContext.Provider>;
}

export function useRealtime() { return useContext(RealtimeContext); }

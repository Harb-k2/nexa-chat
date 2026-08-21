import { createContext, useCallback, useContext, useEffect, useRef, useState, type PropsWithChildren } from "react";
import { AppState } from "react-native";
import { getApiBaseUrl } from "@/constants/oauth";
import { useAuth } from "@/hooks/use-auth";
import * as Auth from "@/lib/_core/auth";
import { trpc } from "@/lib/trpc";

export type RealtimeStatus = "offline" | "connecting" | "authenticating" | "connected" | "reconnecting";
type RealtimeValue = { connectionStatus: RealtimeStatus; subscribe: (conversationId: number) => void; sendTyping: (conversationId: number, active: boolean) => void; setPresence: (status: "online" | "away" | "offline") => void; typingUserIds: (conversationId: number) => number[] };
const RealtimeContext = createContext<RealtimeValue>({ connectionStatus: "offline", subscribe: () => undefined, sendTyping: () => undefined, setPresence: () => undefined, typingUserIds: () => [] });
const getRealtimeUrl = () => { const base = getApiBaseUrl(); return base ? `${base.replace(/^http/, "ws")}/api/realtime` : null; };

export function RealtimeProvider({ children }: PropsWithChildren) {
  const { isAuthenticated } = useAuth();
  const utils = trpc.useUtils();
  const socketRef = useRef<WebSocket | null>(null);
  const subscriptions = useRef(new Set<number>());
  const ready = useRef(false);
  const retryTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const typingTimers = useRef<Record<string, ReturnType<typeof setTimeout>>>({});
  const [connectionStatus, setConnectionStatus] = useState<RealtimeStatus>("offline");
  const [typing, setTyping] = useState<Record<number, number[]>>({});

  useEffect(() => {
    if (!isAuthenticated) { setConnectionStatus("offline"); return; }
    let disposed = false; let attempts = 0;
    const connect = () => {
      const url = getRealtimeUrl(); if (!url) { setConnectionStatus("offline"); return; }
      setConnectionStatus(attempts ? "reconnecting" : "connecting");
      const socket = new WebSocket(url); socketRef.current = socket;
      socket.onopen = async () => { setConnectionStatus("authenticating"); const token = await Auth.getSessionToken(); if (token) socket.send(JSON.stringify({ type: "auth", token })); };
      socket.onmessage = (message) => {
        try {
          const event = JSON.parse(String(message.data)) as { type?: string; conversationId?: number; userId?: number; active?: boolean };
          if (event.type === "ready") { ready.current = true; attempts = 0; setConnectionStatus("connected"); socket.send(JSON.stringify({ type: "presence", status: "online" })); for (const conversationId of subscriptions.current) socket.send(JSON.stringify({ type: "subscribe", conversationId })); }
          if (event.type === "typing" && event.conversationId && event.userId) {
            setTyping((current) => ({ ...current, [event.conversationId!]: event.active ? [...new Set([...(current[event.conversationId!] ?? []), event.userId!])] : (current[event.conversationId!] ?? []).filter((id) => id !== event.userId) }));
            const key = `${event.conversationId}-${event.userId}`; if (typingTimers.current[key]) clearTimeout(typingTimers.current[key]); if (event.active) typingTimers.current[key] = setTimeout(() => setTyping((current) => ({ ...current, [event.conversationId!]: (current[event.conversationId!] ?? []).filter((id) => id !== event.userId) })), 3500);
          }
          if (event.type === "message" || event.type === "typing" || event.type === "presence" || event.type === "receipt") { void utils.conversations.list.invalidate(); if (event.conversationId) void utils.e2ee.list.invalidate(); }
        } catch { /* malformed events are ignored */ }
      };
      socket.onerror = () => socket.close();
      socket.onclose = () => { ready.current = false; if (!disposed) { attempts += 1; setConnectionStatus("reconnecting"); retryTimer.current = setTimeout(connect, Math.min(1_000 * 2 ** Math.min(attempts, 4), 12_000)); } };
    };
    connect();
    const appSubscription = AppState.addEventListener("change", (state) => { if (ready.current) socketRef.current?.send(JSON.stringify({ type: "presence", status: state === "active" ? "online" : "away" })); });
    return () => { disposed = true; ready.current = false; appSubscription.remove(); if (retryTimer.current) clearTimeout(retryTimer.current); socketRef.current?.close(); socketRef.current = null; Object.values(typingTimers.current).forEach(clearTimeout); };
  }, [isAuthenticated, utils]);

  const subscribe = useCallback((conversationId: number) => { subscriptions.current.add(conversationId); if (ready.current) socketRef.current?.send(JSON.stringify({ type: "subscribe", conversationId })); }, []);
  const sendTyping = useCallback((conversationId: number, active: boolean) => { if (ready.current) socketRef.current?.send(JSON.stringify({ type: "typing", conversationId, active })); }, []);
  const setPresence = useCallback((status: "online" | "away" | "offline") => { if (ready.current) socketRef.current?.send(JSON.stringify({ type: "presence", status })); }, []);
  const typingUserIds = useCallback((conversationId: number) => typing[conversationId] ?? [], [typing]);
  return <RealtimeContext.Provider value={{ connectionStatus, subscribe, sendTyping, setPresence, typingUserIds }}>{children}</RealtimeContext.Provider>;
}

export function useRealtime() { return useContext(RealtimeContext); }

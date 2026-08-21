import type { IncomingMessage, Server as HttpServer } from "http";
import { WebSocket, WebSocketServer, type RawData } from "ws";
import * as db from "./db";
import { sdk } from "./_core/sdk";

type Connection = { userId: number | null; subscriptions: Set<number>; authenticatedAt: number | null };
type ClientEvent = { type: "auth"; token: string } | { type: "subscribe"; conversationId: number } | { type: "typing"; conversationId: number; active: boolean } | { type: "presence"; status: "online" | "away" | "offline" };

const connections = new Map<WebSocket, Connection>();
const wss = new WebSocketServer({ noServer: true, clientTracking: false });

function send(socket: WebSocket, event: Record<string, unknown>) {
  if (socket.readyState === WebSocket.OPEN) socket.send(JSON.stringify(event));
}

async function authenticate(socket: WebSocket, connection: Connection, req: IncomingMessage, token?: string) {
  const headers = { ...req.headers, ...(token ? { authorization: `Bearer ${token}` } : {}) };
  const user = await sdk.authenticateRequest({ headers } as unknown as import("express").Request);
  connection.userId = user.id;
  connection.authenticatedAt = Date.now();
  send(socket, { type: "ready", userId: user.id });
}

async function handleClientEvent(socket: WebSocket, req: IncomingMessage, raw: RawData) {
  const connection = connections.get(socket);
  if (!connection) return;
  let event: ClientEvent;
  try { event = JSON.parse(raw.toString()) as ClientEvent; } catch { socket.close(1008, "Invalid event"); return; }
  if (event.type === "auth") {
    if (connection.userId) return;
    try { await authenticate(socket, connection, req, event.token); } catch { socket.close(1008, "Unauthorized"); }
    return;
  }
  if (!connection.userId) { socket.close(1008, "Authentication required"); return; }
  if (event.type === "subscribe") {
    try { await db.getConversation(connection.userId, event.conversationId); connection.subscriptions.add(event.conversationId); send(socket, { type: "subscribed", conversationId: event.conversationId }); } catch { send(socket, { type: "error", code: "FORBIDDEN" }); }
    return;
  }
  if (event.type === "typing") {
    try {
      await db.getConversation(connection.userId, event.conversationId);
      publishConversationEvent(event.conversationId, { type: "typing", conversationId: event.conversationId, userId: connection.userId, active: event.active });
    } catch { send(socket, { type: "error", code: "FORBIDDEN" }); }
  }
  if (event.type === "presence") {
    await db.updatePresence(connection.userId, event.status);
    for (const [client, candidate] of connections) if (candidate.userId && candidate.userId !== connection.userId) send(client, { type: "presence", userId: connection.userId, status: event.status });
  }
}

export function registerRealtimeServer(server: HttpServer) {
  server.on("upgrade", (req, socket, head) => {
    const path = new URL(req.url ?? "/", "http://localhost").pathname;
    if (path !== "/api/realtime") return;
    wss.handleUpgrade(req, socket, head, (websocket) => {
      const connection: Connection = { userId: null, subscriptions: new Set(), authenticatedAt: null };
      connections.set(websocket, connection);
      authenticate(websocket, connection, req).catch(() => send(websocket, { type: "auth_required" }));
      websocket.on("message", (raw) => void handleClientEvent(websocket, req, raw));
      websocket.on("close", () => { if (connection.userId) void db.updatePresence(connection.userId, "offline"); connections.delete(websocket); });
      setTimeout(() => { if (!connection.userId) websocket.close(1008, "Authentication timeout"); }, 10_000);
    });
  });
}

export function publishConversationEvent(conversationId: number, event: Record<string, unknown>) {
  for (const [socket, connection] of connections) if (connection.subscriptions.has(conversationId)) send(socket, event);
}

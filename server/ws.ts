import type { IncomingMessage } from "node:http";
import type { Server as HttpServer } from "node:http";
import { WebSocketServer, WebSocket } from "ws";
import { authenticateToken } from "./auth.ts";
import { getDb } from "./db.ts";

interface RoomClient {
  ws: WebSocket;
  userId: string;
  interviewId: string;
}

const rooms = new Map<string, Set<RoomClient>>();

export function broadcastToInterview(
  interviewId: string,
  event: string,
  payload: unknown
): void {
  const clients = rooms.get(interviewId);
  if (!clients || clients.size === 0) return;
  const message = JSON.stringify({ event, payload, timestamp: new Date().toISOString() });
  for (const client of clients) {
    if (client.ws.readyState === WebSocket.OPEN) {
      client.ws.send(message);
    }
  }
}

export function attachWebSocketServer(server: HttpServer): WebSocketServer {
  const wss = new WebSocketServer({ noServer: true });

  server.on("upgrade", (req: IncomingMessage, socket, head) => {
    const reqUrl = new URL(req.url || "/", "http://localhost");
    if (reqUrl.pathname !== "/ws/interview") {
      return;
    }

    const token = reqUrl.searchParams.get("token") || "";
    const interviewId = reqUrl.searchParams.get("interviewId") || "";

    const user = authenticateToken(token);
    if (!user || !interviewId) {
      socket.write("HTTP/1.1 401 Unauthorized\r\n\r\n");
      socket.destroy();
      return;
    }

    const db = getDb();
    const interview = db
      .prepare("SELECT id, user_id FROM interviews WHERE id = ?")
      .get(interviewId) as { id: string; user_id: string } | undefined;

    if (!interview || interview.user_id !== user.id) {
      socket.write("HTTP/1.1 403 Forbidden\r\n\r\n");
      socket.destroy();
      return;
    }

    wss.handleUpgrade(req, socket, head, (ws) => {
      wss.emit("connection", ws, req, { userId: user.id, interviewId });
    });
  });

  wss.on(
    "connection",
    (
      ws: WebSocket,
      _req: IncomingMessage,
      meta: { userId: string; interviewId: string }
    ) => {
      const client: RoomClient = {
        ws,
        userId: meta.userId,
        interviewId: meta.interviewId,
      };
      if (!rooms.has(meta.interviewId)) {
        rooms.set(meta.interviewId, new Set());
      }
      rooms.get(meta.interviewId)!.add(client);

      const db = getDb();
      const session = db
        .prepare(
          "SELECT active_question_index, elapsed_seconds, is_paused FROM interview_sessions WHERE interview_id = ?"
        )
        .get(meta.interviewId) as
        | { active_question_index: number; elapsed_seconds: number; is_paused: number }
        | undefined;

      ws.send(
        JSON.stringify({
          event: "session:synced",
          payload: {
            interviewId: meta.interviewId,
            activeQuestionIndex: session?.active_question_index ?? 0,
            elapsedSeconds: session?.elapsed_seconds ?? 0,
            isPaused: Boolean(session?.is_paused),
          },
          timestamp: new Date().toISOString(),
        })
      );

      ws.on("message", (raw) => {
        try {
          const msg = JSON.parse(raw.toString()) as {
            event?: string;
            payload?: Record<string, unknown>;
          };
          if (!msg.event) return;

          if (msg.event === "ping") {
            ws.send(JSON.stringify({ event: "pong", payload: {}, timestamp: new Date().toISOString() }));
            return;
          }

          if (msg.event === "timer:sync") {
            const elapsed = Number(msg.payload?.elapsedSeconds);
            if (Number.isFinite(elapsed) && elapsed >= 0 && elapsed <= 7200) {
              db.prepare(
                "UPDATE interview_sessions SET elapsed_seconds = ?, updated_at = datetime('now') WHERE interview_id = ?"
              ).run(Math.floor(elapsed), meta.interviewId);
            }
            return;
          }

          if (msg.event === "interview:pause" || msg.event === "interview:resume") {
            const paused = msg.event === "interview:pause" ? 1 : 0;
            db.prepare(
              "UPDATE interview_sessions SET is_paused = ?, updated_at = datetime('now') WHERE interview_id = ?"
            ).run(paused, meta.interviewId);
            broadcastToInterview(meta.interviewId, msg.event, { isPaused: Boolean(paused) });
          }
        } catch {
          // Ignore malformed client frames cleanly
        }
      });

      ws.on("close", () => {
        const set = rooms.get(meta.interviewId);
        if (set) {
          set.delete(client);
          if (set.size === 0) {
            rooms.delete(meta.interviewId);
          }
        }
      });
    }
  );

  return wss;
}

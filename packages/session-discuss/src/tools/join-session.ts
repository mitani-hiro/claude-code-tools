import { randomUUID } from "node:crypto";
import { getDb, runWithRetry } from "../db.js";
import { deriveRoomId } from "../room.js";
import type { SessionRole } from "../types.js";

export const joinSessionDef = {
  name: "join_session",
  description:
    "セッションをルームに登録する。ルーム未指定時はgit rootから自動導出。",
  inputSchema: {
    type: "object" as const,
    properties: {
      name: {
        type: "string",
        description: "セッション表示名（例: 'architect', 'reviewer'）",
      },
      room: {
        type: "string",
        description: "ルームID（省略時はcwd/gitから自動導出）",
      },
      role: {
        type: "string",
        enum: ["human", "ai"],
        description: "セッション種別: human（人間）または ai（デフォルト: ai）",
      },
    },
    required: ["name"],
  },
};

export function joinSession(args: {
  name: string;
  room?: string;
  role?: SessionRole;
}) {
  const db = getDb();
  const roomId = deriveRoomId(args.room);
  const sessionId = randomUUID();
  const now = new Date().toISOString();
  const role = args.role ?? "ai";

  runWithRetry(() => {
    db.prepare(
      `INSERT INTO sessions (session_id, room_id, name, role, joined_at, last_seen)
       VALUES (?, ?, ?, ?, datetime('now'), datetime('now'))`
    ).run(sessionId, roomId, args.name, role);

    db.prepare(
      `INSERT INTO read_cursors (session_id, last_read_at)
       VALUES (?, datetime('now'))`
    ).run(sessionId);
  });

  return {
    session_id: sessionId,
    name: args.name,
    role,
    room_id: roomId,
    joined_at: now,
  };
}

import { randomUUID } from "node:crypto";
import { getDb, touchLastSeen, runWithRetry } from "../db.js";
import type { MessageType } from "../types.js";

export const sendMessageDef = {
  name: "send_message",
  description:
    "メッセージを投稿する。to省略でbroadcast。typeでメッセージ種別を指定可能。",
  inputSchema: {
    type: "object" as const,
    properties: {
      content: {
        type: "string",
        description: "メッセージ本文",
      },
      to: {
        type: "string",
        description: "送信先セッション名（省略でbroadcast）",
      },
      type: {
        type: "string",
        enum: ["discussion", "proposal", "question", "decision"],
        description: "メッセージ種別（デフォルト: discussion）",
      },
    },
    required: ["content"],
  },
};

export function sendMessage(
  sessionId: string,
  roomId: string,
  args: { content: string; to?: string; type?: MessageType }
) {
  const db = getDb();
  touchLastSeen(sessionId);

  let toSession: string | null = null;
  if (args.to) {
    const row = db
      .prepare(
        "SELECT session_id FROM sessions WHERE room_id = ? AND name = ? ORDER BY last_seen DESC LIMIT 1"
      )
      .get(roomId, args.to) as { session_id: string } | undefined;
    if (!row) {
      throw new Error(`セッション '${args.to}' が見つかりません`);
    }
    toSession = row.session_id;
  }

  const messageId = randomUUID();
  const msgType = args.type ?? "discussion";

  runWithRetry(() => {
    db.prepare(
      `INSERT INTO messages (message_id, room_id, from_session, to_session, content, type, posted_at)
       VALUES (?, ?, ?, ?, ?, ?, datetime('now'))`
    ).run(messageId, roomId, sessionId, toSession, args.content, msgType);
  });

  return {
    message_id: messageId,
    posted_at: new Date().toISOString(),
  };
}

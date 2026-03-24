import { getDb, touchLastSeen, runWithRetry } from "../db.js";

export const pollMessagesDef = {
  name: "poll_messages",
  description:
    "未読メッセージを取得する。読み取りカーソルを自動的に更新する。",
  inputSchema: {
    type: "object" as const,
    properties: {
      limit: {
        type: "number",
        description: "取得件数上限（デフォルト: 20）",
      },
    },
  },
};

interface RawMessage {
  message_id: string;
  room_id: string;
  from_session: string;
  from_name: string;
  to_session: string | null;
  content: string;
  type: string;
  posted_at: string;
}

export function pollMessages(
  sessionId: string,
  roomId: string,
  args: { limit?: number }
) {
  const db = getDb();
  touchLastSeen(sessionId);

  const limit = args.limit ?? 20;

  const cursor = db
    .prepare("SELECT last_read_at FROM read_cursors WHERE session_id = ?")
    .get(sessionId) as { last_read_at: string } | undefined;

  const lastReadAt = cursor?.last_read_at ?? "1970-01-01T00:00:00";

  const messages = db
    .prepare(
      `SELECT m.message_id, m.room_id, m.from_session, s.name as from_name,
              m.to_session, m.content, m.type, m.posted_at
       FROM messages m
       JOIN sessions s ON m.from_session = s.session_id
       WHERE m.room_id = ?
         AND m.posted_at > ?
         AND m.from_session != ?
         AND (m.to_session IS NULL OR m.to_session = ?)
       ORDER BY m.posted_at ASC
       LIMIT ?`
    )
    .all(roomId, lastReadAt, sessionId, sessionId, limit + 1) as RawMessage[];

  const hasMore = messages.length > limit;
  const result = hasMore ? messages.slice(0, limit) : messages;

  if (result.length > 0) {
    const lastPostedAt = result[result.length - 1].posted_at;
    runWithRetry(() => {
      db.prepare(
        `INSERT INTO read_cursors (session_id, last_read_at) VALUES (?, ?)
         ON CONFLICT(session_id) DO UPDATE SET last_read_at = excluded.last_read_at`
      ).run(sessionId, lastPostedAt);
    });
  }

  const unreadCountRow = db
    .prepare(
      `SELECT COUNT(*) as cnt FROM messages
       WHERE room_id = ?
         AND posted_at > ?
         AND from_session != ?
         AND (to_session IS NULL OR to_session = ?)`
    )
    .get(
      roomId,
      result.length > 0 ? result[result.length - 1].posted_at : lastReadAt,
      sessionId,
      sessionId
    ) as { cnt: number };

  return {
    messages: result.map((m) => ({
      message_id: m.message_id,
      from: m.from_name,
      to: m.to_session,
      content: m.content,
      type: m.type,
      posted_at: m.posted_at,
    })),
    unread_count: unreadCountRow.cnt,
    has_more: hasMore,
  };
}

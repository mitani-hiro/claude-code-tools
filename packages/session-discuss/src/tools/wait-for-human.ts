import { getDb, touchLastSeen } from "../db.js";

export const waitForHumanDef = {
  name: "wait_for_human",
  description:
    "人間（role=human）セッションからのメッセージが届くまでブロックする。AIセッションが人間の判断を待つ際に使用。カーソルは進めない（後続のpoll_messagesで全メッセージを取得可能）。",
  inputSchema: {
    type: "object" as const,
    properties: {
      interval_seconds: {
        type: "number",
        description: "ポーリング間隔（デフォルト: 3）",
      },
      timeout_seconds: {
        type: "number",
        description: "タイムアウト（デフォルト: 1800 = 30分）",
      },
    },
  },
};

interface HumanMessage {
  message_id: string;
  from_name: string;
  content: string;
  type: string;
  posted_at: string;
}

export async function waitForHuman(
  sessionId: string,
  roomId: string,
  args: { interval_seconds?: number; timeout_seconds?: number }
) {
  const db = getDb();
  const interval = (args.interval_seconds ?? 3) * 1000;
  const timeout = (args.timeout_seconds ?? 1800) * 1000;
  const start = Date.now();

  while (Date.now() - start < timeout) {
    touchLastSeen(sessionId);

    const cursor = db
      .prepare("SELECT last_read_at FROM read_cursors WHERE session_id = ?")
      .get(sessionId) as { last_read_at: string } | undefined;
    const lastReadAt = cursor?.last_read_at ?? "1970-01-01T00:00:00";

    // Only fetch messages from human-role sessions
    const messages = db
      .prepare(
        `SELECT m.message_id, s.name as from_name, m.content, m.type, m.posted_at
         FROM messages m
         JOIN sessions s ON m.from_session = s.session_id
         WHERE m.room_id = ?
           AND m.posted_at > ?
           AND m.from_session != ?
           AND (m.to_session IS NULL OR m.to_session = ?)
           AND s.role = 'human'
         ORDER BY m.posted_at ASC
         LIMIT 20`
      )
      .all(roomId, lastReadAt, sessionId, sessionId) as unknown as HumanMessage[];

    if (messages.length > 0) {
      // Do NOT advance cursor — let poll_messages pick up all messages later
      return {
        messages: messages.map((m) => ({
          from: m.from_name,
          content: m.content,
          type: m.type,
          posted_at: m.posted_at,
        })),
        timed_out: false,
      };
    }

    await new Promise((resolve) => setTimeout(resolve, interval));
  }

  return { messages: [], timed_out: true };
}

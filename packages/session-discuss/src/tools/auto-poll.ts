import { touchLastSeen } from "../db.js";
import { pollMessages } from "./poll-messages.js";

export const autoPollDef = {
  name: "auto_poll",
  description:
    "未読メッセージが届くまでブロックする長時間ポーリング。自律セッション（Claude Codeが自動で応答ループ）や、人間セッション（送信後に返答を待つ）に使用。",
  inputSchema: {
    type: "object" as const,
    properties: {
      interval_seconds: {
        type: "number",
        description: "ポーリング間隔（デフォルト: 3）",
      },
      timeout_seconds: {
        type: "number",
        description: "タイムアウト（デフォルト: 300 = 5分）",
      },
    },
  },
};

export async function autoPoll(
  sessionId: string,
  roomId: string,
  args: { interval_seconds?: number; timeout_seconds?: number }
) {
  const interval = (args.interval_seconds ?? 3) * 1000;
  const timeout = (args.timeout_seconds ?? 300) * 1000;
  const start = Date.now();

  while (Date.now() - start < timeout) {
    touchLastSeen(sessionId);
    const result = pollMessages(sessionId, roomId, { limit: 20 });
    if (result.messages.length > 0) {
      return { ...result, timed_out: false };
    }
    await new Promise((resolve) => setTimeout(resolve, interval));
  }

  return { messages: [], unread_count: 0, has_more: false, timed_out: true };
}

import { sendMessage } from "./send-message.js";
import { autoPoll } from "./auto-poll.js";
import type { MessageType } from "../types.js";

export const sendAndWaitDef = {
  name: "send_and_wait",
  description:
    "メッセージを送信し、返答が届くまでブロックする。send_message + auto_poll を1ステップで実行。",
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
      timeout_seconds: {
        type: "number",
        description: "返答待ちタイムアウト（デフォルト: 300 = 5分）",
      },
    },
    required: ["content"],
  },
};

export async function sendAndWait(
  sessionId: string,
  roomId: string,
  args: {
    content: string;
    to?: string;
    type?: MessageType;
    timeout_seconds?: number;
  }
) {
  const sent = sendMessage(sessionId, roomId, {
    content: args.content,
    to: args.to,
    type: args.type,
  });

  const reply = await autoPoll(sessionId, roomId, {
    timeout_seconds: args.timeout_seconds ?? 300,
  });

  return {
    sent: {
      message_id: sent.message_id,
      posted_at: sent.posted_at,
    },
    reply,
  };
}

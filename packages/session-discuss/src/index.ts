import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import { joinSession, joinSessionDef } from "./tools/join-session.js";
import { sendMessage, sendMessageDef } from "./tools/send-message.js";
import { autoPoll, autoPollDef } from "./tools/auto-poll.js";
import { sendAndWait, sendAndWaitDef } from "./tools/send-and-wait.js";
import {
  waitForHuman,
  waitForHumanDef,
} from "./tools/wait-for-human.js";

let currentSessionId: string | null = null;
let currentRoomId: string | null = null;

function requireSession(): { sessionId: string; roomId: string } {
  if (!currentSessionId || !currentRoomId) {
    throw new Error(
      "セッション未登録です。先に join_session を呼び出してください。"
    );
  }
  return { sessionId: currentSessionId, roomId: currentRoomId };
}

const server = new McpServer({
  name: "session-discuss",
  version: "0.1.0",
});

server.tool(
  joinSessionDef.name,
  joinSessionDef.description,
  {
    name: z.string().describe("セッション表示名（例: 'architect', 'reviewer'）"),
    room: z
      .string()
      .optional()
      .describe("ルームID（省略時はcwd/gitから自動導出）"),
    role: z
      .enum(["human", "ai"])
      .optional()
      .describe("セッション種別: human（人間）または ai（デフォルト: ai）"),
  },
  async (args) => {
    const result = joinSession(args);
    currentSessionId = result.session_id;
    currentRoomId = result.room_id;
    return {
      content: [{ type: "text", text: JSON.stringify(result, null, 2) }],
    };
  }
);

server.tool(
  sendMessageDef.name,
  sendMessageDef.description,
  {
    content: z.string().describe("メッセージ本文"),
    to: z.string().optional().describe("送信先セッション名（省略でbroadcast）"),
    type: z
      .enum(["discussion", "proposal", "question", "decision"])
      .optional()
      .describe("メッセージ種別（デフォルト: discussion）"),
  },
  async (args) => {
    const { sessionId, roomId } = requireSession();
    const result = sendMessage(sessionId, roomId, args);
    return {
      content: [{ type: "text", text: JSON.stringify(result, null, 2) }],
    };
  }
);

server.tool(
  autoPollDef.name,
  autoPollDef.description,
  {
    interval_seconds: z
      .number()
      .optional()
      .describe("ポーリング間隔（デフォルト: 3）"),
    timeout_seconds: z
      .number()
      .optional()
      .describe("タイムアウト（デフォルト: 300 = 5分）"),
  },
  async (args) => {
    const { sessionId, roomId } = requireSession();
    const result = await autoPoll(sessionId, roomId, args);
    return {
      content: [{ type: "text", text: JSON.stringify(result, null, 2) }],
    };
  }
);

server.tool(
  sendAndWaitDef.name,
  sendAndWaitDef.description,
  {
    content: z.string().describe("メッセージ本文"),
    to: z.string().optional().describe("送信先セッション名（省略でbroadcast）"),
    type: z
      .enum(["discussion", "proposal", "question", "decision"])
      .optional()
      .describe("メッセージ種別（デフォルト: discussion）"),
    timeout_seconds: z
      .number()
      .optional()
      .describe("返答待ちタイムアウト（デフォルト: 300 = 5分）"),
  },
  async (args) => {
    const { sessionId, roomId } = requireSession();
    const result = await sendAndWait(sessionId, roomId, args);
    return {
      content: [{ type: "text", text: JSON.stringify(result, null, 2) }],
    };
  }
);

server.tool(
  waitForHumanDef.name,
  waitForHumanDef.description,
  {
    interval_seconds: z
      .number()
      .optional()
      .describe("ポーリング間隔（デフォルト: 3）"),
    timeout_seconds: z
      .number()
      .optional()
      .describe("タイムアウト（デフォルト: 1800 = 30分）"),
  },
  async (args) => {
    const { sessionId, roomId } = requireSession();
    const result = await waitForHuman(sessionId, roomId, args);
    return {
      content: [{ type: "text", text: JSON.stringify(result, null, 2) }],
    };
  }
);

async function main() {
  const transport = new StdioServerTransport();
  await server.connect(transport);
}

main().catch((err) => {
  console.error("Fatal:", err);
  process.exit(1);
});

export type SessionRole = "human" | "ai";

export interface Session {
  session_id: string;
  room_id: string;
  name: string;
  role: SessionRole;
  joined_at: string;
  last_seen: string;
}

export interface SessionWithStatus extends Session {
  status: "active" | "away" | "offline";
}

export interface Message {
  message_id: string;
  room_id: string;
  from_session: string;
  from_name: string;
  to_session: string | null;
  content: string;
  type: MessageType;
  posted_at: string;
}

export type MessageType = "discussion" | "proposal" | "question" | "decision";

export interface ReadCursor {
  session_id: string;
  last_read_at: string;
}

import { DatabaseSync } from "node:sqlite";
import { mkdirSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

const DB_PATH = join(homedir(), ".claude", "session-discuss", "messages.db");

let db: DatabaseSync | null = null;

function execWithRetry(database: DatabaseSync, sql: string, maxRetries = 10): void {
  for (let i = 0; i < maxRetries; i++) {
    try {
      database.exec(sql);
      return;
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : String(e);
      if (msg.includes("database is locked") && i < maxRetries - 1) {
        const delay = 100 + Math.random() * 200;
        const start = Date.now();
        while (Date.now() - start < delay) {
          // busy wait (synchronous API has no async sleep)
        }
        continue;
      }
      throw e;
    }
  }
}

export function getDb(): DatabaseSync {
  if (db) return db;

  mkdirSync(join(homedir(), ".claude", "session-discuss"), { recursive: true });
  db = new DatabaseSync(DB_PATH);

  execWithRetry(db, "PRAGMA journal_mode = WAL");
  execWithRetry(db, "PRAGMA busy_timeout = 5000");
  execWithRetry(db, "PRAGMA synchronous = NORMAL");

  // Each DDL statement separately to minimize lock duration
  const ddl = [
    `CREATE TABLE IF NOT EXISTS sessions (
      session_id   TEXT PRIMARY KEY,
      room_id      TEXT NOT NULL,
      name         TEXT NOT NULL,
      role         TEXT NOT NULL DEFAULT 'ai',
      joined_at    TEXT NOT NULL DEFAULT (datetime('now')),
      last_seen    TEXT NOT NULL DEFAULT (datetime('now'))
    )`,
    `CREATE TABLE IF NOT EXISTS messages (
      message_id   TEXT PRIMARY KEY,
      room_id      TEXT NOT NULL,
      from_session TEXT NOT NULL,
      to_session   TEXT,
      content      TEXT NOT NULL,
      type         TEXT NOT NULL DEFAULT 'discussion',
      posted_at    TEXT NOT NULL DEFAULT (datetime('now'))
    )`,
    `CREATE TABLE IF NOT EXISTS read_cursors (
      session_id   TEXT PRIMARY KEY,
      last_read_at TEXT NOT NULL DEFAULT (datetime('now'))
    )`,
    `CREATE INDEX IF NOT EXISTS idx_messages_room ON messages(room_id, posted_at)`,
    `CREATE INDEX IF NOT EXISTS idx_messages_to   ON messages(to_session, posted_at)`,
    `CREATE INDEX IF NOT EXISTS idx_sessions_room ON sessions(room_id)`,
  ];

  for (const stmt of ddl) {
    execWithRetry(db, stmt);
  }

  // Migration: add role column if missing (existing DB compatibility)
  try {
    db.prepare("SELECT role FROM sessions LIMIT 0").run();
  } catch {
    execWithRetry(db, "ALTER TABLE sessions ADD COLUMN role TEXT NOT NULL DEFAULT 'ai'");
  }

  return db;
}

export function runWithRetry<T>(fn: () => T, maxRetries = 5): T {
  for (let i = 0; i < maxRetries; i++) {
    try {
      return fn();
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : String(e);
      if (msg.includes("database is locked") && i < maxRetries - 1) {
        const delay = 50 + Math.random() * 150;
        const start = Date.now();
        while (Date.now() - start < delay) {}
        continue;
      }
      throw e;
    }
  }
  throw new Error("unreachable");
}

export function touchLastSeen(sessionId: string): void {
  const d = getDb();
  runWithRetry(() => {
    d.prepare(
      "UPDATE sessions SET last_seen = datetime('now') WHERE session_id = ?"
    ).run(sessionId);
  });
}

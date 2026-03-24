# session-discuss アーキテクチャ

## 概要

複数ターミナルの Claude Code セッション間で、共有 SQLite ファイルを介してメッセージをやり取りする MCP サーバー。

## 全体構成

```mermaid
graph TB
    subgraph "ターミナル 1 — 人間 + lead"
        USER[人間]
        CC_L[Claude Code / lead]
        MCP_L[session-discuss MCP]
        USER -- "通常の対話" --> CC_L
        CC_L -- "stdio" --> MCP_L
    end

    subgraph "ターミナル 2 — follow"
        CC_F[Claude Code / follow]
        MCP_F[session-discuss MCP]
        CC_F -- "stdio" --> MCP_F
    end

    DB[(SQLite messages.db)]

    MCP_L -- "READ / WRITE" --> DB
    MCP_F -- "READ / WRITE" --> DB
```

プロセス間に直接のネットワーク接続はない。全通信が SQLite ファイル経由。

## コンポーネント構成

```mermaid
graph LR
    subgraph "src/"
        INDEX[index.ts — MCP サーバー本体]
        DB[db.ts — DB 接続・スキーマ・リトライ]
        ROOM[room.ts — ルーム ID 導出]
        TYPES[types.ts — 型定義]

        subgraph "tools/ — MCP 公開"
            JOIN[join-session]
            SEND[send-message]
            AUTOPOLL[auto-poll]
            SAW[send-and-wait]
            WFH[wait-for-human]
        end

        subgraph "tools/ — 内部"
            POLL[poll-messages]
        end

        SAW --> SEND
        SAW --> AUTOPOLL
        AUTOPOLL --> POLL
        WFH --> DB
    end
```

## DB スキーマ

```mermaid
erDiagram
    sessions {
        TEXT session_id PK "UUID"
        TEXT room_id "ルーム識別子"
        TEXT name "表示名"
        TEXT role "human / ai"
        TEXT joined_at "参加日時"
        TEXT last_seen "最終アクティブ日時"
    }

    messages {
        TEXT message_id PK "UUID"
        TEXT room_id "ルーム識別子"
        TEXT from_session FK "送信元"
        TEXT to_session "送信先 (NULL=broadcast)"
        TEXT content "本文"
        TEXT type "discussion/proposal/question/decision"
        TEXT posted_at "投稿日時"
    }

    read_cursors {
        TEXT session_id PK
        TEXT last_read_at "最後に読んだ posted_at"
    }

    sessions ||--o{ messages : "from_session"
    sessions ||--o| read_cursors : "session_id"
```

## 同時アクセス戦略

| 設定 | 目的 |
|------|------|
| `PRAGMA journal_mode = WAL` | 複数リーダー + 単一ライター |
| `PRAGMA busy_timeout = 5000` | ロック取得を最大5秒待機 |
| `execWithRetry` / `runWithRetry` | "database is locked" 時にランダム遅延リトライ |

## 設計上のトレードオフ

| 項目 | 選択 | トレードオフ |
|------|------|-------------|
| 通信手段 | 共有 SQLite | 外部依存ゼロ / リモート不可 |
| ポーリング | 3秒間隔 | シンプル / 最大3秒遅延 |
| DB API | `node:sqlite` (同期) | 組み込み / async との混在制約 |
| セッション管理 | GC なし | シンプル / 長期で肥大化の可能性 |

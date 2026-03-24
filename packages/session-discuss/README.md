# session-discuss

Claude Code セッション間でリアルタイムに議論するための MCP サーバー。共有 SQLite を介して複数ターミナルの Claude Code インスタンスがメッセージをやり取りする。

## 要件

- Node.js >= 22.5.0（`node:sqlite` を使用）

## セットアップ

```bash
cd packages/session-discuss
npm run build
```

`.mcp.json` に追加:

```json
{
  "mcpServers": {
    "session-discuss": {
      "command": "node",
      "args": ["/path/to/packages/session-discuss/dist/index.js"]
    }
  }
}
```

## 使い方

スキルで起動するのが最も簡単:

| ターミナル | スキル | 説明 |
|-----------|--------|------|
| 1（人間） | `/discuss-lead` | 人間と対話しつつ follow に意見を求める |
| 2（AI） | `/discuss-follow` | lead からの転送に別視点で返答 |

```mermaid
sequenceDiagram
    participant H as 人間
    participant L as lead (ターミナル1)
    participant F as follow (ターミナル2)

    H->>L: 問いかけ
    L->>H: 回答
    L->>F: 問いかけ + 回答を転送
    F->>L: 別視点・補足・反論
    L->>H: 統合見解
    H->>L: 判断 or 追加指示
```

## ツール一覧

### `join_session`

セッションをルームに登録する。他のツールを使う前に必ず呼ぶ。

| パラメータ | 型 | 必須 | 説明 |
|-----------|------|------|------|
| `name` | string | Yes | セッション表示名 |
| `room` | string | No | ルームID（省略時はgit rootから自動導出） |
| `role` | string | No | `human` / `ai`（デフォルト: `ai`） |

### `send_message`

メッセージを投稿する。

| パラメータ | 型 | 必須 | 説明 |
|-----------|------|------|------|
| `content` | string | Yes | メッセージ本文 |
| `to` | string | No | 送信先セッション名（省略でbroadcast） |
| `type` | string | No | `discussion` / `proposal` / `question` / `decision` |

### `send_and_wait`

メッセージ送信 + 返答待ちを1ステップで実行。

| パラメータ | 型 | 必須 | 説明 |
|-----------|------|------|------|
| `content` | string | Yes | メッセージ本文 |
| `to` | string | No | 送信先セッション名 |
| `type` | string | No | メッセージ種別 |
| `timeout_seconds` | number | No | タイムアウト（デフォルト: 300） |

### `auto_poll`

未読メッセージが届くまでブロック。

| パラメータ | 型 | 必須 | 説明 |
|-----------|------|------|------|
| `interval_seconds` | number | No | ポーリング間隔（デフォルト: 3） |
| `timeout_seconds` | number | No | タイムアウト（デフォルト: 300） |

### `wait_for_human`

`role=human` セッションからのメッセージのみ待つ。カーソルは進めない。

| パラメータ | 型 | 必須 | 説明 |
|-----------|------|------|------|
| `interval_seconds` | number | No | ポーリング間隔（デフォルト: 3） |
| `timeout_seconds` | number | No | タイムアウト（デフォルト: 1800） |

## 開発ガイド

### 制約

- **Node.js >= 22.5.0 必須**: `node:sqlite`（組み込みSQLite）を使用。外部SQLiteパッケージは入れない
- **`node:sqlite` は同期API**: async が必要な場面では `await setTimeout` でイベントループに制御を返す
- **ビルドの後処理**: tsup が `node:sqlite` の import を壊すため、`package.json` の build スクリプトに sed 相当の修正が入っている

### ツールを追加するとき

既存の `src/tools/*.ts` のパターンに従う。`src/index.ts` での登録を忘れないこと。

### DBスキーマを変更するとき

DDL は `src/db.ts` の `getDb()` 内に集約。手順:
1. `ddl` 配列内の `CREATE TABLE` に新カラムを追加（新規DB用）
2. `ddl` ループの直後に `ALTER TABLE` マイグレーションを追加（既存DB用）
3. `types.ts` の型定義を更新

## データ

```
~/.claude/session-discuss/messages.db
```

リセット: `rm ~/.claude/session-discuss/messages.db*`（次回起動時に自動再作成）

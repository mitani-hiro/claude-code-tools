# CLAUDE.md

## このプロジェクトは何か

Claude Code を拡張するためのカスタムツール群（npm workspaces モノレポ）。
MCP サーバー、スキル等を `packages/` 配下に格納する。

## 構成

```
packages/          — 各ツールのパッケージ
.claude/skills/    — Claude Code スキル（スラッシュコマンド）
.mcp.json          — MCP サーバー設定
```

## ビルドと動作確認

```bash
cd packages/<パッケージ名>
npm run build
```

変更を反映するには、ビルド後に **Claude Code を再起動**（MCP サーバーの再接続）が必要。

## パッケージ別ドキュメント

各パッケージの詳細（制約・スキーマ管理・ツール一覧等）は各 README.md を参照:

- @packages/session-discuss/README.md

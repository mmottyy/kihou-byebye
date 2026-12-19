# 初回の設定

新しいアプリを1本作るたびにやること（1）と、最初に一度だけやること（2・3）があります。

## 1. 新しいアプリのリポジトリを作る（毎回）

### 方法A：Deploy to Cloudflare ボタン（いちばん早い）

1. [README](../README.md) の「Deploy to Cloudflare」ボタンを押します。
2. Cloudflare にログインし、リポジトリを作る GitHub アカウントを選びます。
3. リポジトリ名と Worker 名を入力します。Worker 名は公開 URL（`https://<Worker名>.<サブドメイン>.workers.dev`）になります。**両方を同じ名前（英小文字・数字・ハイフン）**にしておくと迷いません。
4. デプロイを実行します。数分でサンプルのページが公開されます。

これで、自分の GitHub にリポジトリができ、Cloudflare との連携（`main` への push で自動デプロイ、PR ごとのプレビュー URL）まで設定されます。デプロイコマンドは `package.json` の `deploy`（`npm test && wrangler deploy`）が自動で使われるので、テストに通らない変更は公開されません。

### 方法B：GitHub の「Use this template」

1. このリポジトリの「Use this template」→「Create a new repository」で、新しいリポジトリを作ります。
2. 1分ほどで GitHub Actions（「テンプレートから初期化」）が動き、Worker 名・表示名・README をリポジトリ名に合わせたコミットを入れます。
3. Cloudflare のダッシュボードで「Workers & Pages」→ 作成 → Git リポジトリをインポート（Import a repository）を選び、2 のリポジトリを指定します。
4. 設定は次のとおりにします。
   - Worker 名：リポジトリ名を英小文字にしたもの（`wrangler.jsonc` の `name` と同じ）
   - ビルドコマンド：空欄
   - デプロイコマンド：`npm run deploy`（テストに通らないと公開されない）
5. デプロイを実行します。

> 「Use this template」ボタンは、テンプレート側のリポジトリで Settings →「Template repository」にチェックが入っているときに表示されます。

## 2. Claude Code をつなぐ（一度だけ）

Claude Code（web またはスマホアプリ）から、新しいリポジトリを選べるようにします。GitHub 側で、Claude の GitHub アプリにそのリポジトリへのアクセスを許可してください。

量産するなら、アプリのアクセス範囲を「All repositories」にしておくと、作るたびに設定しなくて済みます。範囲を必要なリポジトリだけに絞るほうが安全なので、使い方に合わせて選んでください。

## 3. Codex のレビューをつなぐ（一度だけ）

1. Codex の設定（Code review）で、リポジトリのコードレビューをオンにします。
2. 「自動レビュー」をオンにすると、PR ができるたびにレビューが付きます。オフのままなら、PR に `@codex review` とコメントすると依頼できます。

レビューの観点は [AGENTS.md](../AGENTS.md) の「Code Review Rules」に書いてあります。よく指摘したいことが出てきたら、ここに足していきます。

## あると安心（任意）

- **main の保護**：GitHub の Settings → Rules（または Branches）で、`main` へのマージに CI の成功を必須にします。テストが落ちた PR を誤ってマージしなくなります（private リポジトリでは、GitHub のプランによって使えない場合があります）。
- **独自ドメイン**：ドメインを Cloudflare で管理している場合は、Worker の Settings → Domains & Routes から追加できます。

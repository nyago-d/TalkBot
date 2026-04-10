# talk-bot2

Windows 向けの TalkBot MVP です。

起動時に対象ウィンドウ、画面全体、またはキャプチャデバイスを選択し、一定間隔でキャプチャした画像を LLM に送り、返ってきた文章を既存の `POST /api/batch` に転送します。

## Requirements

- Windows PowerShell 5.1
- Node.js 20+
- Ollama または LM Studio を使う場合は、画像入力に対応したローカルモデルが起動していること
- Codex を使う場合は、`codex login` で OAuth 認証済みの CLI が利用可能であること
- 既存の読み上げアプリが `http://localhost:51234/api/batch` で待ち受けていること

この環境では `qwen3.5:9b` で画像入力付きの 1 サイクル実行を確認済みです。

## Setup

1. `.env.example` を `.env` にコピーして必要な設定を変更する
2. `npm install`
3. `npm run dev`

`TARGET_WINDOW_TITLE` を設定しなければ、起動時にコンソール上でウィンドウ、画面全体、またはキャプチャデバイスを選択できます。

`TARGET_WINDOW_TITLE=:screen` を指定すると、画面全体キャプチャを固定で選べます。

`TARGET_WINDOW_TITLE=:device:デバイス名` を指定すると、キャプチャデバイスを固定で選べます。

`LLM_PROVIDER` は `ollama`、`codex`、`lmstudio` を指定できます。

1 サイクルだけ確認したい場合は、PowerShell で次を実行します。

```powershell
$env:LLM_PROVIDER='ollama'
$env:OLLAMA_MODEL='qwen3.5:9b'
$env:RUN_ONCE='true'
$env:TARGET_WINDOW_TITLE='Visual Studio Code'
npm run dev
```

Codex を使う場合の例です。

```powershell
$env:LLM_PROVIDER='codex'
$env:CODEX_MODEL='gpt-5.4'
$env:RUN_ONCE='true'
$env:TARGET_WINDOW_TITLE='Visual Studio Code'
npm run dev
```

LM Studio を使う場合の例です。

```powershell
$env:LLM_PROVIDER='lmstudio'
$env:LM_STUDIO_URL='http://127.0.0.1:1234'
$env:LM_STUDIO_MODEL='your-vision-model'
$env:RUN_ONCE='true'
$env:TARGET_WINDOW_TITLE='Visual Studio Code'
npm run dev
```

## Character Profile

キャラクター設定は [characters/default.json](characters/default.json) を編集してください。

`.env` では次の挙動も設定できます。

- `THINKING`: Ollama の `think` オプションを切り替えます。`true` にするとモデルの thinking を有効化します
- `LM_STUDIO_URL`: LM Studio の OpenAI 互換ローカルサーバー URL です
- `LM_STUDIO_MODEL`: LM Studio で使用するモデル名です。画像入力に対応したモデルを指定してください
- `PREVIOUS_UTTERANCE_HISTORY_COUNT`: プロンプトに含める直前の発話件数です。`0` で履歴を渡さず、`1` 以上で新しいものから順に参照します
- `CAPTURE_SCALE`: キャプチャ画像の縮小率です。`1` は等倍、`0.5` で縦横半分になります
- `CAPTURE_MAX_WIDTH` / `CAPTURE_MAX_HEIGHT`: 縮小後の画像サイズの上限です

## Notes

- `OLLAMA_MODEL` は vision 対応モデルにする必要があります
- `LM_STUDIO_MODEL` も vision 対応モデルにする必要があります
- LM Studio はローカルサーバーを起動し、OpenAI 互換 API を有効にしておく必要があります
- キャプチャデバイスは Windows の DirectShow に見えている映像入力が選択肢に表示されます
- Codex 利用時はローカルの `codex` CLI にログイン済みである必要があります
- Codex で `token_expired` や `refresh token was already used` が出た場合は、`codex logout` の後に `codex login` を実行してください
- 現在の `emotionId` は常に `1` 固定で `/api/batch` に送信します
- ウィンドウ一覧は PowerShell で列挙しています。管理者権限アプリの取得が必要なら、同じ権限で実行してください
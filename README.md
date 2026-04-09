# claude-raw-proxy

Minimal local proxy for Claude Code with a raw in-memory inspector.

It accepts Claude Code's `Anthropic /v1/messages` requests, forwards them to an upstream chat-completions endpoint, and exposes a local debug page so you can inspect the exact forwarded request and the exact upstream response for each session.

## Features

- Local `POST /v1/messages` endpoint for Claude Code
- Streaming support
- Raw inspector at `GET /debug`
- In-memory session storage only
- Zero runtime dependencies

## Requirements

- Node.js 20+ recommended

## Setup

1. Copy `.env.example` to `.env`
2. Fill in your upstream settings
3. Start the proxy

```powershell
cd C:\Users\014600003120\claude-raw-proxy
copy .env.example .env
npm start
```

## Environment Variables

Create a `.env` file in the project root:

```env
UPSTREAM_BASE_URL=https://your-upstream.example.com
UPSTREAM_API_KEY=your-upstream-api-key
PORT=8788
MAX_SESSIONS=200
```

Required:

- `UPSTREAM_BASE_URL`
- `UPSTREAM_API_KEY`

Optional:

- `PORT`
- `MAX_SESSIONS`

## Claude Code Configuration

Point Claude Code at the local proxy by editing your Claude settings file:

`C:\Users\014600003120\.claude\settings.json`

Example:

```json
{
  "env": {
    "ANTHROPIC_BASE_URL": "http://127.0.0.1:8788",
    "ANTHROPIC_AUTH_TOKEN": "anything"
  },
  "includeCoAuthoredBy": false
}
```

Then restart Claude Code.

## Debug Inspector

Open:

```text
http://127.0.0.1:8788/debug
```

For each session, the page shows only two raw artifacts:

- the forwarded upstream request
- the upstream response received by the proxy

JSON session data is also available at:

```text
http://127.0.0.1:8788/debug/api/sessions
```

## Scripts

```powershell
npm start
npm test
```

## Notes

- Session data is kept in memory only and is cleared on restart.
- `.env` is ignored by git.
- This project does protocol adaptation between Claude Code's message API and an upstream chat-completions API. It is not a byte-for-byte transparent TCP relay.

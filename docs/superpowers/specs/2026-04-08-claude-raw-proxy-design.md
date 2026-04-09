# Claude Raw Proxy Design

## Goal

Build a local proxy that Claude Code can call using an Anthropic-compatible `POST /v1/messages` endpoint, while the proxy forwards requests to the tested upstream OpenAI-compatible endpoint and shows exactly what was sent and exactly what was received.

## Scope

- Support `POST /v1/messages`
- Support streaming responses
- Keep inspection data in memory only
- Expose a local debug page for recent requests
- Show raw forwarded request and raw upstream response without summarizing or classifying them

## Non-Goals

- Persistent storage
- Rich analytics
- Multi-modal payload normalization
- Broad Anthropic API coverage beyond the request path needed for Claude Code

## Architecture

- Node.js single-process HTTP server
- Anthropic-compatible ingress endpoint
- OpenAI-compatible upstream forwarder
- In-memory ring buffer for recent sessions
- Static debug page plus JSON debug endpoints

## Data Shown Per Session

- Forwarded request URL, method, headers, body, and streaming outbound chunks
- Upstream response status, headers, body, and streaming inbound chunks
- Start time, end time, duration, and error state

## Constraints

- No persistence
- No duplicate “four copies” view
- Raw view first; no interpretation layer

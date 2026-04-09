# Claude Raw Proxy Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a local Anthropic-compatible proxy that forwards to the tested upstream and exposes a raw in-memory inspector showing exactly what was sent and exactly what was received.

**Architecture:** Use a single zero-dependency Node.js HTTP server. Keep recent sessions in a bounded in-memory store, proxy `POST /v1/messages` to the upstream OpenAI-compatible endpoint, and expose a local debug UI plus JSON endpoints that render the raw request/response artifacts.

**Tech Stack:** Node.js built-in `http`, `fetch`, Web Streams, `node:test`

---

### Task 1: Project skeleton

**Files:**
- Create: `C:\Users\014600003120\claude-raw-proxy\package.json`
- Create: `C:\Users\014600003120\claude-raw-proxy\README.md`

- [ ] **Step 1: Create the package manifest**

```json
{
  "name": "claude-raw-proxy",
  "version": "0.1.0",
  "private": true,
  "type": "module",
  "scripts": {
    "start": "node src/server.js",
    "test": "node --test"
  }
}
```

- [ ] **Step 2: Confirm the package manifest is valid**

Run: `node -e "console.log(require('./package.json').name)"`  
Expected: prints `claude-raw-proxy`

### Task 2: Proxy tests

**Files:**
- Create: `C:\Users\014600003120\claude-raw-proxy\test\server.test.js`
- Create: `C:\Users\014600003120\claude-raw-proxy\src\app.js`

- [ ] **Step 1: Write a failing test for non-stream forwarding**

```js
test('forwards a message request and records raw request and response', async () => {
  // create app with mocked upstream
  // send POST /v1/messages
  // assert upstream request body is forwarded
  // assert debug session contains raw forwarded request and upstream response
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `npm test -- test/server.test.js`  
Expected: FAIL because `src/app.js` does not exist yet

- [ ] **Step 3: Write a failing test for streaming capture**

```js
test('streams upstream SSE to the client while capturing raw chunks', async () => {
  // mocked upstream emits SSE chunks
  // assert client receives stream and debug session stores raw inbound chunks
});
```

- [ ] **Step 4: Run the test to verify it fails for missing behavior**

Run: `npm test -- test/server.test.js`  
Expected: FAIL because streaming path is not implemented yet

### Task 3: Proxy implementation

**Files:**
- Create: `C:\Users\014600003120\claude-raw-proxy\src\app.js`
- Create: `C:\Users\014600003120\claude-raw-proxy\src\server.js`
- Create: `C:\Users\014600003120\claude-raw-proxy\src\debug-page.js`

- [ ] **Step 1: Implement the bounded in-memory session store and debug endpoints**

```js
export function createApp(config) {
  return {
    server,
    sessions,
    close,
  };
}
```

- [ ] **Step 2: Implement `POST /v1/messages` forwarding**

```js
const upstreamResponse = await fetch(upstreamUrl, {
  method: 'POST',
  headers: forwardedHeaders,
  body: forwardedBody,
});
```

- [ ] **Step 3: Implement streaming passthrough and raw chunk capture**

```js
for await (const chunk of upstreamResponse.body) {
  captureChunk(chunk);
  res.write(chunk);
}
```

- [ ] **Step 4: Implement the debug page**

```js
res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
res.end(renderDebugPage());
```

### Task 4: Verification

**Files:**
- Test: `C:\Users\014600003120\claude-raw-proxy\test\server.test.js`

- [ ] **Step 1: Run automated tests**

Run: `npm test`  
Expected: all tests pass

- [ ] **Step 2: Run a local smoke server**

Run: `npm start`  
Expected: local server listens on configured port

- [ ] **Step 3: Send a real request through the proxy**

Run: use a local `curl` or script to call `POST /v1/messages`  
Expected: proxy returns the upstream response and `/debug` shows the raw session

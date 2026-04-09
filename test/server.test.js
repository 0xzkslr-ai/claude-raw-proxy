import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { once } from 'node:events';

import { createApp } from '../src/app.js';
import { loadRuntimeConfig } from '../src/env.js';

async function listen(server) {
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const address = server.address();
  return `http://${address.address}:${address.port}`;
}

function createMockUpstream({ onRequest, onStreamRequest } = {}) {
  const server = http.createServer(async (req, res) => {
    const chunks = [];
    for await (const chunk of req) {
      chunks.push(chunk);
    }

    const bodyText = Buffer.concat(chunks).toString('utf8');
    const requestInfo = {
      method: req.method,
      url: req.url,
      headers: req.headers,
      bodyText,
      body: bodyText ? JSON.parse(bodyText) : null,
    };

    const parsed = requestInfo.body ?? {};

    if (parsed.stream) {
      onStreamRequest?.(requestInfo);
      res.writeHead(200, {
        'content-type': 'text/event-stream',
        'cache-control': 'no-cache',
        connection: 'keep-alive',
      });
      res.write('data: {"id":"chatcmpl-stream","object":"chat.completion.chunk","created":1,"model":"claude-sonnet-4-6","choices":[{"index":0,"delta":{"content":"hel"},"finish_reason":null}]}\n\n');
      res.write('data: {"id":"chatcmpl-stream","object":"chat.completion.chunk","created":1,"model":"claude-sonnet-4-6","choices":[{"index":0,"delta":{"content":"lo"},"finish_reason":null}]}\n\n');
      res.write('data: {"id":"chatcmpl-stream","object":"chat.completion.chunk","created":1,"model":"claude-sonnet-4-6","choices":[{"index":0,"delta":{},"finish_reason":"stop"}]}\n\n');
      res.end('data: [DONE]\n\n');
      return;
    }

    onRequest?.(requestInfo);
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(JSON.stringify({
      id: 'chatcmpl-test',
      object: 'chat.completion',
      created: 1,
      model: 'claude-sonnet-4-6',
      choices: [
        {
          index: 0,
          finish_reason: 'stop',
          message: {
            role: 'assistant',
            content: 'hello from upstream',
          },
        },
      ],
      usage: {
        prompt_tokens: 12,
        completion_tokens: 4,
      },
    }));
  });

  return server;
}

test('forwards a message request and records raw upstream request and response', async (t) => {
  let upstreamRequest;
  const upstream = createMockUpstream({
    onRequest(requestInfo) {
      upstreamRequest = requestInfo;
    },
  });
  const upstreamBaseUrl = await listen(upstream);
  t.after(() => upstream.close());

  const app = createApp({
    upstreamBaseUrl,
    upstreamApiKey: 'sk-testjp',
    maxSessions: 10,
  });
  const baseUrl = await listen(app.server);
  t.after(() => app.close());

  const response = await fetch(`${baseUrl}/v1/messages`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-api-key': 'local-test-key',
      'anthropic-version': '2023-06-01',
    },
    body: JSON.stringify({
      model: 'claude-sonnet-4-6',
      max_tokens: 256,
      system: 'You are terse.',
      messages: [
        {
          role: 'user',
          content: [
            { type: 'text', text: 'say hello' },
          ],
        },
      ],
    }),
  });

  assert.equal(response.status, 200);
  const body = await response.json();
  assert.equal(body.type, 'message');
  assert.equal(body.role, 'assistant');
  assert.equal(body.content[0].text, 'hello from upstream');

  assert.equal(upstreamRequest.method, 'POST');
  assert.equal(upstreamRequest.url, '/v1/chat/completions');
  assert.equal(upstreamRequest.body.model, 'claude-sonnet-4-6');
  assert.equal(upstreamRequest.body.messages[0].role, 'system');
  assert.equal(upstreamRequest.body.messages[0].content, 'You are terse.');
  assert.equal(upstreamRequest.body.messages[1].role, 'user');

  const sessionsResponse = await fetch(`${baseUrl}/debug/api/sessions`);
  const sessions = await sessionsResponse.json();
  assert.equal(sessions.length, 1);
  assert.equal(sessions[0].request.method, 'POST');
  assert.equal(sessions[0].request.url, `${upstreamBaseUrl}/v1/chat/completions`);
  assert.match(sessions[0].request.bodyText, /say hello/);
  assert.equal(sessions[0].response.status, 200);
  assert.match(sessions[0].response.bodyText, /hello from upstream/);
});

test('streams upstream SSE to the client while capturing raw response chunks', async (t) => {
  let upstreamStreamRequest;
  const upstream = createMockUpstream({
    onStreamRequest(requestInfo) {
      upstreamStreamRequest = requestInfo;
    },
  });
  const upstreamBaseUrl = await listen(upstream);
  t.after(() => upstream.close());

  const app = createApp({
    upstreamBaseUrl,
    upstreamApiKey: 'sk-testjp',
    maxSessions: 10,
  });
  const baseUrl = await listen(app.server);
  t.after(() => app.close());

  const response = await fetch(`${baseUrl}/v1/messages`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-api-key': 'local-test-key',
      'anthropic-version': '2023-06-01',
    },
    body: JSON.stringify({
      model: 'claude-sonnet-4-6',
      max_tokens: 256,
      stream: true,
      messages: [
        {
          role: 'user',
          content: 'say hello',
        },
      ],
    }),
  });

  assert.equal(response.status, 200);
  assert.equal(response.headers.get('content-type'), 'text/event-stream; charset=utf-8');

  const streamText = await response.text();
  assert.match(streamText, /event: message_start/);
  assert.match(streamText, /event: content_block_delta/);
  assert.match(streamText, /"text":"hel"/);
  assert.match(streamText, /"text":"lo"/);
  assert.match(streamText, /event: message_stop/);

  assert.equal(upstreamStreamRequest.body.stream, true);

  const sessionsResponse = await fetch(`${baseUrl}/debug/api/sessions`);
  const sessions = await sessionsResponse.json();
  assert.equal(sessions.length, 1);
  assert.equal(sessions[0].response.status, 200);
  assert.equal(sessions[0].response.chunks.length, 4);
  assert.match(sessions[0].response.chunks[0].text, /chatcmpl-stream/);
  assert.match(sessions[0].response.chunks[3].text, /\[DONE\]/);
});

test('streams tool calls as Anthropic tool_use blocks', async (t) => {
  const upstream = http.createServer(async (req, res) => {
    for await (const _chunk of req) {
    }

    res.writeHead(200, {
      'content-type': 'text/event-stream',
      'cache-control': 'no-cache',
      connection: 'keep-alive',
    });
    res.write('data: {"id":"chatcmpl-tool","object":"chat.completion.chunk","created":1,"model":"claude-sonnet-4-6","choices":[{"index":0,"delta":{"role":"assistant","content":""},"finish_reason":null}]}\n\n');
    res.write('data: {"id":"chatcmpl-tool","object":"chat.completion.chunk","created":1,"model":"claude-sonnet-4-6","choices":[{"index":0,"delta":{"tool_calls":[{"index":0,"id":"call_123","type":"function","function":{"name":"Bash","arguments":""}}]},"finish_reason":null}]}\n\n');
    res.write('data: {"id":"chatcmpl-tool","object":"chat.completion.chunk","created":1,"model":"claude-sonnet-4-6","choices":[{"index":0,"delta":{"tool_calls":[{"index":0,"function":{"arguments":"{\\"command\\":\\"pwd\\"}"}}]},"finish_reason":null}]}\n\n');
    res.write('data: {"id":"chatcmpl-tool","object":"chat.completion.chunk","created":1,"model":"claude-sonnet-4-6","choices":[{"index":0,"delta":{},"finish_reason":"tool_calls"}]}\n\n');
    res.end('data: [DONE]\n\n');
  });

  const upstreamBaseUrl = await listen(upstream);
  t.after(() => upstream.close());

  const app = createApp({
    upstreamBaseUrl,
    upstreamApiKey: 'sk-testjp',
    maxSessions: 10,
  });
  const baseUrl = await listen(app.server);
  t.after(() => app.close());

  const response = await fetch(`${baseUrl}/v1/messages`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-api-key': 'local-test-key',
      'anthropic-version': '2023-06-01',
    },
    body: JSON.stringify({
      model: 'claude-sonnet-4-6',
      max_tokens: 256,
      stream: true,
      tools: [
        {
          name: 'Bash',
          description: 'run shell',
          input_schema: {
            type: 'object',
            properties: {
              command: { type: 'string' },
            },
            required: ['command'],
          },
        },
      ],
      messages: [
        {
          role: 'user',
          content: 'run pwd',
        },
      ],
    }),
  });

  assert.equal(response.status, 200);
  const streamText = await response.text();
  assert.match(streamText, /"type":"tool_use"/);
  assert.match(streamText, /"name":"Bash"/);
  assert.match(streamText, /"partial_json":"\{\\\"command\\\":\\\"pwd\\\"\}"/);
  assert.match(streamText, /"stop_reason":"tool_use"/);
});

test('loads runtime config from .env values and rejects missing required settings', () => {
  const cwd = process.cwd();
  const envPath = `${cwd}\\test\\.env.fixture`;
  const envText = [
    'UPSTREAM_BASE_URL=https://example.com',
    'UPSTREAM_API_KEY=secret-key',
    'PORT=9999',
    'MAX_SESSIONS=77',
    '',
  ].join('\n');

  assert.deepEqual(
    loadRuntimeConfig({
      envText,
      env: {},
      cwd,
      envPath,
    }),
    {
      upstreamBaseUrl: 'https://example.com',
      upstreamApiKey: 'secret-key',
      port: 9999,
      maxSessions: 77,
    },
  );

  assert.throws(
    () => loadRuntimeConfig({
      envText: '',
      env: {},
      cwd,
      envPath,
    }),
    /Missing required configuration/,
  );
});

test('does not crash when an upstream stream fails after response headers are sent', async (t) => {
  const upstream = http.createServer((req, res) => {
    void req.resume();
    res.writeHead(200, {
      'content-type': 'text/event-stream',
      'cache-control': 'no-cache',
      connection: 'keep-alive',
    });
    res.write('data: {"id":"x","object":"chat.completion.chunk","created":1,"model":"claude-sonnet-4-6","choices":[{"index":0,"delta":{"content":"hi"},"finish_reason":null}]}\n\n');
    setTimeout(() => {
      res.socket.destroy(new Error('boom'));
    }, 20);
  });

  const upstreamBaseUrl = await listen(upstream);
  t.after(() => upstream.close());

  const app = createApp({
    upstreamBaseUrl,
    upstreamApiKey: 'sk-testjp',
    maxSessions: 10,
  });
  const baseUrl = await listen(app.server);
  t.after(() => app.close());

  let uncaughtError = null;
  const handleUncaught = (error) => {
    uncaughtError = error;
  };
  process.once('uncaughtException', handleUncaught);
  t.after(() => {
    process.removeListener('uncaughtException', handleUncaught);
  });

  const response = await fetch(`${baseUrl}/v1/messages`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-api-key': 'local-test-key',
      'anthropic-version': '2023-06-01',
    },
    body: JSON.stringify({
      model: 'claude-sonnet-4-6',
      max_tokens: 256,
      stream: true,
      messages: [
        {
          role: 'user',
          content: 'say hi',
        },
      ],
    }),
  });

  assert.equal(response.status, 200);
  await response.body?.cancel();

  await new Promise((resolve) => setTimeout(resolve, 100));
  assert.equal(uncaughtError, null);
});

import { createApp } from './app.js';
import { loadRuntimeConfig } from './env.js';

const {
  upstreamBaseUrl,
  upstreamApiKey,
  port,
  maxSessions,
} = loadRuntimeConfig();

const app = createApp({
  upstreamBaseUrl,
  upstreamApiKey,
  maxSessions,
});

app.server.listen(port, '127.0.0.1', () => {
  console.log(`claude-raw-proxy listening on http://127.0.0.1:${port}`);
  console.log(`debug inspector at http://127.0.0.1:${port}/debug`);
  console.log(`upstream base ${upstreamBaseUrl}`);
});

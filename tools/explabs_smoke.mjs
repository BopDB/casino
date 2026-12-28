// Standalone Experiential Labs smoke test.
// Reads EXPLABS_API_KEY from the environment; never embeds or prints the key.
// Usage: $env:EXPLABS_API_KEY = '<key>'; node explabs_smoke.mjs

const MODEL = 'deepseek-flash-latest';
const URL = 'https://api.experientiallabs.ai/v1/chat/completions';

const apiKey = process.env.EXPLABS_API_KEY;
if (!apiKey) {
  console.error('Missing EXPLABS_API_KEY environment variable.');
  process.exit(1);
}

const response = await fetch(URL, {
  method: 'POST',
  headers: {
    'Authorization': `Bearer ${apiKey}`,
    'Content-Type': 'application/json'
  },
  body: JSON.stringify({
    model: MODEL,
    messages: [{ role: 'user', content: 'Reply with the single word: ok' }]
  })
});

const requestId = response.headers.get('x-request-id');
const provider = response.headers.get('x-gateway-provider');
const raw = await response.text();
let data = null;
try { data = JSON.parse(raw); } catch {}

if (!response.ok) {
  console.error(JSON.stringify({
    status: response.status,
    requestId,
    provider,
    error: data && data.error ? data.error : raw
  }, null, 2));
  if (response.status === 402) {
    console.error('HTTP 402: card verification required at https://platform.experientiallabs.ai/credits?add-card=1 . Stopping without retry.');
  }
  process.exit(response.status === 402 ? 2 : 1);
}

console.log(JSON.stringify({
  status: response.status,
  requestId,
  provider,
  model: data && data.model,
  reply: data && data.choices && data.choices[0] && data.choices[0].message
    ? data.choices[0].message.content
    : null,
  usage: data && data.usage
}, null, 2));

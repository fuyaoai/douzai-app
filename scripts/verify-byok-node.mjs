// Smoke test for the BYOK (bring-your-own-key) configuration.
//
// Reads everything from the environment, calls an OpenAI-compatible
// /chat/completions endpoint, and asserts the model returns a structured
// list of foods with gram weights. Nothing is read from disk and no
// credentials are hard-coded.
//
//   WB_API_KEY    required  API key for the provider
//   WB_BASE_URL   required  base URL, e.g. https://api.openai.com/v1
//   WB_MODEL      optional  defaults to deepseek-v4.1-flash
//
//   node scripts/verify-byok-node.mjs

import assert from 'node:assert/strict';

function loadConfig() {
  const apiKey = (process.env.WB_API_KEY || '').trim();
  const baseUrl = (process.env.WB_BASE_URL || '').trim().replace(/\/+$/, '');
  const model = (process.env.WB_MODEL || '').trim() || 'deepseek-v4.1-flash';
  if (!apiKey) throw new Error('WB_API_KEY is not set');
  if (!baseUrl) throw new Error('WB_BASE_URL is not set (for example https://api.openai.com/v1)');
  return { apiKey, baseUrl, model };
}

function extractJson(raw) {
  const fenced = raw.match(/```(?:json)?\s*([\s\S]*?)```/);
  const candidate = (fenced ? fenced[1] : raw).trim();
  const start = candidate.indexOf('{');
  const end = candidate.lastIndexOf('}');
  if (start < 0 || end < 0) throw new Error('the model response contains no JSON object');
  return JSON.parse(candidate.slice(start, end + 1));
}

const { apiKey, baseUrl, model } = loadConfig();
const startedAt = Date.now();
const res = await fetch(`${baseUrl}/chat/completions`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
  body: JSON.stringify({
    model,
    temperature: 0.2,
    response_format: { type: 'json_object' },
    messages: [
      {
        role: 'system',
        content:
          'You are a food parser. Reply with JSON only: ' +
          '{"items":[{"foodName":"<name>","grams":<number>,"confidence":"high|medium|low"}]}. ' +
          'Do not output calories or macros.',
      },
      {
        role: 'user',
        content:
          'For lunch I had a bowl of rice (about 150g), 100g of chicken breast and 80g of spinach. ' +
          'Break it down into foods and gram weights.',
      },
    ],
  }),
});
const elapsedMs = Date.now() - startedAt;
const bodyText = await res.text();
if (!res.ok) {
  console.error(`HTTP ${res.status} (${elapsedMs}ms): ${bodyText.slice(0, 300)}`);
  process.exit(1);
}
const payload = JSON.parse(bodyText);
const rawContent = payload?.choices?.[0]?.message?.content || '';
const parsed = extractJson(rawContent);
const items = Array.isArray(parsed) ? parsed : parsed.items;
assert(Array.isArray(items) && items.length > 0, 'returned items array is empty');
for (const it of items) {
  assert(
    typeof it.foodName === 'string' && it.foodName.trim().length > 0,
    `missing food name: ${JSON.stringify(it)}`
  );
  assert(Number(it.grams) > 0, `invalid gram weight for ${it.foodName}`);
}

console.log(`model: ${model}`);
console.log(`elapsed: ${elapsedMs} ms`);
console.log(`raw response:\n${rawContent}`);
console.log('parsed foods:');
for (const it of items) {
  console.log(`  - ${it.foodName}: ${it.grams}g (confidence=${it.confidence || 'n/a'})`);
}
console.log(`OK: ${items.length} item(s), all grams > 0.`);

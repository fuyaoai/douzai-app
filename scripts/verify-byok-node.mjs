import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';

function loadWbConfig() {
  const modelsPath = path.join(os.homedir(), 'Fuyao', 'models.json');
  const data = JSON.parse(fs.readFileSync(modelsPath, 'utf8'));
  const wb = data?.providers?.wb;
  const apiKey = process.env.WB_API_KEY || wb?.apiKey;
  const baseUrl = (process.env.WB_BASE_URL || wb?.baseUrl || '').replace(/\/+$/, '');
  if (!apiKey || !baseUrl) throw new Error('未在环境变量或 ~/Fuyao/models.json 找到 provider wb 的 apiKey/baseUrl');
  return { apiKey, baseUrl, model: 'deepseek-v4.1-flash' };
}

function extractJson(raw) {
  const fenced = raw.match(/```(?:json)?\s*([\s\S]*?)```/);
  const candidate = (fenced ? fenced[1] : raw).trim();
  const start = candidate.indexOf('{');
  const end = candidate.lastIndexOf('}');
  if (start < 0 || end < 0) throw new Error('模型返回中未找到 JSON 对象');
  return JSON.parse(candidate.slice(start, end + 1));
}

const { apiKey, baseUrl, model } = loadWbConfig();
const startedAt = Date.now();
const res = await fetch(`${baseUrl}/chat/completions`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
  body: JSON.stringify({
    model,
    temperature: 0.2,
    response_format: { type: 'json_object' },
    messages: [
      { role: 'system', content: '你是食物拆解器。只输出 JSON {"items":[{"foodName":"食物中文名","grams":克重数字,"confidence":"high|medium|low"}]}，不要输出营养热量。' },
      { role: 'user', content: '午餐吃了一碗米饭（约150克）、鸡胸肉100克和一份菠菜80克。请拆解食物和克重。' },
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
assert(Array.isArray(items) && items.length > 0, '返回数组为空');
for (const it of items) {
  assert(typeof it.foodName === 'string' && it.foodName.trim().length > 0, `食物名缺失: ${JSON.stringify(it)}`);
  assert(Number(it.grams) > 0, `食物 ${it.foodName} 克重非法`);
}

console.log(`模型: ${model}`);
console.log(`请求耗时: ${elapsedMs} ms`);
console.log(`模型原始返回:\n${rawContent}`);
console.log('解析后的食物克重列表:');
for (const it of items) {
  console.log(`  - ${it.foodName}: ${it.grams}g (confidence=${it.confidence || 'n/a'})`);
}
console.log(`断言通过：共 ${items.length} 项，全部 grams > 0。`);

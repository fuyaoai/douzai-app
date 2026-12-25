import { LlmSettings, LlmMessage, ParsedFoodDraft } from './types';

/**
 * OpenAI 兼容的大模型适配器（BYOK 自配 API 模式 / 豆仔官方网关模式通用）
 * 支持 node fetch 与 React Native 全局 fetch。
 */
export async function callChatCompletion(
  settings: LlmSettings,
  messages: LlmMessage[],
  opts: { json?: boolean; timeoutMs?: number; useVision?: boolean } = {}
): Promise<string> {
  if (!settings.baseUrl.trim()) throw new Error('请先填写大模型 API 的 Base URL');
  if (!settings.apiKey.trim()) throw new Error('请先填写你的 API Key（只保存在本机）');

  const model = opts.useVision && settings.visionModel.trim() ? settings.visionModel : settings.model;
  const url = settings.baseUrl.trim().replace(/\/+$/, '') + '/chat/completions';

  const ctrl = new AbortController();
  const timeout = setTimeout(() => ctrl.abort(), opts.timeoutMs ?? 45000);
  try {
    const doFetch = async (withJsonFormat: boolean) => fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${settings.apiKey.trim()}`,
      },
      body: JSON.stringify({
        model,
        messages,
        temperature: 0.2,
        max_tokens: 4096,
        ...(withJsonFormat && opts.json ? { response_format: { type: 'json_object' } } : {}),
      }),
      signal: ctrl.signal as any,
    });

    let res = await doFetch(true);
    if (!res.ok && opts.json) {
      const peek = await res.text().catch(() => '');
      // 部分 OpenAI 兼容网关不支持 response_format 参数 → 自动去掉重试一次
      if (res.status === 400 || res.status === 404 || res.status === 422) {
        res = await doFetch(false);
        if (!res.ok) {
          const txt2 = await res.text().catch(() => '');
          throw new Error(`大模型接口返回错误 (${res.status})：${(txt2 || peek).slice(0, 240)}`);
        }
      } else {
        throw new Error(`大模型接口返回错误 (${res.status})：${peek.slice(0, 240)}`);
      }
    } else if (!res.ok) {
      const txt = await res.text().catch(() => '');
      throw new Error(`大模型接口返回错误 (${res.status})：${txt.slice(0, 240)}`);
    }
    const data = await res.json();
    const content = data?.choices?.[0]?.message?.content;
    if (typeof content !== 'string' || !content.trim()) throw new Error('大模型返回为空');
    return content;
  } finally {
    clearTimeout(timeout);
  }
}

export function extractJson<T>(raw: string): T {
  const cleaned = String(raw || '').replace(/<think>[\s\S]*?<\/think>/g, '').trim();
  const fenced = cleaned.match(/```(?:json)?\s*([\s\S]*?)```/);
  const candidate = (fenced ? fenced[1] : cleaned).trim();
  const objStart = candidate.indexOf('{');
  const objEnd = candidate.lastIndexOf('}');
  const arrStart = candidate.indexOf('[');
  const arrEnd = candidate.lastIndexOf(']');
  if (objStart >= 0 && objEnd > objStart) {
    return JSON.parse(candidate.slice(objStart, objEnd + 1)) as T;
  }
  if (arrStart >= 0 && arrEnd > arrStart) {
    const arr = JSON.parse(candidate.slice(arrStart, arrEnd + 1));
    return ({ items: arr } as unknown) as T;
  }
  throw new Error('模型返回中未找到有效 JSON（可能是思考过长被截断，请重试）');
}

const PARSE_PROMPT = `你是「豆仔」饮食助手的食物拆解器。从用户的中文口语或图片描述中拆出吃了哪些食物、各多少克、烹饪方式。
规则（极其重要）：
1. 你只输出食物名和估算克重 grams（克数），绝不计算或输出热量、蛋白质等营养数值！
2. 若用户没说酱汁/油的量，给出常规默认克数，并把该项 confidence 标为 "low"、note 写"酱/油量待确认"。
3. 返回严格 JSON：{"items":[{"foodName":"食物中文名","grams":数字,"confidence":"high|medium|low","note":"可选说明"}]}`;

export async function parseMealTextWithLlm(settings: LlmSettings, text: string, customHint?: string): Promise<ParsedFoodDraft[]> {
  const raw = await callChatCompletion(
    settings,
    [
      { role: 'system', content: PARSE_PROMPT },
      { role: 'user', content: text + (customHint ? `\n补充说明：${customHint}` : '') },
    ],
    { json: true }
  );
  const data = extractJson<{ items: Array<{ foodName?: string; foodIname?: string; name?: string; grams?: number; confidence?: string; note?: string }> }>(raw);
  if (!Array.isArray(data.items)) throw new Error('解析结果缺少 items 数组');
  return data.items.map((it) => ({
    foodName: String(it.foodName || it.foodIname || it.name || '').trim(),
    grams: Math.max(1, Number(it.grams) || 100),
    confidence: (['high', 'medium', 'low'].includes(String(it.confidence)) ? it.confidence : 'medium') as 'high' | 'medium' | 'low',
    note: it.note ? String(it.note) : undefined,
  })).filter((it) => it.foodName.length > 0);
}

export async function parseMealImageWithLlm(
  settings: LlmSettings,
  dataUrlOrUri: string,
  mode: 'food' | 'label'
): Promise<ParsedFoodDraft[]> {
  const prompt = mode === 'label'
    ? '请识别这张食品营养成分表图片。拆出食品名称（foodName，克重 grams 按每100g则填100），并在 labelPer100g 字段给出每100g的 {kcal, protein, fat, carb, fiber}（注意千焦换算千卡除以4.184，NRV%不能直接当克数，蛋白质/脂肪/碳水要看 g 数那列）。输出 JSON {"items":[...]}。'
    : '请识别这桌食物照片里的食材和大概总克重。规则：只估算食材名 foodName、克重 grams、置信度 confidence、烹饪方式 note，不要估算热量数值！输出 JSON {"items":[{"foodName":"鸡胸肉","grams":120,"confidence":"medium","note":"香煎"}]}';
  const raw = await callChatCompletion(
    settings,
    [
      {
        role: 'user',
        content: [
          { type: 'text', text: prompt },
          { type: 'image_url', image_url: { url: dataUrlOrUri } },
        ],
      },
    ],
    { json: true, useVision: true, timeoutMs: 60000 }
  );
  const data = extractJson<{ items: Array<{ foodName?: string; foodIname?: string; name?: string; grams?: number; confidence?: string; note?: string; labelPer100g?: any }> }>(raw);
  if (!Array.isArray(data.items)) throw new Error('图片解析结果缺少 items 数组');
  return data.items.map((it) => ({
    foodName: String(it.foodName || it.foodIname || it.name || '').trim(),
    grams: Math.max(1, Number(it.grams) || 100),
    confidence: (['high', 'medium', 'low'].includes(String(it.confidence)) ? it.confidence : 'medium') as 'high' | 'medium' | 'low',
    note: it.note ? String(it.note) : undefined,
    labelPer100g: it.labelPer100g
      ? {
          kcal: Number(it.labelPer100g.kcal) || 0,
          protein: Number(it.labelPer100g.protein) || 0,
          fat: Number(it.labelPer100g.fat) || 0,
          carb: Number(it.labelPer100g.carb) || 0,
          fiber: Number(it.labelPer100g.fiber) || 0,
        }
      : undefined,
  })).filter((it) => it.foodName.length > 0);
}

export function matchFoodIdByName(name: string, foods: Array<{ id: string; name: string }>): string | undefined {
  const clean = name.replace(/[（(].*?[)）]/g, '').replace(/\s+/g, '');
  const exact = foods.find((f) => f.name === name || f.name.replace(/[（(].*?[)）]/g, '') === clean);
  if (exact) return exact.id;
  const partial = foods.find((f) => f.name.includes(clean) || clean.includes(f.name.replace(/[（(].*?[)）]/g, '')));
  return partial?.id;
}

import type { LlmSettings } from '@douzai/core';

/**
 * OpenAI 兼容 /audio/transcriptions 语音文件转文字。
 * 未配置 ASR 专用地址/Key 时自动复用文本模型的 baseUrl 与 apiKey。
 */
export async function transcribeAudioFile(
  settings: LlmSettings,
  fileUri: string,
  mimeType?: string
): Promise<string> {
  const apiKey = (settings.asrApiKey || settings.apiKey || '').trim();
  if (!apiKey) throw new Error('请先配置语音识别 API Key（可在设置里与文本模型共用）');

  const baseUrl = (settings.asrBaseUrl || settings.baseUrl || '').trim();
  if (!baseUrl) throw new Error('请先填写语音识别 API 的 Base URL（可在设置里与文本模型共用）');

  const model = (settings.asrModel || 'whisper-1').trim();
  const url = baseUrl.replace(/\/+$/, '') + '/audio/transcriptions';

  const form = new FormData();
  // RN 端需要 { uri, name, type } 文件描述对象；Web 端也可扩展支持 Blob
  form.append('file', { uri: fileUri, name: 'audio.m4a', type: mimeType || 'audio/m4a' } as any);
  form.append('model', model);

  const ctrl = new AbortController();
  const timeout = setTimeout(() => ctrl.abort(), 45000);
  try {
    // 注意：不要手动设 Content-Type，交给 fetch 自动补 multipart boundary
    const res = await fetch(url, {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}` },
      body: form,
      signal: ctrl.signal as any,
    });
    if (!res.ok) {
      const txt = await res.text().catch(() => '');
      throw new Error(`语音识别接口返回错误 (${res.status})：${txt.slice(0, 200)}`);
    }
    const data: any = await res.json();
    const text = typeof data?.text === 'string' ? data.text.trim() : '';
    if (!text) throw new Error('语音识别返回为空，请换个说法重试');
    return text;
  } catch (e: any) {
    if (e?.name === 'AbortError') throw new Error('语音识别超时，请检查网络或稍后重试');
    throw e;
  } finally {
    clearTimeout(timeout);
  }
}

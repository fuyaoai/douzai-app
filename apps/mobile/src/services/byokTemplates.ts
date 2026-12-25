// 常用大模型平台预设模板（OpenAI 兼容接口）
// 纯数据文件，不依赖 React Native，可被任何模块 import。
// 顺序即展示顺序：多模态一体平台在前，文本见长的 DeepSeek 靠后。

export interface ByokPreset {
  id: string;
  label: string;
  baseUrl: string;
  model: string;
  visionModel: string;
  hint: string;
}

export const BYOK_PRESETS: ByokPreset[] = [
  {
    id: 'zhipu',
    label: '智谱 GLM',
    baseUrl: 'https://open.bigmodel.cn/api/paas/v4',
    model: 'glm-4-flash',
    visionModel: 'glm-4v-flash',
    hint: '在 https://bigmodel.cn 创建 API Key。glm-4-flash / glm-4v-flash 有免费额度，适合个人测试。',
  },
  {
    id: 'qwen',
    label: '通义千问',
    baseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
    model: 'qwen-plus',
    visionModel: 'qwen-vl-plus',
    hint: '在阿里云百炼控制台创建 API Key：https://bailian.console.aliyun.com 。',
  },
  {
    id: 'openai',
    label: 'OpenAI',
    baseUrl: 'https://api.openai.com/v1',
    model: 'gpt-4o-mini',
    visionModel: 'gpt-4o-mini',
    hint: '在 https://platform.openai.com/api-keys 创建 Key。gpt-4o-mini 文本与图片用同一个模型名。',
  },
  {
    id: 'kimi',
    label: 'Kimi 月之暗面',
    baseUrl: 'https://api.moonshot.cn/v1',
    model: 'moonshot-v1-8k',
    visionModel: 'moonshot-v1-8k-vision-preview',
    hint: '在 https://platform.moonshot.cn 创建 Key。想试新模型可把文本模型改成 kimi-k2-0905-preview。',
  },
  {
    id: 'deepseek',
    label: 'DeepSeek',
    baseUrl: 'https://api.deepseek.com/v1',
    model: 'deepseek-chat',
    visionModel: 'gpt-4o-mini',
    hint: '官方文本模型强、价格低，但暂不支持图片。拍照识图请把「视觉模型」单独填一个支持图片输入的模型（如 glm-4v-flash、qwen-vl-plus），或换用上面的多模态平台。',
  },
  {
    id: 'custom',
    label: '自定义兼容接口',
    baseUrl: '',
    model: '',
    visionModel: '',
    hint: 'OpenAI 兼容格式。选择后不会清空你已填的内容，只把光标放到 Base URL 输入框，自己改地址和模型名。',
  },
];

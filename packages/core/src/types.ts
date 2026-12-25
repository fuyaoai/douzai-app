// 豆仔核心领域类型契约 v1（任何模块不得私自改字段名；新增功能只能在末尾加可选字段）
export type Sex = 'male' | 'female';

export interface MacroSet {
  kcal: number;      // 千卡
  protein: number;   // g
  fat: number;       // g
  carb: number;      // g
  fiber: number;     // g
}

export interface Profile {
  id: string;              // 成员 id，如 'me' | 'partner'
  name: string;            // 称呼：老大 / 对象 / 自定义
  emojiAvatar?: string;    // 头像 emoji 或角色 key
  sex: Sex;
  age: number;             // 岁
  heightCm: number;        // cm
  weightKg: number;        // kg
  targetWeightKg: number;  // kg
  activityFactor: number;  // PAL 1.2 久坐 / 1.375 轻活动 / 1.55 中活动 / 1.725 高活动
  weeklyGoalKg: number;    // 每周目标减重 kg（可为 0 表示维持）
  proteinPerKg: number;    // 默认 1.6（g/kg 目标体重）
  dailyBudgetKcal?: number; // 可选覆盖值；不填由公式计算
}

export type UnitType = 'weight' | 'piece';

export interface FoodUnit {
  label: string;       // 如 '1 碗'、'1 个（中等）'、'1 勺（10g）'、'1 杯'
  grams: number;       // 对应多少克（可食用熟重/净重）
}

export interface FoodItem {
  id: string;
  name: string;            // 米饭（熟）、鸡胸肉（熟）、菠菜、玉米等
  category: string;        // 主食 / 肉类蛋白 / 蔬菜 / 水果 / 蛋奶豆 / 油脂坚果 / 饮品 / 零食外卖
  defaultUnitType: UnitType;
  defaultGrams: number;    // 默认份量克数
  units: FoodUnit[];       // 份数/个数选项（用户也可直接改克重）
  per100g: MacroSet;       // 每 100g 可食部营养（唯一计算基准）
  densityHint?: string;    // 展示辅助说明
}

export interface IngredientLine {
  foodId: string;          // 引用食物库 id（自定义食物则 foodId 前缀 'custom:'）
  customName?: string;     // AI 识别但未入库的食物名
  grams: number;           // 这份食材的总克重（占份份额已在外层分配，或存整盘重量按比例分摊，见 MealEntry.shareMode）
  note?: string;           // 烹饪方式等
  confidence?: 'high' | 'medium' | 'low';
  tempPer100g?: MacroSet; // 库中暂未收录时用户手填或临时估算的每100g营养（保证不丢菜）
}

export type MealType = 'breakfast' | 'lunch' | 'dinner' | 'snack';
export type ShareMode = 'solo' | 'ratio' | 'byPersonItems';
/**
 * solo: 单人餐，item.grams 直接就是单人实际摄入量
 * ratio: 共同进食按比例分（如晚饭 60/40），item.grams 是整桌/整份总克重，成员摄入 = grams * ratio
 * byPersonItems: 同桌但各吃各的（用户手动分开点选），存 memberLines
 */

export interface MemberAllocation {
  memberId: string;        // Profile.id
  ratio?: number;          // ratio 模式下占比 0..1（同餐所有成员 ratio 之和必须 = 1）
  memberGrams?: number;    // ratio 下可直接手改某成员分配克重（调整人数守恒）
  customLines?: IngredientLine[]; // 或单独指定他吃了什么
}

export interface MealEntry {
  id: string;
  date: string;            // YYYY-MM-DD
  mealType: MealType;
  source: 'manual' | 'voice' | 'photoFood' | 'photoLabel';
  note?: string;
  createdAt: number;
  shareMode: ShareMode;
  lines: IngredientLine[];           // 这顿饭录入的食物清单（solo 为单人量；ratio 为总份量）
  allocations: MemberAllocation[];   // solo 时只有 1 项（memberId）；ratio 时各成员占比/克重
}

export interface DailyIntake {
  memberId: string;
  date: string;
  totals: MacroSet;
  byMeal: Record<MealType, MacroSet>;
  entryCount: number;
}

export interface PersonalTargets {
  bmr: number;
  tdee: number;
  deficitTarget: number;
  dailyBudget: number;
  macrosTarget: MacroSet;  // 含 fiber；carb 由剩余热量推导（与蛋白/脂肪目标对齐）
  proteinUpperWarn: number; // 蛋白过量提醒线 = 2.0 * targetWeightKg
}

export type LlmProviderMode = 'douzaiCloud' | 'byok';

export interface LlmSettings {
  mode: LlmProviderMode;
  baseUrl: string;   // OpenAI 兼容地址，如 https://api.deepseek.com/v1
  apiKey: string;    // 仅本地安全存储，日志永不打印
  model: string;     // 文本模型名
  visionModel: string; // 视觉模型名（拍照识物/营养表用）
  asrBaseUrl?: string;  // 可选：语音转文字接口 Base URL（默认复用 baseUrl）
  asrApiKey?: string;   // 可选：语音转文字接口 Key（默认复用 apiKey）
  asrModel?: string;    // 可选：语音识别模型名，如 whisper-1 / paraformer-v2
}

export interface LlmMessage {
  role: 'system' | 'user' | 'assistant';
  content: string | Array<{ type: 'text'; text: string } | { type: 'image_url'; image_url: { url: string } }>;
}

export interface ParsedFoodDraft {
  foodName: string;       // AI 猜的食物名
  matchedFoodId?: string; // 匹配到本地食物库的 id（核心引擎负责二次匹配）
  grams: number;          // 估算克重
  confidence: 'high' | 'medium' | 'low';
  note?: string;
  labelPer100g?: MacroSet; // 拍营养表时额外读出的营养成分表（可选）
}

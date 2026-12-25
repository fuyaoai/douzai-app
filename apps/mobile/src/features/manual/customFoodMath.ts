// 手动新建自定义食物弹层 · 营养标示换算纯函数（不依赖 React Native，可单测）
// 输入形态：用户手输「每 100g」或「每份（含每份克数）」的营养标示，
// 统一换算成 FoodItem 唯一计算基准 per100g。
// 约定：任何非法/空/负数输入一律收敛为 0，绝不让 NaN 流进营养计算；
//       但合法性校验会如实报出错误，交给 UI 提示，不静默吞掉。

import { MacroSet } from '@douzai/core';

export type LabelBasis = '100g' | 'serving';

/** 营养标示表单的原始字符串（TextInput 直出）。 */
export interface LabelFormValues {
  basis: LabelBasis;
  servingGrams: string; // 仅 basis === 'serving' 时参与换算
  kcal: string;
  protein: string;
  fat: string;
  carb: string;
  fiber: string;
}

export interface LabelNumber {
  value: number; // 非法/空 → 0
  valid: boolean; // 非空、可解析、且为非负有限数字
}

/** 解析手输数字：去掉单位与空格（"12.5g" → 12.5）；空串/负数/非法 → 0 且 valid=false。 */
export function parseLabelNumber(raw: string): LabelNumber {
  if (typeof raw !== 'string') return { value: 0, valid: false };
  const trimmed = raw.trim();
  if (!trimmed) return { value: 0, valid: false };
  if (trimmed.startsWith('-')) return { value: 0, valid: false };
  const cleaned = trimmed.replace(/[^\d.]/g, '');
  if (!cleaned) return { value: 0, valid: false };
  const n = Number(cleaned);
  if (!Number.isFinite(n) || n < 0) return { value: 0, valid: false };
  return { value: n, valid: true };
}

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

export interface LabelResult {
  valid: boolean; // 所有必填字段合法（含每份克数）
  errors: string[]; // 面向用户的错误文案
  servingGrams: number; // 归一后的每份克数（basis='100g' 时为 100）
  factor: number; // 换算系数 = 100 / servingGrams
  per100g: MacroSet; // 换算后的每 100g 营养（非法字段按 0 收敛）
  kcalFromMacros: number; // 每 100g 由「蛋白×4 + 脂肪×9 + 碳水×4」换算的热量
  kcalDiffPct: number; // |换算热量 - 标称热量| / 标称热量（0~1）
  kcalMismatch: boolean; // 偏差是否过大（>20% 且标称 >0）
}

/** 三大营养粗略换算热量：蛋白 4 / 脂肪 9 / 碳水 4（千卡每克）。 */
export function kcalFromMacros(protein: number, fat: number, carb: number): number {
  const p = Number.isFinite(protein) && protein > 0 ? protein : 0;
  const f = Number.isFinite(fat) && fat > 0 ? fat : 0;
  const c = Number.isFinite(carb) && carb > 0 ? carb : 0;
  return round1(p * 4 + f * 9 + c * 4);
}

/**
 * 把营养标示换算为每 100g 营养。
 * 无论输入多脏都返回完整结构（非法字段收敛为 0），同时用 valid/errors 如实报告问题。
 */
export function computeLabel(input: LabelFormValues): LabelResult {
  const kcal = parseLabelNumber(input.kcal);
  const protein = parseLabelNumber(input.protein);
  const fat = parseLabelNumber(input.fat);
  const carb = parseLabelNumber(input.carb);
  const fiber = parseLabelNumber(input.fiber);

  const errors: string[] = [];
  if (!kcal.valid) errors.push('千卡请填写非负数字');
  if (!protein.valid) errors.push('蛋白质请填写非负数字');
  if (!fat.valid) errors.push('脂肪请填写非负数字');
  if (!carb.valid) errors.push('碳水请填写非负数字');
  if (!fiber.valid) errors.push('膳食纤维请填写非负数字');

  // 每份基准：必须给出大于 0 的克数
  let servingGrams = 100;
  let servingValid = true;
  if (input.basis === 'serving') {
    const sg = parseLabelNumber(input.servingGrams);
    if (!sg.valid || sg.value <= 0) {
      servingValid = false;
      servingGrams = 100;
      errors.push('每份克数请填写大于 0 的数字');
    } else {
      servingGrams = sg.value;
    }
  }

  const factor = input.basis === 'serving' ? 100 / servingGrams : 1;

  const per100g: MacroSet = {
    kcal: round1(kcal.value * factor),
    protein: round1(protein.value * factor),
    fat: round1(fat.value * factor),
    carb: round1(carb.value * factor),
    fiber: round1(fiber.value * factor),
  };

  const fromMacros = kcalFromMacros(per100g.protein, per100g.fat, per100g.carb);
  const kcalDiffPct = per100g.kcal > 0 ? Math.abs(fromMacros - per100g.kcal) / per100g.kcal : 0;
  const kcalMismatch = per100g.kcal > 0 && kcalDiffPct > 0.2;

  return {
    valid: errors.length === 0 && servingValid,
    errors,
    servingGrams,
    factor,
    per100g,
    kcalFromMacros: fromMacros,
    kcalDiffPct,
    kcalMismatch,
  };
}
import { describe, expect, it } from 'vitest';
import { SEED_FOODS } from '@douzai/core';
import {
  LABEL_MISSING_ERROR, buildLabelCustomFood, inferMealType, kjToKcal, mapFoodDrafts, normalizeLabelMacros,
} from './photoDraft';

describe('photoDraft', () => {
  it('按小时推断当前餐次', () => {
    expect(inferMealType(7)).toBe('breakfast');
    expect(inferMealType(12)).toBe('lunch');
    expect(inferMealType(19)).toBe('dinner');
    expect(inferMealType(23)).toBe('snack');
    expect(inferMealType(3)).toBe('snack');
  });

  it('千焦换算千卡并兼容 kJ 字段', () => {
    expect(kjToKcal(836.8)).toBe(200);
    const m = normalizeLabelMacros({ kJ: 836.8, protein: 10, fat: 5, carb: 20, fiber: 2 });
    expect(m?.kcal).toBe(200);
  });

  it('实物草稿匹配鸡胸肉和米饭到本地食物库', () => {
    const { lines, unmatchedNames } = mapFoodDrafts([
      { foodName: '鸡胸肉', grams: 120, confidence: 'high', note: '香煎' },
      { foodName: '米饭', grams: 150, confidence: 'medium' },
    ], SEED_FOODS);
    expect(unmatchedNames).toEqual([]);
    expect(lines).toHaveLength(2);
    const chicken = SEED_FOODS.find((f) => f.name.includes('鸡胸'))!;
    const rice = SEED_FOODS.find((f) => f.name.includes('米饭'))!;
    expect(lines[0]).toMatchObject({ foodId: chicken.id, grams: 120, note: '香煎' });
    expect(lines[1]).toMatchObject({ foodId: rice.id, grams: 150 });
  });

  it('未匹配食物进入 unmatchedNames 且不伪造库内 foodId、以临时项保留不丢菜', () => {
    const res = mapFoodDrafts([{ foodName: '火星神秘果XYZ', grams: 80, confidence: 'low' }], SEED_FOODS);
    expect(res.unmatchedNames).toEqual(['火星神秘果XYZ']);
    expect(res.lines.length).toBe(1);
    expect(res.lines[0].foodId.startsWith('temp:')).toBe(true);
    expect(SEED_FOODS.some(f => f.id === res.lines[0].foodId)).toBe(false);
  });

  it('营养标签生成自定义包装食品', () => {
    const food = buildLabelCustomFood([
      { foodName: '某品牌酸奶', grams: 100, confidence: 'high', labelPer100g: { kcal: 86.4, protein: 3.2, fat: 3.5, carb: 11, fiber: 0 } },
    ]);
    expect(food.id.startsWith('custom:')).toBe(true);
    expect(food.name).toBe('某品牌酸奶');
    expect(food.per100g.kcal).toBe(86.4);
    expect(food.per100g.protein).toBe(3.2);
  });

  it('缺少 labelPer100g 时抛出明确错误', () => {
    expect(() => buildLabelCustomFood([
      { foodName: '不明包装', grams: 100, confidence: 'low' },
    ])).toThrow(LABEL_MISSING_ERROR);
  });
});

import { FoodItem, MacroSet } from './types';

export function makeCustomFoodFromLabel(name: string, per100g: MacroSet, defaultGrams = 100): FoodItem {
  const clean = name.trim() || '未命名食品';
  return {
    id: 'custom:' + clean + ':' + Math.round(per100g.kcal),
    name: clean,
    category: '包装食品',
    defaultUnitType: 'weight',
    defaultGrams,
    units: [{ label: '每份（100g）', grams: 100 }, { label: '半份（50g）', grams: 50 }],
    per100g: {
      kcal: Math.round(per100g.kcal * 10) / 10,
      protein: Math.round(per100g.protein * 10) / 10,
      fat: Math.round(per100g.fat * 10) / 10,
      carb: Math.round(per100g.carb * 10) / 10,
      fiber: Math.round(per100g.fiber * 10) / 10,
    },
  };
}

/** 把 AI 识别名匹配到本地食物库；找不到时给出兜底临时 FoodItem（标低置信，营养来自模型兜底或 0 提示用户手选） */
export function resolveDraftToFood(name: string, foods: FoodItem[], matchedFoodId?: string): FoodItem | undefined {
  if (matchedFoodId) {
    const f = foods.find((x) => x.id === matchedFoodId);
    if (f) return f;
  }
  const clean = name.replace(/[（(].*?[)）]/g, '').trim();
  const exact = foods.find((f) => f.name === name || f.name.replace(/[（(].*?[)）]/g, '') === clean);
  if (exact) return exact;
  return foods.find((f) => {
    const fn = f.name.replace(/[（(].*?[)）]/g, '');
    return clean.length >= 2 && (fn.includes(clean) || clean.includes(fn));
  });
}

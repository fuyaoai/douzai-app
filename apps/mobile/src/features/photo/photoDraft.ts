import {
  FoodItem, IngredientLine, MacroSet, MealType, ParsedFoodDraft,
  makeCustomFoodFromLabel, matchFoodIdSmart, resolveDraftToFood,
} from '@douzai/core';

export const LABEL_MISSING_ERROR = '没读到营养成分表的数字，请重拍清晰一点的表格正面或改用手动录入';

export function inferMealType(hour: number): MealType {
  if (hour >= 5 && hour <= 10) return 'breakfast';
  if (hour >= 11 && hour <= 14) return 'lunch';
  if (hour >= 17 && hour <= 21) return 'dinner';
  return 'snack';
}

export function kjToKcal(kj: number): number {
  return Math.round((kj / 4.184) * 10) / 10;
}

/** 兼容模型直接返回千焦字段的情况，统一换算为每 100g 千卡 MacroSet */
export function normalizeLabelMacros(raw: Record<string, unknown>): MacroSet | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const num = (v: unknown) => (Number.isFinite(Number(v)) ? Number(v) : 0);
  const kcalRaw = raw.kcal;
  const kJ = raw.kJ ?? raw.kj ?? raw.energyKj ?? raw.energyKJ;
  const kcal = kcalRaw != null && Number(kcalRaw) > 0
    ? num(kcalRaw)
    : kJ != null ? num(kJ) / 4.184 : num(kcalRaw);
  return {
    kcal: Math.round(kcal * 10) / 10,
    protein: num(raw.protein),
    fat: num(raw.fat),
    carb: num(raw.carb),
    fiber: num(raw.fiber),
  };
}

export function mapFoodDrafts(
  drafts: ParsedFoodDraft[],
  foods: FoodItem[]
): { lines: IngredientLine[]; unmatchedNames: string[] } {
  const lines: IngredientLine[] = [];
  const unmatchedNames: string[] = [];
  for (const d of drafts) {
    const name = (d.foodName || '').trim();
    if (!name) continue;
    const matchedId = matchFoodIdSmart(name, foods);
    const food = resolveDraftToFood(name, foods, matchedId);
    if (food) {
      lines.push({
        foodId: food.id,
        grams: Math.max(1, Math.round(d.grams) || food.defaultGrams),
        ...(d.note ? { note: d.note } : {}),
        confidence: d.confidence || 'medium',
      });
    } else {
      unmatchedNames.push(name);
      lines.push({
        foodId: 'temp:' + name, customName: name,
        grams: Math.max(1, Math.round(d.grams) || 100),
        note: (d.note ? d.note + ' · ' : '') + '库中暂无此食材',
        confidence: 'low',
        tempPer100g: /柠檬|迷迭香|香草|薄荷|罗勒|香菜|葱花|姜末/.test(name) ? { kcal: 30, protein: 1, fat: 0.3, carb: 6, fiber: 1 } : { kcal: 130, protein: 8, fat: 6, carb: 12, fiber: 1.5 },
      });
    }
  }
  return { lines, unmatchedNames };
}

export function buildLabelCustomFood(drafts: ParsedFoodDraft[]): FoodItem {
  for (const d of drafts) {
    if (!d.labelPer100g) continue;
    const macros = normalizeLabelMacros(d.labelPer100g as unknown as Record<string, unknown>);
    if (!macros || macros.kcal <= 0) continue;
    return makeCustomFoodFromLabel(d.foodName, macros, Number(d.grams) > 0 ? Number(d.grams) : 100);
  }
  throw new Error(LABEL_MISSING_ERROR);
}

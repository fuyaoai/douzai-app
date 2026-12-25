import { IngredientLine, MealEntry, MealType, MemberAllocation, MacroSet, FoodItem, DailyIntake } from './types';
import { scaleMacro, addMacros } from './nutrition';

/**
 * 计算某一餐对「某个指定成员」贡献的营养摄入。
 * - solo：lines 直接就是该成员吃下的总量
 * - ratio：lines 是整桌总克重；优先使用 allocations 里显式指定的 memberGrams（克重守恒优先），
 *          否则按 member.ratio 分配总克重。
 * - byPersonItems / 自定义 customLines：若 allocation.customLines 存在，按 customLines 计算该成员专属食物；
 *          若同时也有 ratio 基础份额则相加（一般二者只取其一）。
 */
export function computeMealForMember(
  meal: MealEntry,
  memberId: string,
  foodLookup: (id: string) => FoodItem | undefined
): MacroSet {
  const alloc = meal.allocations.find((a) => a.memberId === memberId);
  if (!alloc) return addMacros([]);

  let totalWeightFactor = 1;
  if (meal.shareMode === 'ratio') {
    const explicit = alloc.memberGrams;
    if (explicit !== undefined) {
      // 显式指定某成员吃了多少克（针对主份量加权）
      const totalRefGrams = meal.lines.reduce((s, l) => s + l.grams, 0) || 1;
      totalWeightFactor = explicit / totalRefGrams;
    } else {
      const r = alloc.ratio ?? 0;
      totalWeightFactor = Number.isFinite(r) && r > 0 ? r : 0;
    }
  }

  const baseParts = meal.lines
    .map((l) => {
      const per = foodLookup(l.foodId)?.per100g ?? l.tempPer100g;
      if (!per) return null;
      return scaleMacro(per, l.grams * totalWeightFactor);
    })
    .filter((x): x is MacroSet => x !== null);

  if (totalWeightFactor < 0 || !Number.isFinite(totalWeightFactor)) totalWeightFactor = 0;

  const customParts = (alloc.customLines ?? [])
    .map((l) => {
      const per = foodLookup(l.foodId)?.per100g ?? l.tempPer100g;
      return per ? scaleMacro(per, l.grams) : null;
    })
    .filter((x): x is MacroSet => x !== null);

  return addMacros([...baseParts, ...customParts]);
}

/**
 * 校验餐食分配是否守恒、合法（录入确认时必调）
 * 返回错误信息字符串列表，空数组代表合法。
 */
export function validateMealAllocation(meal: Pick<MealEntry, 'shareMode' | 'allocations' | 'lines'>, memberIds: string[]): string[] {
  const errs: string[] = [];
  const ids = meal.allocations.map((a) => a.memberId);
  if (new Set(ids).size !== ids.length) errs.push('同一成员在同一餐分配中出现重复');
  for (const id of ids) if (!memberIds.includes(id)) errs.push(`未知成员 ${id}`);
  if (meal.allocations.length === 0) errs.push('至少需要指定一位进食成员');

  for (const a of meal.allocations) {
    if (a.ratio !== undefined && (typeof a.ratio !== 'number' || !Number.isFinite(a.ratio) || a.ratio < 0 || a.ratio > 1)) {
      errs.push(`成员 ${a.memberId} 的占比必须在 0%–100% 之间（当前 ${a.ratio}）`);
    }
    if (a.memberGrams !== undefined && (typeof a.memberGrams !== 'number' || !Number.isFinite(a.memberGrams) || a.memberGrams < 0)) {
      errs.push(`成员 ${a.memberId} 的分配克重不能为负数`);
    }
  }
  const hasAnyGrams = meal.allocations.some((a) => a.memberGrams !== undefined);
  if (meal.shareMode === 'ratio' && (meal.lines.length > 0 || hasAnyGrams)) {
    const ratios = meal.allocations.map((a) => a.ratio);
    const allHaveRatio = ratios.every((r) => typeof r === 'number' && Number.isFinite(r));
    const anyHasGrams = meal.allocations.some((a) => a.memberGrams !== undefined);
    if (allHaveRatio && !anyHasGrams) {
      const sum = (ratios as number[]).reduce((s, r) => s + r, 0);
      if (Math.abs(sum - 1) > 0.001) errs.push(`共同进餐占比之和必须等于 100%（当前 ${(sum * 100).toFixed(1)}%）`);
    } else if (meal.lines.length > 0) {
      // 存在 memberGrams 时统一折算成实际克重核对守恒：memberGrams 优先，未填的用 ratio 折算
      const totalG = meal.lines.reduce((s, l) => s + l.grams, 0);
      const effectiveSumW = meal.allocations.reduce((s, a) => {
        const w = a.memberGrams !== undefined ? a.memberGrams : (a.ratio ?? 0) * totalG;
        return s + (Number.isFinite(w) && w >= 0 ? w : 0);
      }, 0);
      if (totalG > 0 && Math.abs(effectiveSumW - totalG) > Math.max(1, totalG * 0.02)) {
        errs.push(`按克重/比例折算后的总份量（${Math.round(effectiveSumW)}g）需接近录入总份量（${totalG}g）`);
      }
    }
  }
  return errs;
}

export function computeDailyIntake(
  memberId: string,
  date: string,
  meals: MealEntry[],
  foodLookup: (id: string) => FoodItem | undefined
): DailyIntake {
  const todayMeals = meals.filter((m) => m.date === date);
  const byMeal: Record<MealType, MacroSet> = {
    breakfast: addMacros([]),
    lunch: addMacros([]),
    dinner: addMacros([]),
    snack: addMacros([]),
  };
  let entryCount = 0;
  for (const m of todayMeals) {
    if (!m.allocations.some((a) => a.memberId === memberId)) continue;
    byMeal[m.mealType] = addMacros([byMeal[m.mealType], computeMealForMember(m, memberId, foodLookup)]);
    entryCount++;
  }
  return {
    memberId,
    date,
    totals: addMacros(Object.values(byMeal)),
    byMeal,
    entryCount,
  };
}

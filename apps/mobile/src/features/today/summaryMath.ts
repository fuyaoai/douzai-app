// 首页/日记共用纯 TS 汇总函数（不依赖 RN，便于 vitest 单测）
// 口径统一：ratio 模式下 line.grams 是整桌总克重，成员实际摄入 = 总克重 × 该成员比例（或 memberGrams 折算）
import { FoodItem, MealEntry, MealType, Profile, computeMealForMember } from '@douzai/core';

export const MEAL_TYPE_LABEL: Record<MealType, string> = {
  breakfast: '早餐',
  lunch: '午餐',
  dinner: '晚餐',
  snack: '加餐',
};

export const MEAL_TYPE_ORDER: MealType[] = ['breakfast', 'lunch', 'dinner', 'snack'];

const round = (n: number, d = 0) => {
  const k = Math.pow(10, d);
  return Math.round(n * k) / k;
};

export const round1 = (n: number) => round(n, 1);
export const round0 = (n: number) => round(n, 0);

/** 晚餐未记时的预留热量口径（与任务书一致） */
export const DINNER_RESERVED_KCAL = 600;

export type Lookup = (id: string) => FoodItem | undefined;

export interface MemberLineItem {
  foodId: string;
  name: string;
  grams: number;
}

/** 某成员在这一餐里「实际吃下的」每条食物与克重（ratio 已按比例折算） */
export function memberLineItems(meal: MealEntry, memberId: string, lookup: Lookup): MemberLineItem[] {
  const alloc = meal.allocations.find((a) => a.memberId === memberId);
  if (!alloc) return [];

  let factor = 1;
  if (meal.shareMode === 'ratio') {
    if (alloc.memberGrams !== undefined) {
      const totalRef = meal.lines.reduce((s, l) => s + l.grams, 0) || 1;
      factor = alloc.memberGrams / totalRef;
    } else {
      factor = alloc.ratio ?? 0;
    }
  }

  const base: MemberLineItem[] = meal.lines
    .filter((l) => l.grams > 0)
    .map((l) => ({
      foodId: l.foodId,
      name: lookup(l.foodId)?.name ?? l.customName ?? '未知食物',
      grams: round1(l.grams * factor),
    }));

  const custom: MemberLineItem[] = (alloc.customLines ?? []).map((l) => ({
    foodId: l.foodId,
    name: lookup(l.foodId)?.name ?? l.customName ?? '未知食物',
    grams: round1(l.grams),
  }));

  return [...base, ...custom].filter((x) => x.grams > 0);
}

/** 「米饭 90g · 鸡胸肉 72g」——该成员视角的食物清单摘要 */
export function lineSummaryForMember(meal: MealEntry, memberId: string, lookup: Lookup): string {
  const items = memberLineItems(meal, memberId, lookup);
  if (!items.length) return '（未匹配到食物）';
  return items.map((i) => `${i.name} ${i.grams}g`).join(' · ');
}

/** 「米饭 150g · 鸡胸肉 120g」——整桌原始录入明细（不折算比例） */
export function rawLineSummary(meal: MealEntry, lookup: Lookup): string {
  const items = meal.lines
    .filter((l) => l.grams > 0)
    .map((l) => `${lookup(l.foodId)?.name ?? l.customName ?? '未知食物'} ${l.grams}g`);
  return items.length ? items.join(' · ') : '（未匹配到食物）';
}

/** 某成员在这一餐实际摄入的热量（千卡，取整） */
export function mealKcalForMember(meal: MealEntry, memberId: string, lookup: Lookup): number {
  return round0(computeMealForMember(meal, memberId, lookup).kcal);
}

/** 某成员在这餐的占比（solo / 单人分配视为 1） */
export function memberRatioOf(meal: MealEntry, memberId: string): number {
  const alloc = meal.allocations.find((a) => a.memberId === memberId);
  if (!alloc) return 0;
  if (meal.shareMode !== 'ratio' || meal.allocations.length <= 1) return 1;
  if (alloc.memberGrams !== undefined) {
    const totalRef = meal.lines.reduce((s, l) => s + l.grams, 0) || 1;
    return alloc.memberGrams / totalRef;
  }
  return alloc.ratio ?? 0;
}

/** 这餐的共餐描述文案：solo/单人 → 「单独吃」；ratio → 「共餐 · 你占 60%」 */
export function shareLabel(meal: MealEntry, memberId: string): string {
  if (meal.shareMode !== 'ratio' || meal.allocations.length <= 1) return '单独吃';
  const ratio = memberRatioOf(meal, memberId);
  return `共餐 · 你占 ${Math.round(ratio * 100)}%`;
}

/** 双人视角的共餐口径：标题「老大 60% + 对象 40% 共餐」，以及每人的占比 */
export function twoPersonShareHeadline(meal: MealEntry, profiles: Profile[]): string {
  const parts = meal.allocations.map((a) => {
    const name = profiles.find((p) => p.id === a.memberId)?.name ?? a.memberId;
    const pct = Math.round(memberRatioOf(meal, a.memberId) * 100);
    return { name, pct };
  });
  if (meal.shareMode !== 'ratio' || parts.length <= 1) {
    return `${parts[0]?.name ?? '未指定成员'} 单独吃`;
  }
  return `${parts.map((p) => `${p.name} ${p.pct}%`).join(' + ')} 共餐`;
}

/** 按餐次顺序 + 记录时间排序（早餐→午餐→晚餐→加餐，同餐次先记的在前） */
export function sortMeals(meals: MealEntry[]): MealEntry[] {
  return [...meals].sort((a, b) => {
    const ma = MEAL_TYPE_ORDER.indexOf(a.mealType);
    const mb = MEAL_TYPE_ORDER.indexOf(b.mealType);
    if (ma !== mb) return ma - mb;
    return a.createdAt - b.createdAt;
  });
}

/** 当天「属于某成员」的记录（按餐次排好） */
export function mealsForMember(meals: MealEntry[], memberId: string, date: string): MealEntry[] {
  return sortMeals(meals.filter((m) => m.date === date && m.allocations.some((a) => a.memberId === memberId)));
}

/** 当天所有记录（双人视角用，按餐次排好） */
export function mealsOfDate(meals: MealEntry[], date: string): MealEntry[] {
  return sortMeals(meals.filter((m) => m.date === date));
}

/** 已用百分比（0–100，整数） */
export function usedPercent(eatenKcal: number, budgetKcal: number): number {
  if (!(budgetKcal > 0)) return 0;
  return Math.round((eatenKcal / budgetKcal) * 100);
}

/** 还能吃多少（可能为负，表示超了） */
export function remainingKcal(budgetKcal: number, eatenKcal: number): number {
  return round0(budgetKcal - eatenKcal);
}

export interface DeficitEstimate {
  kcal: number;
  note: string;
}

/**
 * 预计缺口口径：
 * - 今天还没记晚餐 → 按预留 600 千卡估算：tdee - (已吃 + 600)
 * - 已记晚餐 → 直接 tdee - 已吃
 */
export function estimateDeficit(tdee: number, eatenKcal: number, dinnerLogged: boolean): DeficitEstimate {
  if (dinnerLogged) {
    return { kcal: round0(tdee - eatenKcal), note: '按今日已吃估算' };
  }
  return { kcal: round0(tdee - (eatenKcal + DINNER_RESERVED_KCAL)), note: `按晚餐预留 ${DINNER_RESERVED_KCAL} 估算` };
}

/** 今天是否已经记过晚餐（按成员判断，solo/ratio 都算） */
export function hasDinnerLogged(meals: MealEntry[], memberId: string, date: string): boolean {
  return meals.some(
    (m) => m.date === date && m.mealType === 'dinner' && m.allocations.some((a) => a.memberId === memberId)
  );
}

const WEEK_LABEL = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

/** Date → 'YYYY-MM-DD'（本地时区） */
export function toDateStr(d: Date): string {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

/** 往前推 n 天（0 = 今天） */
export function shiftDateStr(daysAgo: number, from: Date = new Date()): string {
  const d = new Date(from.getFullYear(), from.getMonth(), from.getDate() - daysAgo);
  return toDateStr(d);
}

/** 'YYYY-MM-DD' → 「12月25日 周四」 */
export function formatDateLine(dateStr: string): string {
  const [y, m, d] = dateStr.split('-').map((x) => Number(x));
  if (!y || !m || !d) return dateStr;
  const dt = new Date(y, m - 1, d);
  return `${m}月${d}日 ${WEEK_LABEL[dt.getDay()]}`;
}

/** 'YYYY-MM-DD' → 「12/25」 */
export function formatShortDate(dateStr: string): string {
  const parts = dateStr.split('-');
  if (parts.length !== 3) return dateStr;
  return `${Number(parts[1])}/${Number(parts[2])}`;
}

/** 蛋白是否明显超目标（> 目标 × 1.2） */
export function isProteinOverWarn(eatenProtein: number, targetProtein: number): boolean {
  return targetProtein > 0 && eatenProtein > targetProtein * 1.2;
}
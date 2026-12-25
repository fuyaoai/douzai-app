import { describe, it, expect } from 'vitest';
import { MealEntry, SEED_FOODS, DEFAULT_PROFILES } from '@douzai/core';
import {
  estimateDeficit,
  hasDinnerLogged,
  isProteinOverWarn,
  lineSummaryForMember,
  mealKcalForMember,
  mealsForMember,
  memberLineItems,
  memberRatioOf,
  rawLineSummary,
  remainingKcal,
  shareLabel,
  sortMeals,
  twoPersonShareHeadline,
  usedPercent,
} from './summaryMath';

const lookup = (id: string) => SEED_FOODS.find((f) => f.id === id);

// 晚饭共餐：整桌 米饭 150g + 鸡胸肉 120g，60/40 分给老大/对象
const dinner: MealEntry = {
  id: 'meal-dinner-1',
  date: '2026-12-25',
  mealType: 'dinner',
  source: 'manual',
  createdAt: 100,
  shareMode: 'ratio',
  lines: [
    { foodId: 'rice', grams: 150 },
    { foodId: 'chicken_breast', grams: 120 },
  ],
  allocations: [
    { memberId: 'me', ratio: 0.6 },
    { memberId: 'partner', ratio: 0.4 },
  ],
};

// 老大单独吃的早餐：水煮蛋 100g
const soloBreakfast: MealEntry = {
  id: 'meal-bf-1',
  date: '2026-12-25',
  mealType: 'breakfast',
  source: 'manual',
  createdAt: 50,
  shareMode: 'solo',
  lines: [{ foodId: 'egg', grams: 100 }],
  allocations: [{ memberId: 'me' }],
};

describe('共餐比例分摊：各自看到的热量与克重', () => {
  it('60/40 分摊后老大拿到 60% 的整桌热量', () => {
    // 整桌 = 米饭 174 + 鸡胸 198 = 372 千卡
    expect(mealKcalForMember(dinner, 'me', lookup)).toBe(223); // 372 * 0.6 = 223.2
    expect(mealKcalForMember(dinner, 'partner', lookup)).toBe(149); // 372 * 0.4 = 148.8
  });

  it('克重摘要按各自比例折算（不是整桌克重）', () => {
    expect(lineSummaryForMember(dinner, 'me', lookup)).toBe('米饭（熟） 90g · 鸡胸肉（熟） 72g');
    expect(lineSummaryForMember(dinner, 'partner', lookup)).toBe('米饭（熟） 60g · 鸡胸肉（熟） 48g');
    expect(memberLineItems(dinner, 'me', lookup).map((i) => i.grams)).toEqual([90, 72]);
  });

  it('solo 餐只算给吃饭的那个人，另一个人为 0', () => {
    expect(mealKcalForMember(soloBreakfast, 'me', lookup)).toBe(155);
    expect(mealKcalForMember(soloBreakfast, 'partner', lookup)).toBe(0);
    expect(memberRatioOf(soloBreakfast, 'me')).toBe(1);
  });

  it('原始明细不折算比例，保持整桌克重', () => {
    expect(rawLineSummary(dinner, lookup)).toBe('米饭（熟） 150g · 鸡胸肉（熟） 120g');
  });
});

describe('共餐描述文案', () => {
  it('ratio 显示「共餐 · 你占 X%」，solo 显示「单独吃」', () => {
    expect(shareLabel(dinner, 'me')).toBe('共餐 · 你占 60%');
    expect(shareLabel(dinner, 'partner')).toBe('共餐 · 你占 40%');
    expect(shareLabel(soloBreakfast, 'me')).toBe('单独吃');
  });

  it('双人视角标题把两人占比都写清楚', () => {
    expect(twoPersonShareHeadline(dinner, DEFAULT_PROFILES)).toBe('老大 60% + 对象 40% 共餐');
    expect(twoPersonShareHeadline(soloBreakfast, DEFAULT_PROFILES)).toBe('老大 单独吃');
  });
});

describe('首页口径计算', () => {
  it('晚餐未记时按预留 600 千卡估算缺口，已记则直接用已吃', () => {
    const meals = [soloBreakfast];
    expect(hasDinnerLogged(meals, 'me', '2026-12-25')).toBe(false);
    expect(estimateDeficit(2400, 400, false)).toEqual({ kcal: 1400, note: '按晚餐预留 600 估算' });

    const withDinner = [...meals, dinner];
    expect(hasDinnerLogged(withDinner, 'me', '2026-12-25')).toBe(true);
    expect(estimateDeficit(2400, 400, true)).toEqual({ kcal: 2000, note: '按今日已吃估算' });
  });

  it('已用百分比 / 剩余热量 / 蛋白超量判定', () => {
    expect(usedPercent(1200, 2000)).toBe(60);
    expect(usedPercent(2000, 0)).toBe(0);
    expect(remainingKcal(2000, 1200)).toBe(800);
    expect(remainingKcal(2000, 2300)).toBe(-300);
    expect(isProteinOverWarn(150, 120)).toBe(true); // 150 > 120*1.2
    expect(isProteinOverWarn(140, 120)).toBe(false);
  });

  it('当日记录按餐次排序，且只取属于该成员的', () => {
    const meals = [dinner, soloBreakfast];
    expect(sortMeals(meals).map((m) => m.id)).toEqual(['meal-bf-1', 'meal-dinner-1']);
    expect(mealsForMember(meals, 'partner', '2026-12-25').map((m) => m.id)).toEqual(['meal-dinner-1']);
    expect(mealsForMember(meals, 'me', '2026-12-25').map((m) => m.id)).toEqual(['meal-bf-1', 'meal-dinner-1']);
  });
});
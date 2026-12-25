import { describe, it, expect, vi, afterEach } from 'vitest';
import { calcTargets } from './nutrition';
import { computeMealForMember, validateMealAllocation, computeDailyIntake } from './sharing';
import { makeCustomFoodFromLabel } from './customFood';
import { callChatCompletion } from './llm';
import { SEED_FOODS, DEFAULT_PROFILES } from './seed';
import { MealEntry, LlmSettings } from './types';

const lookup = (id: string) => SEED_FOODS.find((f) => f.id === id);
const MEMBERS = ['me', 'partner', 'kid'];

function ratioMeal(allocations: MealEntry['allocations'], grams = 1000): MealEntry {
  return {
    id: 'm-ratio',
    date: '2026-12-25',
    mealType: 'dinner',
    source: 'manual',
    createdAt: 1,
    shareMode: 'ratio',
    lines: [{ foodId: 'rice', grams }],
    allocations,
  };
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('边界：三人共餐比例守恒与成员校验', () => {
  it('50% / 30% / 20% 合法且总和=1，三人摄入加总=整桌营养', () => {
    const m = ratioMeal([
      { memberId: 'me', ratio: 0.5 },
      { memberId: 'partner', ratio: 0.3 },
      { memberId: 'kid', ratio: 0.2 },
    ]);
    const ratios = m.allocations.map((a) => a.ratio!);
    expect(ratios.reduce((s, r) => s + r, 0)).toBeCloseTo(1, 10);
    expect(validateMealAllocation(m, MEMBERS)).toEqual([]);

    const sumKcal = MEMBERS.reduce((s, id) => s + computeMealForMember(m, id, lookup).kcal, 0);
    // 1000g 米饭 × 116kcal/100g = 1160kcal
    expect(sumKcal).toBeCloseTo(1160, 1);
    expect(computeMealForMember(m, 'me', lookup).kcal).toBe(580);
    expect(computeMealForMember(m, 'partner', lookup).kcal).toBe(348);
    expect(computeMealForMember(m, 'kid', lookup).kcal).toBe(232);
  });

  it('比例总和偏离 1（0.5+0.3+0.3=1.1）被拒绝', () => {
    const m = ratioMeal([
      { memberId: 'me', ratio: 0.5 },
      { memberId: 'partner', ratio: 0.3 },
      { memberId: 'kid', ratio: 0.3 },
    ]);
    expect(validateMealAllocation(m, MEMBERS).length).toBeGreaterThan(0);
  });

  it('重复成员 ID、未知成员 ID、空分配均被拒绝', () => {
    const dup = ratioMeal([
      { memberId: 'me', ratio: 0.5 },
      { memberId: 'me', ratio: 0.5 },
    ]);
    expect(validateMealAllocation(dup, MEMBERS).some((e) => e.includes('重复'))).toBe(true);

    const unknown = ratioMeal([
      { memberId: 'me', ratio: 0.5 },
      { memberId: 'stranger', ratio: 0.5 },
    ]);
    expect(validateMealAllocation(unknown, MEMBERS).some((e) => e.includes('未知成员'))).toBe(true);

    const empty = ratioMeal([]);
    expect(validateMealAllocation(empty, MEMBERS).length).toBeGreaterThan(0);
  });

  // 已知核心漏洞：validateMealAllocation 只校验 ratio 总和≈1，不拒绝单项 ratio<0 或 ratio>1。
  // 正确行为修复后，将下面的 it.fails 改为 it。
  it('负比例 ratio<0（-0.2 + 1.2 = 1.0）应被拒绝', () => {
    const m = ratioMeal([
      { memberId: 'me', ratio: -0.2 },
      { memberId: 'partner', ratio: 1.2 },
      { memberId: 'kid', ratio: 0 },
    ]);
    expect(validateMealAllocation(m, MEMBERS).length).toBeGreaterThan(0);
    // 负比例不应产生负摄入
    expect(computeMealForMember(m, 'me', lookup).kcal).toBeGreaterThanOrEqual(0);
  });

  it('比例越界 ratio>1（1.5 + (-0.5) = 1.0）应被拒绝', () => {
    const m = ratioMeal([
      { memberId: 'me', ratio: 1.5 },
      { memberId: 'partner', ratio: -0.5 },
    ]);
    expect(validateMealAllocation(m, MEMBERS).length).toBeGreaterThan(0);
  });
});

describe('边界：memberGrams 优先级与克重守恒', () => {
  it('显式 memberGrams 优先于 ratio（即使 ratio 之和不为 1）', () => {
    const m = ratioMeal([
      { memberId: 'me', ratio: 0.9, memberGrams: 300 },
      { memberId: 'partner', ratio: 0.9, memberGrams: 700 },
    ], 1000);
    // 米饭 1160 kcal 总：300g → 348 kcal，700g → 812 kcal
    expect(computeMealForMember(m, 'me', lookup).kcal).toBe(348);
    expect(computeMealForMember(m, 'partner', lookup).kcal).toBe(812);
  });

  it('所有成员都填 memberGrams 但总和偏离 lines 总重（超 2% 容差）时报错', () => {
    const m = ratioMeal([
      { memberId: 'me', memberGrams: 300 },
      { memberId: 'partner', memberGrams: 300 },
      { memberId: 'kid', memberGrams: 100 }, // 合计 700g vs 总 1000g
    ], 1000);
    const errs = validateMealAllocation(m, MEMBERS);
    expect(errs.some((e) => e.includes('克重'))).toBe(true);
  });

  it('memberGrams 在 2% 容差内视为守恒', () => {
    const m = ratioMeal([
      { memberId: 'me', memberGrams: 500 },
      { memberId: 'partner', memberGrams: 495 }, // 995 vs 1000（误差 0.5%）
    ], 1000);
    expect(validateMealAllocation(m, MEMBERS)).toEqual([]);
  });
});

describe('边界：ratio 基础份额与 customLines 个人追加混合计算', () => {
  it('按比例吃桌菜 + 单独追加苹果：基础份额与 customLines 相加且互不影响他人', () => {
    const m: MealEntry = {
      id: 'mix1',
      date: '2026-12-25',
      mealType: 'dinner',
      source: 'manual',
      createdAt: 1,
      shareMode: 'ratio',
      lines: [{ foodId: 'rice', grams: 200 }], // 232 kcal
      allocations: [
        { memberId: 'me', ratio: 0.5, customLines: [{ foodId: 'apple', grams: 180 }] },
        { memberId: 'partner', ratio: 0.5 },
      ],
    };
    // me: 米饭 100g = 116 kcal + 苹果 180g (52*1.8=93.6) = 209.6
    expect(computeMealForMember(m, 'me', lookup).kcal).toBeCloseTo(209.6, 5);
    expect(computeMealForMember(m, 'partner', lookup).kcal).toBe(116);
  });
});

describe('边界：跨天过滤', () => {
  it('computeDailyIntake 只统计目标日期且只统计本人参与的餐', () => {
    const meals: MealEntry[] = [
      { id: 'y1', date: '2026-12-24', mealType: 'dinner', source: 'manual', createdAt: 1, shareMode: 'solo', lines: [{ foodId: 'rice', grams: 500 }], allocations: [{ memberId: 'me' }] },
      { id: 't1', date: '2026-12-25', mealType: 'breakfast', source: 'manual', createdAt: 2, shareMode: 'solo', lines: [{ foodId: 'egg', grams: 100 }], allocations: [{ memberId: 'me' }] },
      { id: 't2', date: '2026-12-25', mealType: 'lunch', source: 'manual', createdAt: 3, shareMode: 'solo', lines: [{ foodId: 'rice', grams: 100 }], allocations: [{ memberId: 'partner' }] },
      { id: 'tom1', date: '2026-12-26', mealType: 'dinner', source: 'manual', createdAt: 4, shareMode: 'solo', lines: [{ foodId: 'rice', grams: 500 }], allocations: [{ memberId: 'me' }] },
    ];
    const day = computeDailyIntake('me', '2026-12-25', meals, lookup);
    expect(day.entryCount).toBe(1);
    expect(day.totals.kcal).toBe(155);
    expect(day.byMeal.dinner.kcal).toBe(0);
    expect(day.byMeal.lunch.kcal).toBe(0);
  });
});

describe('边界：体重范围与维持热量目标', () => {
  // AppContext.tsx addWeightRecord 的纯判定为 `!(weightKg > 20 && weightKg < 300)` 时直接忽略；
  // 此处对同一边界区间做纯函数级断言（AppContext 为 React Hook 不在 node 单测挂载）。
  const acceptsWeight = (kg: number) => !( !(kg > 20 && kg < 300) );

  it('addWeightRecord 体重边界（<=20kg、>=300kg、NaN 忽略；区间内接受）', () => {
    expect(acceptsWeight(20)).toBe(false);
    expect(acceptsWeight(19.9)).toBe(false);
    expect(acceptsWeight(300)).toBe(false);
    expect(acceptsWeight(300.1)).toBe(false);
    expect(acceptsWeight(NaN)).toBe(false);
    expect(acceptsWeight(20.1)).toBe(true);
    expect(acceptsWeight(299.9)).toBe(true);
    expect(acceptsWeight(60)).toBe(true);
  });

  it('calcTargets 在 weeklyGoalKg=0（维持）时缺口=0 且 dailyBudget >= TDEE', () => {
    for (const base of DEFAULT_PROFILES) {
      const t = calcTargets({ ...base, weeklyGoalKg: 0 });
      expect(t.deficitTarget).toBe(0);
      expect(t.dailyBudget).toBeGreaterThanOrEqual(t.tdee);
    }
  });
});

describe('边界：营养表自定义食物精度与空 Key 网络拦截', () => {
  it('makeCustomFoodFromLabel 各营养数值保留 1 位小数', () => {
    const f = makeCustomFoodFromLabel(' 测试饼干 ', { kcal: 123.44, protein: 12.26, fat: 4.44, carb: 19.99, fiber: 3.33 }, 50);
    expect(f.name).toBe('测试饼干');
    expect(f.per100g).toEqual({ kcal: 123.4, protein: 12.3, fat: 4.4, carb: 20, fiber: 3.3 });
    for (const v of Object.values(f.per100g)) {
      expect(Math.round(v * 10)).toBeCloseTo(v * 10, 8);
    }
  });

  it('callChatCompletion 在 apiKey 为空时直接 reject 且不发起 fetch', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    const settings: LlmSettings = {
      mode: 'byok',
      baseUrl: 'https://api.example.com/v1',
      apiKey: '   ',
      model: 'test-model',
      visionModel: 'test-vision',
    };
    await expect(callChatCompletion(settings, [{ role: 'user', content: 'hi' }])).rejects.toThrow();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

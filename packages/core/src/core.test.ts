import { describe, it, expect } from 'vitest';
import { calcTargets, calcMifflinBmr } from './nutrition';
import { computeMealForMember, validateMealAllocation, computeDailyIntake } from './sharing';
import { DEFAULT_PROFILES, SEED_FOODS } from './seed';
import { MealEntry } from './types';
import { matchFoodIdByName, extractJson } from './llm';

const lookup = (id: string) => SEED_FOODS.find((f) => f.id === id);

describe('nutrition engine', () => {
  it('BMR matches Mifflin-St Jeor (male 86.4/178/32 = 1822)', () => {
    expect(calcMifflinBmr(DEFAULT_PROFILES[0])).toBe(1822);
  });
  it('targets produce positive macros and safe daily budget >= 1500 for male', () => {
    const t = calcTargets(DEFAULT_PROFILES[0]);
    expect(t.dailyBudget).toBeGreaterThanOrEqual(1500);
    expect(t.macrosTarget.protein).toBe(120); // 75 * 1.6
    expect(t.macrosTarget.carb).toBeGreaterThan(0);
  });
  it('female floor is 1200', () => {
    const p = { ...DEFAULT_PROFILES[1], weeklyGoalKg: 3 };
    const t = calcTargets(p);
    expect(t.dailyBudget).toBeGreaterThanOrEqual(1200);
  });
});

describe('multi-person sharing', () => {
  it('solo breakfast only counts for the person who ate it', () => {
    const m: MealEntry = {
      id: 'b1', date: '2026-12-25', mealType: 'breakfast', source: 'manual', createdAt: 1,
      shareMode: 'solo',
      lines: [{ foodId: 'egg', grams: 100 }],
      allocations: [{ memberId: 'me' }],
    };
    expect(computeMealForMember(m, 'me', lookup).kcal).toBe(155);
    expect(computeMealForMember(m, 'partner', lookup).kcal).toBe(0);
  });

  it('shared dinner split 60/40 allocates exact ratio and sums to 100%', () => {
    const m: MealEntry = {
      id: 'd1', date: '2026-12-25', mealType: 'dinner', source: 'voice', createdAt: 2,
      shareMode: 'ratio',
      lines: [{ foodId: 'rice', grams: 500 }, { foodId: 'chicken_breast', grams: 400 }],
      allocations: [{ memberId: 'me', ratio: 0.6 }, { memberId: 'partner', ratio: 0.4 }],
    };
    const me = computeMealForMember(m, 'me', lookup);
    const her = computeMealForMember(m, 'partner', lookup);
    // 500g 熟饭 116/100 = 580 kcal；400g 鸡胸 165*4 = 660 kcal；合计 1240
    expect(me.kcal + her.kcal).toBeCloseTo(1240, 5);
    expect(me.kcal / 1240).toBeCloseTo(0.6, 4);
    expect(validateMealAllocation(m, ['me', 'partner'])).toEqual([]);
  });

  it('invalid ratio sum != 100% is rejected loudly', () => {
    const errs = validateMealAllocation(
      { shareMode: 'ratio', lines: [{ foodId: 'rice', grams: 100 }], allocations: [{ memberId: 'me', ratio: 0.6 }, { memberId: 'partner', ratio: 0.5 }] },
      ['me', 'partner']
    );
    expect(errs.length).toBe(1);
  });

  it('solo breakfast + shared 60/40 dinner roll up per person daily totals', () => {
    const meals: MealEntry[] = [
      { id: 'b', date: '2026-12-25', mealType: 'breakfast', source: 'manual', createdAt: 1, shareMode: 'solo', lines: [{ foodId: 'egg', grams: 50 }], allocations: [{ memberId: 'me' }] },
      { id: 'd', date: '2026-12-25', mealType: 'dinner', source: 'manual', createdAt: 2, shareMode: 'ratio', lines: [{ foodId: 'rice', grams: 1000 }], allocations: [{ memberId: 'me', ratio: 0.6 }, { memberId: 'partner', ratio: 0.4 }] },
    ];
    const myDay = computeDailyIntake('me', '2026-12-25', meals, lookup);
    const herDay = computeDailyIntake('partner', '2026-12-25', meals, lookup);
    expect(myDay.totals.kcal).toBe(77.5 + 696);
    expect(herDay.totals.kcal).toBe(464);
  });
});

describe('llm helpers', () => {
  it('extractJson parses fenced markdown json', () => {
    expect(extractJson<{ a: number }>('```json\n{"a":1}\n```').a).toBe(1);
  });
  it('matchFoodIdByName matches cooked annotations', () => {
    expect(matchFoodIdByName('鸡胸肉', SEED_FOODS)).toBe('chicken_breast');
    expect(matchFoodIdByName('米饭', SEED_FOODS)).toBe('rice');
  });
});

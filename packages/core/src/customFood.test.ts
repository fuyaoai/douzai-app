import { describe, it, expect } from 'vitest';
import { makeCustomFoodFromLabel, resolveDraftToFood } from './customFood';
import { SEED_FOODS } from './seed';
describe('customFood', () => {
  it('builds custom food from label per100g and resolves aliases', () => {
    const f = makeCustomFoodFromLabel('燕麦奶', { kcal: 47, protein: 1, fat: 1.5, carb: 7, fiber: 0.8 }, 200);
    expect(f.per100g.kcal).toBe(47);
    expect(f.defaultGrams).toBe(200);
    expect(resolveDraftToFood('鸡胸肉（熟）', SEED_FOODS)?.id).toBe('chicken_breast');
    expect(resolveDraftToFood('燕麦奶', [f])?.id).toBe(f.id);
  });
});

import { Profile, PersonalTargets, MacroSet } from './types';

const round = (n: number, d = 0) => {
  const k = Math.pow(10, d);
  return Math.round(n * k) / k;
};

export function calcMifflinBmr(p: Pick<Profile, 'sex' | 'weightKg' | 'heightCm' | 'age'>): number {
  const base = 10 * p.weightKg + 6.25 * p.heightCm - 5 * p.age;
  return Math.round(base + (p.sex === 'male' ? 5 : -161));
}

export function calcTargets(profile: Profile): PersonalTargets {
  const bmr = calcMifflinBmr(profile);
  const tdee = Math.round(bmr * profile.activityFactor);
  const weekly = Math.max(0, profile.weeklyGoalKg);
  // 每周减 1kg ≈ 7700 kcal 缺口
  let deficitTarget = Math.round((weekly * 7700) / 7);
  // 安全上限：目标缺口不超过 TDEE 的 25% 且不超过 1000 kcal
  deficitTarget = Math.min(deficitTarget, Math.round(tdee * 0.25), 1000);

  const minSafeBudget = profile.sex === 'male' ? 1500 : 1200;
  const floorBudget = Math.max(minSafeBudget, Math.round(bmr - 250)); // 温和下限保护

  let dailyBudget = Math.round(tdee - deficitTarget);
  // 若预算低于安全底线，抬高预算并收缩缺口（维持热量不为负缺口/过量）
  if (dailyBudget < floorBudget) dailyBudget = floorBudget;

  const proteinTarget = Math.round(profile.targetWeightKg * (profile.proteinPerKg || 1.6));
  const fatTarget = Math.round((dailyBudget * 0.25) / 9);
  const fiberTarget = Math.max(20, Math.round((dailyBudget / 1000) * 12));
  const carbKcal = Math.max(0, dailyBudget - proteinTarget * 4 - fatTarget * 9);
  const carbTarget = Math.round(carbKcal / 4);

  return {
    bmr,
    tdee,
    deficitTarget: Math.max(0, tdee - dailyBudget),
    dailyBudget,
    macrosTarget: { kcal: dailyBudget, protein: proteinTarget, fat: fatTarget, carb: carbTarget, fiber: fiberTarget },
    proteinUpperWarn: round(profile.targetWeightKg * 2.0, 0),
  };
}

export function scaleMacro(per100g: MacroSet, grams: number): MacroSet {
  const k = grams / 100;
  return {
    kcal: Math.round(per100g.kcal * k * 10) / 10,
    protein: Math.round(per100g.protein * k * 10) / 10,
    fat: Math.round(per100g.fat * k * 10) / 10,
    carb: Math.round(per100g.carb * k * 10) / 10,
    fiber: Math.round(per100g.fiber * k * 10) / 10,
  };
}

export function addMacros(list: MacroSet[]): MacroSet {
  return list.reduce(
    (a, b) => ({
      kcal: round(a.kcal + b.kcal, 1),
      protein: round(a.protein + b.protein, 1),
      fat: round(a.fat + b.fat, 1),
      carb: round(a.carb + b.carb, 1),
      fiber: round(a.fiber + b.fiber, 1),
    }),
    { kcal: 0, protein: 0, fat: 0, carb: 0, fiber: 0 }
  );
}

export function calcDeficitToday(tdee: number, eatenKcal: number, remainingDayMealsPlannedKcal = 0): number {
  return Math.round(tdee - (eatenKcal + remainingDayMealsPlannedKcal));
}

import { describe, it, expect } from 'vitest';
import {
  DEFAULT_PROFILES, SEED_FOODS, calcTargets, computeDailyIntake, DEFAULT_DINNER_RATIO,
  type MealEntry, type IngredientLine,
} from '@douzai/core';
import { buildCoachSystemPrompt, localRuleReply, type CoachContextInput, type CoachDailySnapshot, type CoachMascotMeta } from './coachContext';

const PEA_META: CoachMascotMeta = { species: '豌豆', name: '小青', tags: ['清新', '轻快', '爱运动'], persona: '轻快有活力的运动搭子，喜欢提醒你饭后散步、做点轻松拉伸，让减脂不那么沉重。', catch: '吃完去溜达 20 分钟吧，不用猛练，动了就赚。' };

const lookup = (id: string) => SEED_FOODS.find((f) => f.id === id);
const DATE = '2026-12-25';

function makeInput(meals: MealEntry[] = [], activeMemberId = 'me'): CoachContextInput {
  const dailyByMember: Record<string, CoachDailySnapshot> = {};
  DEFAULT_PROFILES.forEach((p) => {
    dailyByMember[p.id] = {
      intake: computeDailyIntake(p.id, DATE, meals, lookup),
      targets: calcTargets(p),
    };
  });
  return {
    profiles: DEFAULT_PROFILES,
    dailyByMember,
    meals,
    allFoods: SEED_FOODS,
    activeMemberId,
    viewingAll: false,
    mascot: PEA_META,
    date: DATE,
  };
}

const sharedMeal: MealEntry = {
  id: 'meal-test-1',
  date: DATE,
  mealType: 'dinner',
  source: 'voice',
  createdAt: 1,
  shareMode: 'ratio',
  lines: [
    { foodId: 'chicken_breast', grams: 400 },
    { foodId: 'rice', grams: 300 },
    { foodId: 'spinach', grams: 300 },
  ] as IngredientLine[],
  allocations: DEFAULT_PROFILES.map((p) => ({ memberId: p.id, ratio: DEFAULT_DINNER_RATIO[p.id] })),
};

describe('coachContext 真实数据上下文', () => {
  it('prompt 包含每位成员的身高、体重、目标体重、BMR、TDEE、每日预算与目标宏量', () => {
    const prompt = buildCoachSystemPrompt(makeInput([sharedMeal]));
    DEFAULT_PROFILES.forEach((p) => {
      const t = calcTargets(p);
      expect(prompt).toContain(`身高 ${p.heightCm}cm`);
      expect(prompt).toContain(`体重 ${p.weightKg}kg`);
      expect(prompt).toContain(`目标体重 ${p.targetWeightKg}kg`);
      expect(prompt).toContain(`BMR ${t.bmr} 千卡`);
      expect(prompt).toContain(`TDEE ${t.tdee} 千卡`);
      expect(prompt).toContain(`每日热量预算 ${t.dailyBudget} 千卡`);
      expect(prompt).toContain(`目标宏量：热量 ${t.macrosTarget.kcal} 千卡、蛋白 ${t.macrosTarget.protein}g`);
    });
    expect(prompt).toContain('只基于上面给出的真实用户数据分析，不要编造不存在的数据');
    expect(prompt).toContain('引用热量营养数字必须照抄上面的精确数值');
  });

  it('prompt 包含当天已吃总热量、剩余可吃、蛋白/脂肪/碳水/纤维克数和每餐食物名与克重', () => {
    const input = makeInput([sharedMeal]);
    const prompt = buildCoachSystemPrompt(input);
    const me = input.dailyByMember.me;
    expect(prompt).toContain(`今日已吃：共 ${me.intake.totals.kcal} 千卡`);
    expect(prompt).toContain(`蛋白 ${me.intake.totals.protein}g`);
    expect(prompt).toContain(`剩余可吃：${me.targets.dailyBudget - me.intake.totals.kcal} 千卡`);
    expect(prompt).toContain('鸡胸肉（熟） 400g');
    expect(prompt).toContain('米饭（熟） 300g');
    expect(prompt).toContain('菠菜（熟） 300g');
    expect(prompt).toContain('60% 分给该成员');
    expect(prompt).toContain('40% 分给该成员');
  });

  it('prompt 包含当前搭子的名字、人设和标签', () => {
    const input = makeInput([sharedMeal]);
    const prompt = buildCoachSystemPrompt(input);
    expect(prompt).toContain('豌豆 · 小青');
    expect(prompt).toContain('轻快有活力的运动搭子');
    expect(prompt).toContain('清新 / 轻快 / 爱运动');
  });

  it('离线规则回答带真实剩余热量数字与蛋白差额', () => {
    const input = makeInput([sharedMeal]);
    const me = input.dailyByMember.me;
    const reply = localRuleReply(input, '我今天还能吃多少？');
    expect(reply).toContain('未接入大模型，先用本地账本回答');
    expect(reply).toContain(`已吃 ${me.intake.totals.kcal} 千卡`);
    expect(reply).toContain(`预算 ${me.targets.dailyBudget} 千卡`);
    expect(reply).toContain(`还能吃 ${me.targets.dailyBudget - me.intake.totals.kcal} 千卡`);
    expect(reply).toContain('蛋白');
    expect(reply).toContain('AI 接口设置');
  });

  it('空饮食记录时不出现 NaN，剩余热量等于预算', () => {
    const input = makeInput([]);
    const prompt = buildCoachSystemPrompt(input);
    const reply = localRuleReply(input, '我今天还能吃多少？');
    expect(prompt).not.toContain('NaN');
    expect(reply).not.toContain('NaN');
    expect(prompt).toContain('今日没有任何饮食记录');
    expect(reply).toContain(`还能吃 ${input.dailyByMember.me.targets.dailyBudget} 千卡`);
  });

  it('双人对比视角下离线回答同时给出两位成员的真实数字', () => {
    const input = makeInput([sharedMeal]);
    input.viewingAll = true;
    const reply = localRuleReply(input, '帮我看看我俩今天的饮食');
    expect(reply).toContain('老大今天已吃');
    expect(reply).toContain('对象今天已吃');
    expect(reply).not.toContain('NaN');
  });
});

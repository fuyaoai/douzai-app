// 搭子对话的数据上下文与离线规则兜底（纯 TS，不依赖 React）
import { FoodItem, MealEntry, MealType, Profile, calcTargets } from '@douzai/core';

export interface CoachMascotMeta {
  species: string;
  name: string;
  tags: string[];
  persona: string;
  catch: string;
}

export interface CoachDailySnapshot {
  intake: {
    totals: { kcal: number; protein: number; fat: number; carb: number; fiber: number };
    byMeal?: Record<MealType, { kcal: number; protein: number; fat: number; carb: number; fiber: number }>;
    entryCount: number;
  };
  targets: {
    bmr: number;
    tdee: number;
    deficitTarget: number;
    dailyBudget: number;
    macrosTarget: { kcal: number; protein: number; fat: number; carb: number; fiber: number };
    proteinUpperWarn: number;
  };
}

export interface CoachContextInput {
  profiles: Profile[];
  dailyByMember: Record<string, CoachDailySnapshot>;
  meals: MealEntry[];
  allFoods: FoodItem[];
  activeMemberId: string;
  viewingAll: boolean;
  mascot: CoachMascotMeta;
  date: string;
}

const MEAL_NAMES: Record<MealType, string> = {
  breakfast: '早餐', lunch: '午餐', dinner: '晚餐', snack: '加餐',
};

/** 把 1 位小数以内的数字格式化，避免 NaN / Infinity 进入 prompt 或气泡 */
export function num(n: number | undefined, digits = 1): string {
  if (typeof n !== 'number' || !Number.isFinite(n)) return '0';
  return digits === 0 ? String(Math.round(n)) : String(Math.round(n * 10) / 10);
}

function safeSnapshot(profile: Profile, dailyByMember: Record<string, CoachDailySnapshot>): CoachDailySnapshot {
  const snap = dailyByMember[profile.id];
  if (snap && snap.intake && snap.targets) return snap;
  const targets = calcTargets(profile);
  return {
    intake: {
      totals: { kcal: 0, protein: 0, fat: 0, carb: 0, fiber: 0 },
      byMeal: { breakfast: { kcal: 0, protein: 0, fat: 0, carb: 0, fiber: 0 }, lunch: { kcal: 0, protein: 0, fat: 0, carb: 0, fiber: 0 }, dinner: { kcal: 0, protein: 0, fat: 0, carb: 0, fiber: 0 }, snack: { kcal: 0, protein: 0, fat: 0, carb: 0, fiber: 0 } },
      entryCount: 0,
    },
    targets,
  };
}

function ratioFor(meal: MealEntry, memberId: string): number {
  const alloc = meal.allocations.find((a) => a.memberId === memberId);
  if (!alloc) return 0;
  if (meal.shareMode === 'ratio') return Number.isFinite(alloc.ratio) ? (alloc.ratio as number) : 0;
  return 1;
}

/** 生成一条餐食明细：包含每餐具体食物和克重，以及按分账比例折算到该成员的份量 */
export function describeMealDetail(meal: MealEntry, memberId: string, foodLookup: (id: string) => FoodItem | undefined): string {
  const ratio = ratioFor(meal, memberId);
  const parts = meal.lines.map((l) => {
    const food = foodLookup(l.foodId);
    const name = food ? food.name : (l.customName || '未入库食物');
    const ownGrams = Math.round(l.grams * ratio);
    return ratio < 1 && ratio > 0 ? `${name} ${num(l.grams, 0)}g（${memberId} 分到约 ${ownGrams}g）` : `${name} ${num(l.grams, 0)}g`;
  });
  const pct = meal.shareMode === 'ratio' ? `，${Math.round(ratio * 100)}% 分给该成员` : '';
  return `${MEAL_NAMES[meal.mealType] || meal.mealType}（${meal.source}）：${parts.join('、') || '无食材明细'}${pct}`;
}

/**
 * 拼装喂给大模型的 system prompt：只使用传入的真实身体与饮食数据，
 * 每位成员都列全身高/体重/目标体重/BMR/TDEE/每日热量预算/目标宏量/今日已吃/剩余/三大营养素与纤维/每餐食物和克重。
 */
export function buildCoachSystemPrompt(input: CoachContextInput): string {
  const meta = input.mascot;
  const lookup = (id: string) => input.allFoods.find((f) => f.id === id);
  const todayMeals = input.meals.filter((m) => m.date === input.date);
  const focus = input.viewingAll
    ? '当前为双人对比视角，回答要同时照顾两位成员'
    : `当前重点关注成员：${input.profiles.find((p) => p.id === input.activeMemberId)?.name || input.activeMemberId}`;

  const lines: string[] = [
    `你是豆仔 App 里用户的 AI 搭子「${meta.species} · ${meta.name}」。`, 
    `人设：${meta.persona}`,
    `标签：${meta.tags.join(' / ')}。口头禅：${meta.catch}`,
    `今天日期：${input.date}。${focus}。`,
    '以下是从用户本机账本读取的真实身体与饮食数据（单位：身高 cm、体重 kg、热量千卡、营养素 g）：',
  ];

  input.profiles.forEach((p, idx) => {
    const { intake, targets } = safeSnapshot(p, input.dailyByMember);
    const t = targets.macrosTarget;
    const n = intake.totals;
    const remainingKcal = targets.dailyBudget - n.kcal;
    const proteinDiff = t.protein - n.protein;
    const fatDiff = t.fat - n.fat;
    const carbDiff = t.carb - n.carb;
    const fiberDiff = t.fiber - n.fiber;
    lines.push(
      [
        `【成员 ${idx + 1}：${p.name}（id=${p.id}，${p.sex === 'male' ? '男' : '女'}，${p.age} 岁）】`,
        `身体数据：身高 ${num(p.heightCm, 0)}cm，体重 ${num(p.weightKg)}kg，目标体重 ${num(p.targetWeightKg)}kg，活动系数 ${num(p.activityFactor, 3)}，每周目标变化 ${num(p.weeklyGoalKg)}kg。`,
        `代谢与预算：BMR ${num(targets.bmr, 0)} 千卡，TDEE ${num(targets.tdee, 0)} 千卡，计划缺口 ${num(targets.deficitTarget, 0)} 千卡，每日热量预算 ${num(targets.dailyBudget, 0)} 千卡；蛋白上限提醒线 ${num(targets.proteinUpperWarn, 0)}g。`,
        `目标宏量：热量 ${num(t.kcal, 0)} 千卡、蛋白 ${num(t.protein, 0)}g、脂肪 ${num(t.fat, 0)}g、碳水 ${num(t.carb, 0)}g、纤维 ${num(t.fiber, 0)}g。`,
        `今日已吃：共 ${num(n.kcal)} 千卡，蛋白 ${num(n.protein)}g、脂肪 ${num(n.fat)}g、碳水 ${num(n.carb)}g、纤维 ${num(n.fiber)}g（今日 ${intake.entryCount} 条饮食记录）。`,
        `剩余可吃：${num(remainingKcal)} 千卡；蛋白${proteinDiff >= 0 ? '还差' : '已超'} ${num(Math.abs(proteinDiff), 0)}g，脂肪${fatDiff >= 0 ? '还差' : '已超'} ${num(Math.abs(fatDiff), 0)}g，碳水${carbDiff >= 0 ? '还差' : '已超'} ${num(Math.abs(carbDiff), 0)}g，纤维${fiberDiff >= 0 ? '还差' : '已超'} ${num(Math.abs(fiberDiff), 0)}g。`,
      ].join('\n')
    );
  });

  lines.push(`今日饮食明细（共 ${todayMeals.length} 条，按成员列出各餐吃了什么食物和克重）：`);
  if (!todayMeals.length) {
    lines.push('（今日没有任何饮食记录）');
  } else {
    input.profiles.forEach((p) => {
      const own = todayMeals.filter((m) => m.allocations.some((a) => a.memberId === p.id));
      lines.push(`${p.name}：${own.length ? own.map((m) => describeMealDetail(m, p.id, lookup)).join('；') : '今天暂无记录'}`);
    });
  }

  lines.push(
    '指令：\n' +
    '1. 只基于上面给出的真实用户数据分析，不要编造不存在的数据；\n' +
    '2. 引用热量营养数字必须照抄上面的精确数值（不要自己重算新数字）；\n' +
    '3. 用你的人设口吻说人话、简短直接（120字内优先），先给结论再给建议；\n' +
    '4. 若用户问「能不能吃/怎么吃」，给出具体食物和克重建议，绝不建议极端节食或羞辱用户。'
  );
  return lines.join('\n');
}

/** 未配置大模型 Key 时的本地账本回答：直接引用真实数字，不编造 */
export function localRuleReply(input: CoachContextInput, question = ''): string {
  const focus = input.viewingAll
    ? input.profiles
    : [input.profiles.find((p) => p.id === input.activeMemberId) || input.profiles[0]];
  const q = question.trim();

  if (input.viewingAll && input.profiles.length >= 2) {
    const summaries = input.profiles.map((p) => {
      const s = safeSnapshot(p, input.dailyByMember);
      const rem = s.targets.dailyBudget - s.intake.totals.kcal;
      const pDiff = s.targets.macrosTarget.protein - s.intake.totals.protein;
      return `${p.name}今天已吃 ${num(s.intake.totals.kcal)} 千卡，预算 ${num(s.targets.dailyBudget, 0)} 千卡，还能吃 ${num(rem)} 千卡，蛋白${pDiff >= 0 ? '还差' : '已超'} ${num(Math.abs(pDiff), 0)}g`;
    });
    return `未接入大模型，先用本地账本回答：${summaries.join('；')}。去「我的 → AI 接口设置」填上 API Key 就能让我用你自己的大模型聊更多啦。`;
  }

  const p = focus[0];
  if (!p) return '还没有成员身体数据，去「我的 → 身体档案」填一下再来问我吧。';
  const s = safeSnapshot(p, input.dailyByMember);
  const eaten = s.intake.totals;
  const t = s.targets.macrosTarget;
  const remaining = s.targets.dailyBudget - eaten.kcal;
  const proteinDiff = t.protein - eaten.protein;
  const header = '未接入大模型，先用本地账本回答：';
  const tail = '去「我的 → AI 接口设置」填上 API Key 就能让我用你自己的大模型聊更多啦。';

  const fact = `${p.name}今天已吃 ${num(eaten.kcal)} 千卡，预算 ${num(s.targets.dailyBudget, 0)} 千卡，还能吃 ${num(remaining)} 千卡，蛋白${proteinDiff >= 0 ? '还差' : '已超'} ${num(Math.abs(proteinDiff), 0)}g`;

  if (/蛋白|蛋白质/.test(q)) {
    return `${header}${fact}（蛋白目标 ${num(t.protein, 0)}g，已吃 ${num(eaten.protein, 0)}g；脂肪 ${num(eaten.fat, 0)}/${num(t.fat, 0)}g，碳水 ${num(eaten.carb, 0)}/${num(t.carb, 0)}g，纤维 ${num(eaten.fiber, 0)}/${num(t.fiber, 0)}g）。${tail}`;
  }
  if (/俩人|双人|一起|对象|两个/.test(q)) {
    return `${header}${fact}；另一位${input.profiles.length > 1 ? (() => {
      const other = input.profiles.find((x) => x.id !== p.id)!;
      const os = safeSnapshot(other, input.dailyByMember);
      return `${other.name}已吃 ${num(os.intake.totals.kcal)} 千卡、预算 ${num(os.targets.dailyBudget, 0)} 千卡、还能吃 ${num(os.targets.dailyBudget - os.intake.totals.kcal)} 千卡`;
    })() : '暂无档案'}。${tail}`;
  }
  return `${header}${fact}（脂肪 ${num(eaten.fat, 0)}/${num(t.fat, 0)}g，碳水 ${num(eaten.carb, 0)}/${num(t.carb, 0)}g，纤维 ${num(eaten.fiber, 0)}/${num(t.fiber, 0)}g）。${tail}`;
}

import { FoodItem, Profile, LlmSettings } from './types';

export const DEFAULT_PROFILES: Profile[] = [
  {
    id: 'me',
    name: '老大',
    sex: 'male',
    age: 32,
    heightCm: 178,
    weightKg: 86.4,
    targetWeightKg: 75,
    activityFactor: 1.375,
    weeklyGoalKg: 0.46,
    proteinPerKg: 1.6,
  },
  {
    id: 'partner',
    name: '对象',
    sex: 'female',
    age: 30,
    heightCm: 162,
    weightKg: 56,
    targetWeightKg: 50,
    activityFactor: 1.375,
    weeklyGoalKg: 0.3,
    proteinPerKg: 1.6,
  },
];

export const DEFAULT_DINNER_RATIO: Record<string, number> = { me: 0.6, partner: 0.4 };

export const SEED_FOODS: FoodItem[] = [
  { id: 'rice', name: '米饭（熟）', category: '主食', defaultUnitType: 'piece', defaultGrams: 150, units: [{ label: '1 小碗', grams: 120 }, { label: '1 标准碗', grams: 150 }, { label: '1 大碗', grams: 220 }], per100g: { kcal: 116, protein: 2.6, fat: 0.3, carb: 25.9, fiber: 0.3 } },
  { id: 'wholegrain_rice', name: '杂粮饭（熟）', category: '主食', defaultUnitType: 'piece', defaultGrams: 150, units: [{ label: '半碗', grams: 75 }, { label: '1 碗', grams: 150 }], per100g: { kcal: 116, protein: 3.2, fat: 0.8, carb: 23, fiber: 1.8 } },
  { id: 'chicken_breast', name: '鸡胸肉（熟）', category: '肉类蛋白', defaultUnitType: 'piece', defaultGrams: 120, units: [{ label: '半块鸡胸', grams: 70 }, { label: '1 块手掌大', grams: 120 }, { label: '1 整块大鸡胸', grams: 180 }], per100g: { kcal: 165, protein: 30.8, fat: 3.3, carb: 0, fiber: 0 } },
  { id: 'lean_beef', name: '瘦牛肉（熟）', category: '肉类蛋白', defaultUnitType: 'weight', defaultGrams: 100, units: [{ label: '1 掌心大小', grams: 100 }, { label: '2 掌心', grams: 150 }], per100g: { kcal: 155, protein: 26, fat: 5, carb: 0, fiber: 0 } },
  { id: 'shrimp', name: '虾仁（熟）', category: '肉类蛋白', defaultUnitType: 'piece', defaultGrams: 100, units: [{ label: '10 只中等', grams: 80 }, { label: '15 只', grams: 120 }], per100g: { kcal: 99, protein: 20.9, fat: 1.1, carb: 0.2, fiber: 0 } },
  { id: 'spinach', name: '菠菜（熟）', category: '蔬菜', defaultUnitType: 'piece', defaultGrams: 150, units: [{ label: '1 小把', grams: 100 }, { label: '1 盘', grams: 200 }], per100g: { kcal: 28, protein: 2.8, fat: 0.4, carb: 3.8, fiber: 2.4 } },
  { id: 'broccoli', name: '西兰花（熟）', category: '蔬菜', defaultUnitType: 'weight', defaultGrams: 150, units: [{ label: '6-8 小朵', grams: 120 }, { label: '1 盘', grams: 200 }], per100g: { kcal: 35, protein: 2.4, fat: 0.4, carb: 7, fiber: 3.3 } },
  { id: 'corn', name: '甜玉米（煮）', category: '主食', defaultUnitType: 'piece', defaultGrams: 160, units: [{ label: '半个玉米棒', grams: 80 }, { label: '1 个中等可食部', grams: 160 }, { label: '1 个大玉米可食部', grams: 220 }], per100g: { kcal: 106, protein: 3.4, fat: 1.2, carb: 22.1, fiber: 2.9 } },
  { id: 'egg', name: '水煮蛋', category: '蛋奶豆', defaultUnitType: 'piece', defaultGrams: 50, units: [{ label: '1 个（去壳）', grams: 50 }, { label: '2 个', grams: 100 }], per100g: { kcal: 155, protein: 12.6, fat: 10.6, carb: 1.1, fiber: 0 } },
  { id: 'avocado', name: '牛油果', category: '水果', defaultUnitType: 'piece', defaultGrams: 75, units: [{ label: '半个', grams: 75 }, { label: '1 个（去核对皮）', grams: 150 }], per100g: { kcal: 160, protein: 2.7, fat: 14.7, carb: 9.3, fiber: 6.7 } },
  { id: 'salad', name: '混合蔬菜沙拉基底', category: '蔬菜', defaultUnitType: 'weight', defaultGrams: 200, units: [{ label: '1 小盒', grams: 150 }, { label: '1 大盆', grams: 250 }], per100g: { kcal: 20, protein: 1.1, fat: 0.2, carb: 4, fiber: 1.8 } },
  { id: 'quinoa', name: '藜麦（煮熟）', category: '主食', defaultUnitType: 'weight', defaultGrams: 60, units: [{ label: '一小把', grams: 60 }, { label: '1 碗', grams: 150 }], per100g: { kcal: 120, protein: 4.4, fat: 1.9, carb: 21.3, fiber: 2.8 } },
  { id: 'vinaigrette', name: '油醋汁', category: '油脂坚果', defaultUnitType: 'weight', defaultGrams: 15, units: [{ label: '半汤匙（7.5g）', grams: 7.5 }, { label: '1 汤匙', grams: 15 }, { label: '2 汤匙', grams: 30 }], per100g: { kcal: 320, protein: 0.2, fat: 33.3, carb: 6.7, fiber: 0 } },
  { id: 'cooking_oil', name: '炒菜油（大豆油/菜籽油）', category: '油脂坚果', defaultUnitType: 'weight', defaultGrams: 10, units: [{ label: '1 瓷勺（10g）', grams: 10 }, { label: '1.5 瓷勺', grams: 15 }, { label: '2 瓷勺', grams: 20 }], per100g: { kcal: 884, protein: 0, fat: 99.9, carb: 0, fiber: 0 } },
  { id: 'soy_milk', name: '无糖豆浆', category: '饮品', defaultUnitType: 'piece', defaultGrams: 300, units: [{ label: '1 盒（250ml）', grams: 250 }, { label: '1 杯（300ml）', grams: 300 }], per100g: { kcal: 31, protein: 3, fat: 1.6, carb: 1.2, fiber: 0.6 } },
  { id: 'milk', name: '纯牛奶', category: '饮品', defaultUnitType: 'piece', defaultGrams: 250, units: [{ label: '1 盒（250ml）', grams: 250 }], per100g: { kcal: 65, protein: 3.3, fat: 3.8, carb: 4.8, fiber: 0 } },
  { id: 'yogurt', name: '无糖酸奶', category: '蛋奶豆', defaultUnitType: 'piece', defaultGrams: 135, units: [{ label: '1 杯（135g）', grams: 135 }, { label: '1 大杯（200g）', grams: 200 }], per100g: { kcal: 63, protein: 4.5, fat: 3, carb: 5.3, fiber: 0 } },
  { id: 'bread', name: '全麦面包', category: '主食', defaultUnitType: 'piece', defaultGrams: 60, units: [{ label: '1 片（30g）', grams: 30 }, { label: '2 片（60g）', grams: 60 }], per100g: { kcal: 265, protein: 9, fat: 3.5, carb: 47, fiber: 5.8 } },
  { id: 'apple', name: '苹果', category: '水果', defaultUnitType: 'piece', defaultGrams: 180, units: [{ label: '1 个小苹果', grams: 130 }, { label: '1 个中等', grams: 180 }, { label: '1 个大苹果', grams: 230 }], per100g: { kcal: 52, protein: 0.3, fat: 0.2, carb: 13.8, fiber: 2.4 } },
  { id: 'almond', name: '原味杏仁', category: '油脂坚果', defaultUnitType: 'weight', defaultGrams: 15, units: [{ label: '一小把（10颗）', grams: 15 }], per100g: { kcal: 579, protein: 21, fat: 49, carb: 22, fiber: 12.5 } },
  ,{ id: 'pork_tenderloin', name: '猪里脊（熟）', category: '肉类蛋白', defaultUnitType: 'weight', defaultGrams: 100, units: [{ label: '1 掌心大小', grams: 100 }, { label: '2 块', grams: 120 }], per100g: { kcal: 155, protein: 26.5, fat: 5.3, carb: 0, fiber: 0 } }
  ,{ id: 'tomato', name: '番茄（西红柿）', category: '蔬菜', defaultUnitType: 'piece', defaultGrams: 150, units: [{ label: '1 个中等', grams: 150 }, { label: '1 个大番茄', grams: 220 }], per100g: { kcal: 18, protein: 0.9, fat: 0.2, carb: 3.9, fiber: 1.2 } }
  ,{ id: 'cucumber', name: '黄瓜', category: '蔬菜', defaultUnitType: 'piece', defaultGrams: 120, units: [{ label: '半根', grams: 100 }, { label: '1 根中等', grams: 150 }], per100g: { kcal: 15, protein: 0.7, fat: 0.1, carb: 3.6, fiber: 0.5 } }
  ,{ id: 'potato', name: '土豆（蒸/煮）', category: '主食', defaultUnitType: 'piece', defaultGrams: 120, units: [{ label: '半个', grams: 80 }, { label: '1 个拳头大', grams: 130 }], per100g: { kcal: 87, protein: 1.8, fat: 0.1, carb: 20.1, fiber: 1.6 } }
  ,{ id: 'sweet_potato', name: '红薯（烤/蒸）', category: '主食', defaultUnitType: 'piece', defaultGrams: 150, units: [{ label: '半个', grams: 100 }, { label: '1 个中等', grams: 180 }], per100g: { kcal: 94, protein: 1.6, fat: 0.2, carb: 21.7, fiber: 2.6 } }
  ,{ id: 'noodles', name: '面条（煮）', category: '主食', defaultUnitType: 'piece', defaultGrams: 200, units: [{ label: '小碗面', grams: 150 }, { label: '1 碗面', grams: 200 }, { label: '大碗面', grams: 300 }], per100g: { kcal: 110, protein: 3.8, fat: 0.6, carb: 22, fiber: 1 } }
  ,{ id: 'oatmeal', name: '燕麦片（干）', category: '主食', defaultUnitType: 'weight', defaultGrams: 40, units: [{ label: '3 勺（30g）', grams: 30 }, { label: '1 包（40g）', grams: 40 }, { label: '2 包（80g）', grams: 80 }], per100g: { kcal: 379, protein: 13.2, fat: 6.5, carb: 67.7, fiber: 10.1 } }
  ,{ id: 'tofu', name: '北豆腐', category: '蛋奶豆', defaultUnitType: 'piece', defaultGrams: 150, units: [{ label: '半盒（150g）', grams: 150 }, { label: '1 盒（300g）', grams: 300 }], per100g: { kcal: 116, protein: 11.8, fat: 6.5, carb: 2.4, fiber: 1 } }
  ,{ id: 'salmon', name: '三文鱼（熟）', category: '肉类蛋白', defaultUnitType: 'piece', defaultGrams: 120, units: [{ label: '1 块鱼排', grams: 120 }], per100g: { kcal: 206, protein: 22.1, fat: 12.4, carb: 0, fiber: 0 } }
  ,{ id: 'banana', name: '香蕉', category: '水果', defaultUnitType: 'piece', defaultGrams: 100, units: [{ label: '1 根（去皮）', grams: 100 }, { label: '大香蕉去皮', grams: 130 }], per100g: { kcal: 93, protein: 1.4, fat: 0.2, carb: 22, fiber: 1.2 } }
  ,{ id: 'orange', name: '橙子', category: '水果', defaultUnitType: 'piece', defaultGrams: 150, units: [{ label: '1 个中等（可食部）', grams: 150 }], per100g: { kcal: 48, protein: 0.8, fat: 0.1, carb: 11.8, fiber: 2.4 } }
  ,{ id: 'blueberry', name: '蓝莓', category: '水果', defaultUnitType: 'weight', defaultGrams: 100, units: [{ label: '1 小盒（125g）', grams: 125 }, { label: '半盒', grams: 60 }], per100g: { kcal: 57, protein: 0.7, fat: 0.3, carb: 14.5, fiber: 2.4 } }
  ,{ id: 'lettuce', name: '生菜', category: '蔬菜', defaultUnitType: 'weight', defaultGrams: 100, units: [{ label: '5-6 片叶', grams: 80 }, { label: '1 大把', grams: 150 }], per100g: { kcal: 15, protein: 1.4, fat: 0.2, carb: 2.9, fiber: 1.3 } }
  ,{ id: 'carrot', name: '胡萝卜', category: '蔬菜', defaultUnitType: 'piece', defaultGrams: 80, units: [{ label: '1 根中等', grams: 100 }], per100g: { kcal: 41, protein: 0.9, fat: 0.2, carb: 9.6, fiber: 2.8 } }
  ,{ id: 'pumpkin', name: '南瓜（蒸）', category: '主食', defaultUnitType: 'piece', defaultGrams: 150, units: [{ label: '2 块', grams: 100 }, { label: '一小盘', grams: 200 }], per100g: { kcal: 22, protein: 0.7, fat: 0.1, carb: 5, fiber: 0.8 } }
  ,{ id: 'peanut_butter', name: '花生酱', category: '油脂坚果', defaultUnitType: 'weight', defaultGrams: 15, units: [{ label: '1 抹勺（15g）', grams: 15 }], per100g: { kcal: 588, protein: 25, fat: 50, carb: 20, fiber: 6 } }

];

export const DEFAULT_LLM_SETTINGS: LlmSettings = {
  mode: 'byok',
  baseUrl: 'https://api.deepseek.com/v1',
  apiKey: '',
  model: 'deepseek-chat',
  visionModel: 'gpt-4o-mini',
};

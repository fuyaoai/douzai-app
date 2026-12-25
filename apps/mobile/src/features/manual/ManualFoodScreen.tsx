import React from 'react';
import { View, Text, TextInput, TouchableOpacity, ScrollView, StyleSheet } from 'react-native';
import { T, cardShadow } from '../../theme/tokens';
import { useApp } from '../../state/AppContext';
import { FoodItem, MacroSet, MealType, addMacros, scaleMacro } from '@douzai/core';
import { gramsForCount, countForGrams, parseGramsInput, formatGrams, roundToHalf } from './unitMath';

const MEAL_TYPES: { key: MealType; label: string }[] = [
  { key: 'breakfast', label: '早餐' },
  { key: 'lunch', label: '午餐' },
  { key: 'dinner', label: '晚餐' },
  { key: 'snack', label: '加餐' },
];

const PREFERRED_CATEGORIES = ['主食', '肉类蛋白', '蔬菜', '水果', '蛋奶豆', '油脂坚果', '饮品'];
const QUICK_GRAMS = [50, 100, 150, 200];

interface PickedItem {
  foodId: string;
  grams: number;
}

/** 按当前小时给默认餐次：5–10 早餐 / 11–14 午餐 / 17–21 晚餐 / 其余加餐。 */
function defaultMealType(): MealType {
  const h = new Date().getHours();
  if (h >= 5 && h <= 10) return 'breakfast';
  if (h >= 11 && h <= 14) return 'lunch';
  if (h >= 17 && h <= 21) return 'dinner';
  return 'snack';
}

/** 从 allFoods 提取分类：固定顺序优先，自定义分类（如「包装食品」）追加在后。 */
function buildCategories(foods: FoodItem[]): string[] {
  const present = Array.from(new Set(foods.map((f) => f.category)));
  const ordered = PREFERRED_CATEGORIES.filter((c) => present.includes(c));
  const extras = present.filter((c) => !PREFERRED_CATEGORIES.includes(c));
  return ['全部', ...ordered, ...extras];
}

/** 在食物的 units 里挑出最接近目标克重的单位下标。 */
function pickUnitIndex(food: FoodItem, grams: number): number {
  if (!food.units.length) return 0;
  let best = 0;
  let bestDiff = Infinity;
  food.units.forEach((u, i) => {
    const d = Math.abs(u.grams - grams);
    if (d < bestDiff) {
      bestDiff = d;
      best = i;
    }
  });
  return best;
}

import { CustomFoodModal } from './CustomFoodModal';

export default function ManualFoodScreen() {
  const [customModalOpen, setCustomModalOpen] = React.useState(false);
  const app = useApp();
  const { allFoods } = app;

  const [mealType, setMealType] = React.useState<MealType>(defaultMealType);
  const [search, setSearch] = React.useState('');
  const [category, setCategory] = React.useState('全部');
  const [expandedId, setExpandedId] = React.useState<string | null>(null);
  const [picked, setPicked] = React.useState<PickedItem[]>([]);

  // 份量面板状态（只服务当前展开的那个食物）
  const [mode, setMode] = React.useState<'piece' | 'weight'>('weight');
  const [unitIndex, setUnitIndex] = React.useState(0);
  const [count, setCount] = React.useState(1);
  const [gramsInput, setGramsInput] = React.useState('');

  const foodMap = React.useMemo(() => {
    const m: Record<string, FoodItem> = {};
    allFoods.forEach((f) => {
      m[f.id] = f;
    });
    return m;
  }, [allFoods]);

  const categories = React.useMemo(() => buildCategories(allFoods), [allFoods]);

  const visibleFoods = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    return allFoods.filter((f) => {
      if (category !== '全部' && f.category !== category) return false;
      if (q && !f.name.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [allFoods, category, search]);

  const macros: MacroSet = React.useMemo(() => {
    const list = picked
      .map((p) => {
        const f = foodMap[p.foodId];
        return f ? scaleMacro(f.per100g, p.grams) : null;
      })
      .filter((m): m is MacroSet => !!m);
    return addMacros(list);
  }, [picked, foodMap]);

  const expandedFood = expandedId ? foodMap[expandedId] : undefined;

  // 当前面板对应的克重（按份：单位克数 × 份数；按克：解析输入）
  const panelGrams = React.useMemo(() => {
    if (!expandedFood) return 0;
    if (mode === 'piece') {
      const u = expandedFood.units[unitIndex];
      return gramsForCount(u ? u.grams : expandedFood.defaultGrams, count);
    }
    return parseGramsInput(gramsInput);
  }, [expandedFood, mode, unitIndex, count, gramsInput]);

  const panelExists = !!expandedId && picked.some((p) => p.foodId === expandedId);

  // 入账完成后（确认弹层从打开回到关闭）清空本餐清单，下次进来是新的一餐
  const prevModal = React.useRef(app.modal);
  React.useEffect(() => {
    if (prevModal.current !== null && app.modal === null) {
      setPicked([]);
      setExpandedId(null);
    }
    prevModal.current = app.modal;
  }, [app.modal]);

  const openPanel = (food: FoodItem) => {
    if (expandedId === food.id) {
      setExpandedId(null);
      return;
    }
    const existing = picked.find((p) => p.foodId === food.id);
    const grams = existing ? existing.grams : food.defaultGrams;
    const initialMode: 'piece' | 'weight' = food.defaultUnitType === 'piece' ? 'piece' : 'weight';
    setMode(initialMode);
    if (initialMode === 'piece') {
      const idx = pickUnitIndex(food, grams);
      setUnitIndex(idx);
      const ug = food.units[idx] ? food.units[idx].grams : food.defaultGrams;
      setCount(roundToHalf(grams / (ug || food.defaultGrams)));
    } else {
      setGramsInput(formatGrams(grams));
    }
    setExpandedId(food.id);
  };

  const switchMode = (next: 'piece' | 'weight') => {
    if (next === mode || !expandedFood) return;
    const grams = panelGrams;
    if (next === 'piece') {
      const idx = pickUnitIndex(expandedFood, grams);
      setUnitIndex(idx);
      const ug = expandedFood.units[idx] ? expandedFood.units[idx].grams : expandedFood.defaultGrams;
      setCount(roundToHalf(grams / (ug || expandedFood.defaultGrams)));
    } else {
      setGramsInput(formatGrams(grams));
    }
    setMode(next);
  };

  const bumpCount = (delta: number) => {
    setCount((c) => Math.max(0.5, Math.round((c + delta) * 2) / 2));
  };

  const bumpGrams = (delta: number) => {
    setGramsInput(formatGrams(Math.max(0, parseGramsInput(gramsInput) + delta)));
  };

  const commitPanel = () => {
    if (!expandedFood) return;
    const g = panelGrams;
    if (g <= 0) return;
    setPicked((prev) => {
      const exists = prev.some((p) => p.foodId === expandedFood.id);
      return exists
        ? prev.map((p) => (p.foodId === expandedFood.id ? { ...p, grams: g } : p))
        : [...prev, { foodId: expandedFood.id, grams: g }];
    });
    setExpandedId(null);
  };

  const removePicked = (foodId: string) => {
    setPicked((prev) => prev.filter((p) => p.foodId !== foodId));
  };

  const adjustPicked = (foodId: string, delta: number) => {
    setPicked((prev) =>
      prev.map((p) => (p.foodId === foodId ? { ...p, grams: Math.max(0, Math.round((p.grams + delta) * 10) / 10) } : p))
    );
  };

  const onNext = () => {
    if (!picked.length) return;
    app.startDraft({
      mealType,
      lines: picked.map((p) => ({ foodId: p.foodId, grams: p.grams })),
      source: 'manual',
    });
  };

  const totalKcal = Math.round(macros.kcal);

  return (
    <View style={styles.screen}>
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <Text style={styles.title}>手动选食物</Text>
        <Text style={styles.subtitle}>选食物、填克重，营养自动算 · 不拍照也能记</Text>

        {/* 餐次分段 */}
        <View style={styles.mealRow}>
          {MEAL_TYPES.map((m) => {
            const on = mealType === m.key;
            return (
              <TouchableOpacity
                key={m.key}
                accessibilityLabel={`餐次-${m.label}`}
                onPress={() => setMealType(m.key)}
                style={[styles.mealBtn, on && styles.mealBtnOn]}
              >
                <Text style={[styles.mealTxt, on && styles.mealTxtOn]}>{m.label}</Text>
              </TouchableOpacity>
            );
          })}
        </View>

        {/* 搜索 */}
        <View style={styles.searchWrap}>
          <TextInput
            accessibilityLabel="manual-search-input"
            value={search}
            onChangeText={setSearch}
            placeholder="搜索食物，如：米饭、鸡胸、菠菜、玉米"
            placeholderTextColor={T.muted}
            style={styles.searchInput}
            returnKeyType="search"
          />
        </View>

        {/* 分类横滑 */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={styles.catScroll}
          contentContainerStyle={styles.catRow}
        >
          {categories.map((c) => {
            const on = category === c;
            return (
              <TouchableOpacity
                key={c}
                accessibilityLabel={`分类-${c}`}
                onPress={() => setCategory(c)}
                style={[styles.catChip, on && styles.catChipOn]}
              >
                <Text style={[styles.catTxt, on && styles.catTxtOn]}>{c}</Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>

        {/* 食物列表 */}
        {visibleFoods.length === 0 ? (
          <View style={styles.emptyBox}>
            <Text style={styles.emptyTxt}>没找到「{search || category}」，换个词试试</Text>
          </View>
        ) : (
          visibleFoods.map((food) => {
            const pickedItem = picked.find((p) => p.foodId === food.id);
            const expanded = expandedId === food.id;
            return (
              <View key={food.id} style={styles.foodCard}>
                <View style={styles.foodHead}>
                  <TouchableOpacity
                    style={{ flex: 1 }}
                    accessibilityLabel={`展开-${food.id}`}
                    onPress={() => openPanel(food)}
                  >
                    <Text style={styles.foodName}>{food.name}</Text>
                    <Text style={styles.foodSub}>
                      每100g {food.per100g.kcal} 千卡 · 蛋白 {food.per100g.protein}g
                    </Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    accessibilityLabel={`选择食物-${food.id}`}
                    onPress={() => openPanel(food)}
                    style={[styles.pickBtn, pickedItem && styles.pickBtnOn]}
                  >
                    <Text style={[styles.pickBtnTxt, pickedItem && styles.pickBtnTxtOn]}>
                      {pickedItem ? `已选 ${pickedItem.grams} g` : '＋ 选择'}
                    </Text>
                  </TouchableOpacity>
                </View>

                {expanded && (
                  <View style={styles.panel}>
                    {/* 模式切换 */}
                    <View style={styles.modeRow}>
                      <TouchableOpacity
                        accessibilityLabel={`模式-按份-${food.id}`}
                        onPress={() => switchMode('piece')}
                        style={[styles.modeTab, mode === 'piece' && styles.modeTabOn]}
                      >
                        <Text style={[styles.modeTabTxt, mode === 'piece' && styles.modeTabTxtOn]}>按份/个选</Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        accessibilityLabel={`模式-按克-${food.id}`}
                        onPress={() => switchMode('weight')}
                        style={[styles.modeTab, mode === 'weight' && styles.modeTabOn]}
                      >
                        <Text style={[styles.modeTabTxt, mode === 'weight' && styles.modeTabTxtOn]}>按克数选</Text>
                      </TouchableOpacity>
                    </View>

                    {mode === 'piece' ? (
                      <>
                        <View style={styles.chipWrap}>
                          {food.units.map((u, i) => {
                            const on = i === unitIndex;
                            return (
                              <TouchableOpacity
                                key={`${u.label}-${i}`}
                                accessibilityLabel={`单位-${food.id}-${i}`}
                                onPress={() => {
                                  setUnitIndex(i);
                                  setCount(1);
                                }}
                                style={[styles.unitChip, on && styles.unitChipOn]}
                              >
                                <Text style={[styles.unitTxt, on && styles.unitTxtOn]}>
                                  {u.label}（{u.grams}g）
                                </Text>
                              </TouchableOpacity>
                            );
                          })}
                        </View>
                        <View style={styles.stepRow}>
                          <TouchableOpacity accessibilityLabel={`减份-${food.id}`} onPress={() => bumpCount(-0.5)} style={styles.stepBtn}>
                            <Text style={styles.stepTxt}>−</Text>
                          </TouchableOpacity>
                          <View style={styles.stepValue}>
                            <Text style={styles.stepValueTxt}>{count} 份</Text>
                          </View>
                          <TouchableOpacity accessibilityLabel={`加份-${food.id}`} onPress={() => bumpCount(0.5)} style={styles.stepBtn}>
                            <Text style={styles.stepTxt}>＋</Text>
                          </TouchableOpacity>
                          <Text style={styles.approxTxt}>≈ {panelGrams} 克</Text>
                        </View>
                      </>
                    ) : (
                      <>
                        <View style={styles.stepRow}>
                          <TouchableOpacity accessibilityLabel={`克重减-${food.id}`} onPress={() => bumpGrams(-10)} style={styles.stepBtn}>
                            <Text style={styles.stepTxt}>−</Text>
                          </TouchableOpacity>
                          <View style={styles.gramInputWrap}>
                            <TextInput
                              accessibilityLabel={`克重输入-${food.id}`}
                              value={gramsInput}
                              onChangeText={setGramsInput}
                              keyboardType="numeric"
                              style={styles.gramInput}
                              placeholder="0"
                              placeholderTextColor={T.muted}
                            />
                            <Text style={styles.gramUnit}>g</Text>
                          </View>
                          <TouchableOpacity accessibilityLabel={`克重加-${food.id}`} onPress={() => bumpGrams(10)} style={styles.stepBtn}>
                            <Text style={styles.stepTxt}>＋</Text>
                          </TouchableOpacity>
                        </View>
                        <View style={styles.chipWrap}>
                          {QUICK_GRAMS.map((v) => (
                            <TouchableOpacity
                              key={v}
                              accessibilityLabel={`快捷克重-${food.id}-${v}`}
                              onPress={() => setGramsInput(String(v))}
                              style={[styles.unitChip, parseGramsInput(gramsInput) === v && styles.unitChipOn]}
                            >
                              <Text style={[styles.unitTxt, parseGramsInput(gramsInput) === v && styles.unitTxtOn]}>{v}g</Text>
                            </TouchableOpacity>
                          ))}
                        </View>
                      </>
                    )}

                    <TouchableOpacity
                      accessibilityLabel={`加入清单-${food.id}`}
                      onPress={commitPanel}
                      disabled={panelGrams <= 0}
                      style={[styles.addBtn, panelGrams <= 0 && styles.addBtnOff]}
                    >
                      <Text style={styles.addBtnTxt}>{panelExists ? '更新本项' : '加入本餐'}</Text>
                    </TouchableOpacity>
                  </View>
                )}
              </View>
            );
          })
        )}
      </ScrollView>

      {/* 本餐已选清单（底部固定面板） */}
      <TouchableOpacity accessibilityLabel="manual-open-custom-food" onPress={() => setCustomModalOpen(true)} style={{ position: 'absolute', right: 18, bottom: 252, backgroundColor: T.ink, borderRadius: T.rPill, paddingHorizontal: 14, paddingVertical: 9, zIndex: 20 }}>
        <Text style={{ color: '#fff', fontSize: 12, fontWeight: '700' }}>+ 手输营养表建食物</Text>
      </TouchableOpacity>
      <View style={styles.bottomBar}>
        <View style={styles.bottomHead}>
          <Text style={styles.bottomTitle}>本餐清单（共 {picked.length} 项）</Text>
          <Text style={styles.bottomKcal}>
            {totalKcal}
            <Text style={styles.bottomKcalUnit}> 千卡</Text>
          </Text>
        </View>

        {picked.length === 0 ? (
          <Text style={styles.emptyHint}>先选几种食物吧，选好后在这里核对克重。</Text>
        ) : (
          <>
            <ScrollView style={styles.pickedScroll} nestedScrollEnabled showsVerticalScrollIndicator={false}>
              {picked.map((p) => {
                const f = foodMap[p.foodId];
                const kcal = f ? Math.round((f.per100g.kcal * p.grams) / 100) : 0;
                return (
                  <View key={p.foodId} style={styles.pickedRow}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.pickedName}>{f ? f.name : '未知食物'}</Text>
                      <Text style={styles.pickedKcal}>{kcal} 千卡</Text>
                    </View>
                    <TouchableOpacity accessibilityLabel={`已选减克-${p.foodId}`} onPress={() => adjustPicked(p.foodId, -10)} style={styles.miniBtn}>
                      <Text style={styles.miniTxt}>−</Text>
                    </TouchableOpacity>
                    <Text style={styles.pickedGrams}>{p.grams}g</Text>
                    <TouchableOpacity accessibilityLabel={`已选加克-${p.foodId}`} onPress={() => adjustPicked(p.foodId, 10)} style={styles.miniBtn}>
                      <Text style={styles.miniTxt}>＋</Text>
                    </TouchableOpacity>
                    <TouchableOpacity accessibilityLabel={`移除已选-${p.foodId}`} onPress={() => removePicked(p.foodId)} style={styles.removeBtn}>
                      <Text style={styles.removeTxt}>×</Text>
                    </TouchableOpacity>
                  </View>
                );
              })}
            </ScrollView>
            <Text style={styles.macroLine}>
              蛋白 {Math.round(macros.protein)}g · 脂肪 {Math.round(macros.fat)}g · 碳水 {Math.round(macros.carb)}g · 纤维{' '}
              {Math.round(macros.fiber)}g
            </Text>
          </>
        )}

        <TouchableOpacity
          accessibilityLabel="manual-next-confirm"
          onPress={onNext}
          disabled={!picked.length}
          style={[styles.nextBtn, !picked.length && styles.nextBtnOff]}
        >
          <Text style={styles.nextTxt}>
            {picked.length ? `下一步：确认谁吃了（${totalKcal} 千卡）` : '先选几种食物吧'}
          </Text>
        </TouchableOpacity>
      </View>
      <CustomFoodModal visible={customModalOpen} onClose={() => setCustomModalOpen(false)} onAdded={(fid) => {
        setCustomModalOpen(false);
        const f = allFoods.find((x) => x.id === fid);
        if (f) {
          app.startDraft({ mealType, lines: [{ foodId: f.id, grams: f.defaultGrams }], source: 'manual' });
        }
      }} />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: T.bg },
  scrollContent: { paddingHorizontal: 16, paddingTop: 18, paddingBottom: 300 },
  title: { fontSize: 27, fontWeight: '800', color: T.ink, letterSpacing: 0.2 },
  subtitle: { fontSize: 12.5, color: T.sub, marginTop: 5 },

  mealRow: { flexDirection: 'row', gap: 8, marginTop: 16 },
  mealBtn: { flex: 1, height: 40, borderRadius: T.rPill, backgroundColor: T.fill, alignItems: 'center', justifyContent: 'center' },
  mealBtnOn: { backgroundColor: T.ink },
  mealTxt: { fontSize: 13, fontWeight: '600', color: T.sub },
  mealTxtOn: { color: '#fff', fontWeight: '700' },

  searchWrap: {
    marginTop: 14,
    backgroundColor: T.card,
    borderRadius: 18,
    paddingHorizontal: 14,
    height: 46,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    ...cardShadow,
  },
  searchInput: { flex: 1, fontSize: 14, color: T.ink, padding: 0 },

  catScroll: { marginTop: 14, marginHorizontal: -16 },
  catRow: { paddingHorizontal: 16, gap: 8 },
  catChip: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: T.rPill, backgroundColor: T.card },
  catChipOn: { backgroundColor: T.ink },
  catTxt: { fontSize: 12.5, fontWeight: '600', color: T.inkSoft },
  catTxtOn: { color: '#fff' },

  emptyBox: { marginTop: 24, alignItems: 'center', paddingVertical: 30 },
  emptyTxt: { fontSize: 13, color: T.muted },

  foodCard: { backgroundColor: T.card, borderRadius: T.rCard, padding: 14, marginTop: 10, ...cardShadow },
  foodHead: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  foodName: { fontSize: 14.5, fontWeight: '700', color: T.ink },
  foodSub: { fontSize: 11.5, color: T.muted, marginTop: 3 },
  pickBtn: { paddingHorizontal: 13, paddingVertical: 8, borderRadius: T.rPill, backgroundColor: T.fill2 },
  pickBtnOn: { backgroundColor: T.brandSoft },
  pickBtnTxt: { fontSize: 12.5, fontWeight: '700', color: T.inkSoft },
  pickBtnTxtOn: { color: T.brandDeep },

  panel: { marginTop: 14, paddingTop: 14, borderTopWidth: 1, borderTopColor: T.hairline },
  modeRow: { flexDirection: 'row', backgroundColor: T.fill, borderRadius: T.rPill, padding: 3, marginBottom: 12 },
  modeTab: { flex: 1, height: 34, borderRadius: T.rPill, alignItems: 'center', justifyContent: 'center' },
  modeTabOn: { backgroundColor: T.card },
  modeTabTxt: { fontSize: 12.5, color: T.sub, fontWeight: '500' },
  modeTabTxtOn: { color: T.ink, fontWeight: '700' },

  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  unitChip: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: T.rPill, backgroundColor: T.fill2 },
  unitChipOn: { backgroundColor: T.ink },
  unitTxt: { fontSize: 12.5, fontWeight: '600', color: T.inkSoft },
  unitTxtOn: { color: '#fff' },

  stepRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 14 },
  stepBtn: { width: 36, height: 36, borderRadius: 18, backgroundColor: T.fill, alignItems: 'center', justifyContent: 'center' },
  stepTxt: { fontSize: 18, fontWeight: '700', color: T.ink, lineHeight: 20 },
  stepValue: { minWidth: 62, paddingHorizontal: 12, paddingVertical: 8, borderRadius: T.rPill, backgroundColor: T.fill2, alignItems: 'center' },
  stepValueTxt: { fontSize: 13.5, fontWeight: '700', color: T.ink },
  approxTxt: { fontSize: 13, fontWeight: '600', color: T.sub },

  gramInputWrap: { flexDirection: 'row', alignItems: 'center', backgroundColor: T.fill2, borderRadius: T.rPill, paddingHorizontal: 12, height: 40 },
  gramInput: { minWidth: 60, fontSize: 15, fontWeight: '700', color: T.ink, textAlign: 'center', padding: 0 },
  gramUnit: { fontSize: 13, color: T.sub, fontWeight: '600', marginLeft: 2 },

  addBtn: { marginTop: 14, height: 46, borderRadius: T.rPill, backgroundColor: T.ink, alignItems: 'center', justifyContent: 'center' },
  addBtnOff: { opacity: 0.35 },
  addBtnTxt: { color: '#fff', fontSize: 14.5, fontWeight: '700' },

  bottomBar: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 80,
    backgroundColor: 'rgba(245,244,240,0.97)',
    borderTopWidth: 1,
    borderTopColor: T.hairline,
    borderRadius: 22,
    paddingHorizontal: 14,
    paddingTop: 10,
    paddingBottom: 12,
  },
  bottomHead: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between' },
  bottomTitle: { fontSize: 15, fontWeight: '700', color: T.ink },
  bottomKcal: { fontSize: 22, fontWeight: '800', color: T.ink },
  bottomKcalUnit: { fontSize: 11, fontWeight: '500', color: T.muted },
  emptyHint: { fontSize: 12.5, color: T.muted, marginTop: 8, marginBottom: 4 },
  pickedScroll: { maxHeight: 150, marginTop: 6 },
  pickedRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 7 },
  pickedName: { fontSize: 13.5, fontWeight: '600', color: T.ink },
  pickedKcal: { fontSize: 11, color: T.muted, marginTop: 2 },
  miniBtn: { width: 28, height: 28, borderRadius: 14, backgroundColor: T.fill, alignItems: 'center', justifyContent: 'center' },
  miniTxt: { fontSize: 15, fontWeight: '700', color: T.ink, lineHeight: 17 },
  pickedGrams: { minWidth: 52, textAlign: 'center', fontSize: 13, fontWeight: '700', color: T.ink },
  removeBtn: { width: 28, height: 28, borderRadius: 14, backgroundColor: T.fill2, alignItems: 'center', justifyContent: 'center' },
  removeTxt: { fontSize: 15, color: T.sub, lineHeight: 17 },
  macroLine: { fontSize: 11.5, color: T.sub, marginTop: 8 },
  nextBtn: { marginTop: 12, height: 52, borderRadius: T.rPill, backgroundColor: T.ink, alignItems: 'center', justifyContent: 'center' },
  nextBtnOff: { opacity: 0.35 },
  nextTxt: { color: '#fff', fontSize: 15, fontWeight: '700' },
});
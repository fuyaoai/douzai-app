// 饮食日记：按视角（单人/双人）+ 日期（今天/昨天/前天）查看完整记录
// 只读 useApp()，不修改任何公共状态文件
import React from 'react';
import { DimensionValue, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { FoodItem, MealEntry, Profile } from '@douzai/core';
import { T, cardShadow } from '../../theme/tokens';
import { useApp } from '../../state/AppContext';
import {
  Lookup,
  MEAL_TYPE_LABEL,
  MEAL_TYPE_ORDER,
  formatShortDate,
  lineSummaryForMember,
  mealKcalForMember,
  rawLineSummary,
  shareLabel,
  shiftDateStr,
  sortMeals,
  twoPersonShareHeadline,
  usedPercent,
} from '../today/summaryMath';

const pctWidth = (p: number): DimensionValue => `${Math.max(0, Math.min(100, p))}%` as `${number}%`;

const DATE_OPTIONS = [
  { label: '今天', daysAgo: 0 },
  { label: '昨天', daysAgo: 1 },
  { label: '前天', daysAgo: 2 },
];

function Progress({ value, color, height = 9 }: { value: number; color: string; height?: number }) {
  return (
    <View style={{ height, borderRadius: height / 2, backgroundColor: T.fill, overflow: 'hidden' }}>
      <View style={{ width: pctWidth(value), height, borderRadius: height / 2, backgroundColor: color }} />
    </View>
  );
}

function MacroRow({ label, eaten, target, color }: { label: string; eaten: number; target: number; color: string }) {
  return (
    <View style={{ marginTop: 10 }}>
      <View style={s.macroRowTop}>
        <Text style={s.macroRowLabel}>{label}</Text>
        <Text style={s.macroRowVal}>
          {Math.round(eaten)} / {Math.round(target)}g
        </Text>
      </View>
      <Progress value={target > 0 ? (eaten / target) * 100 : 0} color={color} height={7} />
    </View>
  );
}

function DiaryEntryRow({
  meal,
  memberIds,
  profiles,
  lookup,
  onEdit,
  onDelete,
}: {
  meal: MealEntry;
  memberIds: string[];
  profiles: Profile[];
  lookup: Lookup;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const multi = memberIds.length > 1;
  const shareText = multi ? twoPersonShareHeadline(meal, profiles) : shareLabel(meal, memberIds[0]);
  const detail = multi ? rawLineSummary(meal, lookup) : lineSummaryForMember(meal, memberIds[0], lookup);
  const contribs = memberIds
    .filter((id) => meal.allocations.some((a) => a.memberId === id))
    .map((id) => ({
      id,
      name: profiles.find((p) => p.id === id)?.name ?? id,
      kcal: mealKcalForMember(meal, id, lookup),
    }));

  return (
    <View style={[s.entryCard, cardShadow]}>
      <View style={s.entryTop}>
        <View style={s.tag}>
          <Text style={s.tagTxt}>{shareText}</Text>
        </View>
      </View>
      <Text style={s.entryLines}>{detail}</Text>
      <View style={s.contribRow}>
        {contribs.map((c) => (
          <Text key={c.id} style={s.contrib}>
            {c.name} {c.kcal} 千卡
          </Text>
        ))}
      </View>
      <View style={s.actionRow}>
        <TouchableOpacity accessibilityLabel={`日记编辑-${meal.id}`} onPress={onEdit} style={s.miniBtn}>
          <Text style={s.miniTxt}>改</Text>
        </TouchableOpacity>
        <TouchableOpacity accessibilityLabel={`日记删除-${meal.id}`} onPress={onDelete} style={s.miniBtn}>
          <Text style={s.miniTxt}>删</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

export default function DiaryScreen() {
  const app = useApp();
  const { profiles, activeMemberId, viewingAll, meals, allFoods } = app;
  const lookup: Lookup = (id: string) => allFoods.find((f: FoodItem) => f.id === id);

  const [dateStr, setDateStr] = React.useState<string>(() => shiftDateStr(0));

  const memberIds = viewingAll ? profiles.map((p) => p.id) : [activeMemberId];
  const scopeProfiles = viewingAll ? profiles : profiles.filter((p) => p.id === activeMemberId);

  const dayMeals = sortMeals(
    meals.filter((m) => m.date === dateStr && m.allocations.some((a) => memberIds.includes(a.memberId)))
  );

  // 汇总：单人取自己的账，双人取两人合计
  const dailyList = scopeProfiles.map((p) => ({ p, ...app.getDailyFor(p.id, dateStr) }));
  const eaten = Math.round(dailyList.reduce((s, d) => s + d.intake.totals.kcal, 0));
  const budget = Math.round(dailyList.reduce((s, d) => s + d.targets.dailyBudget, 0));
  const protein = dailyList.reduce((s, d) => s + d.intake.totals.protein, 0);
  const carb = dailyList.reduce((s, d) => s + d.intake.totals.carb, 0);
  const fat = dailyList.reduce((s, d) => s + d.intake.totals.fat, 0);
  const fiber = dailyList.reduce((s, d) => s + d.intake.totals.fiber, 0);
  const proteinTarget = dailyList.reduce((s, d) => s + d.targets.macrosTarget.protein, 0);
  const carbTarget = dailyList.reduce((s, d) => s + d.targets.macrosTarget.carb, 0);
  const fatTarget = dailyList.reduce((s, d) => s + d.targets.macrosTarget.fat, 0);
  const fiberTarget = dailyList.reduce((s, d) => s + d.targets.macrosTarget.fiber, 0);
  const used = usedPercent(eaten, budget);

  const scopeLabel = viewingAll
    ? `${profiles.map((p) => p.name).join(' + ')}（合计）`
    : `${profiles.find((p) => p.id === activeMemberId)?.name ?? ''} 的账本`;

  const groups = MEAL_TYPE_ORDER.map((mt) => ({ mealType: mt, items: dayMeals.filter((m) => m.mealType === mt) }));

  return (
    <View style={s.root}>
      <ScrollView contentContainerStyle={s.scroll} showsVerticalScrollIndicator={false}>
        <Text style={s.title}>饮食日记</Text>

        {/* 视角切换 */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.pillRow}>
          {profiles.map((p) => {
            const on = !viewingAll && p.id === activeMemberId;
            return (
              <TouchableOpacity
                key={p.id}
                accessibilityLabel={`日记视角-只看${p.name}`}
                onPress={() => app.setActiveMemberId(p.id)}
                style={[s.pill, on ? s.pillOn : s.pillOff]}
              >
                <Text style={[s.pillTxt, { color: on ? '#fff' : T.inkSoft }]}>只看{p.name}</Text>
              </TouchableOpacity>
            );
          })}
          <TouchableOpacity
            accessibilityLabel="日记视角-两人一起"
            onPress={() => app.setViewingAll(true)}
            style={[s.pill, viewingAll ? s.pillOn : s.pillOff]}
          >
            <Text style={[s.pillTxt, { color: viewingAll ? '#fff' : T.inkSoft }]}>两人一起</Text>
          </TouchableOpacity>
        </ScrollView>

        {/* 日期切换 */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.pillRow}>
          {DATE_OPTIONS.map((d) => {
            const ds = shiftDateStr(d.daysAgo);
            const on = ds === dateStr;
            return (
              <TouchableOpacity
                key={d.daysAgo}
                accessibilityLabel={`日记日期-${d.label}`}
                onPress={() => setDateStr(ds)}
                style={[s.pill, on ? s.pillOn : s.pillOff]}
              >
                <Text style={[s.pillTxt, { color: on ? '#fff' : T.inkSoft }]}>
                  {d.label} {formatShortDate(ds)}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>

        {/* 汇总卡 */}
        <View style={[s.summaryCard, cardShadow]}>
          <View style={s.summaryHead}>
            <View style={{ flex: 1 }}>
              <Text style={s.summaryLabel}>{scopeLabel} · {dateStr}</Text>
              <View style={{ flexDirection: 'row', alignItems: 'flex-end', marginTop: 2 }}>
                <Text style={s.summaryNum}>{eaten}</Text>
                <Text style={s.summaryUnit}>/ {budget} 千卡</Text>
              </View>
            </View>
            <Text style={s.summaryPct}>已用 {used}%</Text>
          </View>
          <View style={{ marginTop: 12 }}>
            <Progress value={used} color={T.brand} />
          </View>
          <MacroRow label="蛋白质" eaten={protein} target={proteinTarget} color={T.P} />
          <MacroRow label="碳水" eaten={carb} target={carbTarget} color={T.C} />
          <MacroRow label="脂肪" eaten={fat} target={fatTarget} color={T.F} />
          <MacroRow label="膳食纤维" eaten={fiber} target={fiberTarget} color={T.Fib} />
        </View>

        {/* 按餐次分组 */}
        {groups.map((g) => (
          <View key={g.mealType} style={{ marginTop: 18 }}>
            <View style={s.groupHead}>
              <Text style={s.groupTitle}>{MEAL_TYPE_LABEL[g.mealType]}</Text>
              <Text style={s.groupSub}>{g.items.length} 条</Text>
            </View>
            <View style={{ marginTop: 8, gap: 10 }}>
              {g.items.length === 0 ? (
                <View style={[s.emptyCard, cardShadow]}>
                  <Text style={s.emptyTxt}>这一餐还没记。</Text>
                </View>
              ) : (
                g.items.map((m) => (
                  <DiaryEntryRow
                    key={m.id}
                    meal={m}
                    memberIds={memberIds}
                    profiles={profiles}
                    lookup={lookup}
                    onEdit={() => app.editEntry(m)}
                    onDelete={() => app.deleteMealEntry(m.id)}
                  />
                ))
              )}
            </View>
          </View>
        ))}
      </ScrollView>
    </View>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: T.bg },
  scroll: { paddingHorizontal: 16, paddingTop: 22, paddingBottom: 112 },

  title: { fontSize: 28, fontWeight: '800', color: T.ink, letterSpacing: -0.5 },

  pillRow: { paddingTop: 14, paddingBottom: 2, gap: 8 },
  pill: { height: 36, paddingHorizontal: 14, borderRadius: T.rPill, alignItems: 'center', justifyContent: 'center' },
  pillOn: { backgroundColor: T.ink },
  pillOff: { backgroundColor: T.card },
  pillTxt: { fontSize: 13, fontWeight: '700' },

  summaryCard: { backgroundColor: T.card, borderRadius: T.rHero, padding: 18, marginTop: 14 },
  summaryHead: { flexDirection: 'row', alignItems: 'flex-end' },
  summaryLabel: { fontSize: 12.5, color: T.sub, fontWeight: '600' },
  summaryNum: { fontSize: 40, fontWeight: '800', color: T.ink, letterSpacing: -1, lineHeight: 46 },
  summaryUnit: { fontSize: 13.5, color: T.sub, fontWeight: '600', marginLeft: 6, marginBottom: 7 },
  summaryPct: { fontSize: 12.5, color: T.brandDeep, fontWeight: '700', marginBottom: 7 },

  macroRowTop: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 6 },
  macroRowLabel: { fontSize: 12.5, color: T.sub, fontWeight: '600' },
  macroRowVal: { fontSize: 12.5, color: T.ink, fontWeight: '700' },

  groupHead: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' },
  groupTitle: { fontSize: 15.5, fontWeight: '800', color: T.ink },
  groupSub: { fontSize: 12, color: T.muted },

  entryCard: { backgroundColor: T.card, borderRadius: T.rCard, padding: 14 },
  entryTop: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  tag: { backgroundColor: T.fill, borderRadius: T.rPill, paddingHorizontal: 9, paddingVertical: 4 },
  tagTxt: { fontSize: 11.5, color: T.inkSoft, fontWeight: '600' },
  entryLines: { fontSize: 12.5, color: T.sub, marginTop: 7, lineHeight: 18 },
  contribRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 6 },
  contrib: { fontSize: 12.5, color: T.inkSoft, fontWeight: '700' },
  actionRow: { flexDirection: 'row', gap: 8, marginTop: 10 },
  miniBtn: { paddingHorizontal: 14, paddingVertical: 7, borderRadius: T.rPill, backgroundColor: T.fill2 },
  miniTxt: { fontSize: 12.5, color: T.ink, fontWeight: '700' },

  emptyCard: { backgroundColor: T.card, borderRadius: T.rCard, padding: 16 },
  emptyTxt: { fontSize: 13, color: T.muted },
});
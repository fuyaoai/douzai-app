// 首页仪表盘：单人视角（默认）+ 双人对比视角
// 只读 useApp()，不修改任何公共状态文件
import React from 'react';
import { DimensionValue, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { FoodItem, MealEntry, Profile } from '@douzai/core';
import { T, cardShadow } from '../../theme/tokens';
import { useApp } from '../../state/AppContext';
import { Mascot, MASCOT_META } from '../../components/Mascot';
import {
  Lookup,
  MEAL_TYPE_LABEL,
  estimateDeficit,
  formatDateLine,
  hasDinnerLogged,
  isProteinOverWarn,
  lineSummaryForMember,
  mealKcalForMember,
  mealsForMember,
  rawLineSummary,
  remainingKcal,
  shareLabel,
  sortMeals,
  twoPersonShareHeadline,
  usedPercent,
} from './summaryMath';

const pctWidth = (p: number): DimensionValue => `${Math.max(0, Math.min(100, p))}%` as `${number}%`;

function Progress({ value, color, height = 10 }: { value: number; color: string; height?: number }) {
  return (
    <View style={{ height, borderRadius: height / 2, backgroundColor: T.fill, overflow: 'hidden' }}>
      <View style={{ width: pctWidth(value), height, borderRadius: height / 2, backgroundColor: color }} />
    </View>
  );
}

function MacroCard({ label, eaten, target, color }: { label: string; eaten: number; target: number; color: string }) {
  return (
    <View style={[s.macroCard, cardShadow]}>
      <Text style={s.macroLabel}>{label}</Text>
      <Text style={s.macroVal}>
        {Math.round(eaten)}
        <Text style={s.macroUnit}> / {Math.round(target)}g</Text>
      </Text>
      <Progress value={target > 0 ? (eaten / target) * 100 : 0} color={color} height={8} />
    </View>
  );
}

function SectionTitle({ title, sub }: { title: string; sub?: string }) {
  return (
    <View style={s.sectionTitleRow}>
      <Text style={s.sectionTitle}>{title}</Text>
      {sub ? <Text style={s.sectionSub}>{sub}</Text> : null}
    </View>
  );
}

function MealRow({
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
        <Text style={s.entryMeal}>{MEAL_TYPE_LABEL[meal.mealType]}</Text>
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
        <TouchableOpacity accessibilityLabel={`编辑记录-${meal.id}`} onPress={onEdit} style={s.miniBtn}>
          <Text style={s.miniTxt}>改</Text>
        </TouchableOpacity>
        <TouchableOpacity accessibilityLabel={`删除记录-${meal.id}`} onPress={onDelete} style={s.miniBtn}>
          <Text style={s.miniTxt}>删</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

function QuickAdd() {
  const app = useApp();
  const items = [
    { label: '手动选食物', a11y: 'today-go-manual', onPress: () => app.setActiveTab('manual') },
    { label: '语音说一句', a11y: 'today-go-voice', onPress: () => app.openModal('voice') },
    { label: '拍照识别', a11y: 'today-go-photo', onPress: () => app.openModal('photo') },
  ];
  return (
    <View style={{ marginTop: 22 }}>
      <SectionTitle title="快速记一餐" />
      <View style={{ flexDirection: 'row', gap: 8, marginTop: 10 }}>
        {items.map((it) => (
          <TouchableOpacity key={it.a11y} accessibilityLabel={it.a11y} onPress={it.onPress} style={[s.quickBtn, cardShadow]}>
            <Text style={s.quickTxt}>{it.label}</Text>
          </TouchableOpacity>
        ))}
      </View>
    </View>
  );
}

export default function TodayScreen() {
  const app = useApp();
  const today = app.todayStr();
  const { profiles, activeMemberId, viewingAll, meals, allFoods, mascotKind } = app;
  const lookup: Lookup = (id: string) => allFoods.find((f: FoodItem) => f.id === id);

  const activeProfile = profiles.find((p) => p.id === activeMemberId) || profiles[0];
  const activeDaily = app.getDailyFor(activeProfile.id, today);
  const activeMeals = mealsForMember(meals, activeProfile.id, today);

  const greeting = viewingAll ? '今天也要好好吃饭' : `${activeProfile.name}，今天也要好好吃饭`;

  return (
    <View style={s.root}>
      <ScrollView contentContainerStyle={s.scroll} showsVerticalScrollIndicator={false}>
        {/* 顶栏 */}
        <View style={s.header}>
          <View style={{ flex: 1 }}>
            <Text style={s.greeting}>{greeting}</Text>
            <Text style={s.headerSub}>
              {formatDateLine(today)} · 豆仔陪你吃
            </Text>
          </View>
          <TouchableOpacity
            accessibilityLabel="打开搭子选择-首页"
            onPress={() => app.openModal('mascotPicker')}
            style={[s.mascotBtn, { backgroundColor: MASCOT_META[mascotKind].soft }]}
          >
            <Mascot kind={mascotKind} size={34} />
          </TouchableOpacity>
        </View>

        {/* 多人视角切换条 */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.switchRow}>
          {profiles.map((p) => {
            const on = !viewingAll && p.id === activeMemberId;
            return (
              <TouchableOpacity
                key={p.id}
                accessibilityLabel={`首页视角-${p.name}`}
                onPress={() => app.setActiveMemberId(p.id)}
                style={[s.pill, on ? s.pillOn : s.pillOff]}
              >
                <Text style={[s.pillTxt, { color: on ? '#fff' : T.inkSoft }]}>{p.name}</Text>
              </TouchableOpacity>
            );
          })}
          <TouchableOpacity
            accessibilityLabel="首页视角-两人对比"
            onPress={() => app.setViewingAll(true)}
            style={[s.pill, viewingAll ? s.pillOn : s.pillOff]}
          >
            <Text style={[s.pillTxt, { color: viewingAll ? '#fff' : T.inkSoft }]}>两人对比</Text>
          </TouchableOpacity>
        </ScrollView>

        {viewingAll ? (
          <TwoPersonView profiles={profiles} meals={meals} lookup={lookup} today={today} app={app} />
        ) : (
          <SingleView
            profile={activeProfile}
            daily={activeDaily}
            meals={activeMeals}
            allMeals={meals}
            lookup={lookup}
            today={today}
            app={app}
          />
        )}
      </ScrollView>
    </View>
  );
}

function SingleView({
  profile,
  daily,
  meals: myMeals,
  allMeals,
  lookup,
  today,
  app,
}: {
  profile: Profile;
  daily: ReturnType<ReturnType<typeof useApp>['getDailyFor']>;
  meals: MealEntry[];
  allMeals: MealEntry[];
  lookup: Lookup;
  today: string;
  app: ReturnType<typeof useApp>;
}) {
  const { intake, targets } = daily;
  const remain = remainingKcal(targets.dailyBudget, intake.totals.kcal);
  const used = usedPercent(intake.totals.kcal, targets.dailyBudget);
  const dinnerLogged = hasDinnerLogged(allMeals, profile.id, today);
  const deficit = estimateDeficit(targets.tdee, intake.totals.kcal, dinnerLogged);
  const overProtein = isProteinOverWarn(intake.totals.protein, targets.macrosTarget.protein);
  const proteinOverBy = Math.round(intake.totals.protein - targets.macrosTarget.protein);

  return (
    <>
      {/* Hero 大卡 */}
      <View style={[s.hero, cardShadow]}>
        <Text style={s.heroLabel}>{profile.name} · 今天还能吃</Text>
        <View style={{ flexDirection: 'row', alignItems: 'flex-end', marginTop: 2 }}>
          <Text style={s.heroNum}>{remain}</Text>
          <Text style={s.heroUnit}>千卡</Text>
        </View>
        <View style={{ marginTop: 16 }}>
          <Progress value={used} color={T.brand} />
        </View>
        <View style={s.heroMetaRow}>
          <Text style={s.heroMeta}>已吃 {Math.round(intake.totals.kcal)} 千卡</Text>
          <Text style={s.heroMeta}>已用 {used}%</Text>
        </View>

        <View style={s.heroPillRow}>
          <View style={[s.pillChip, { backgroundColor: T.brandSoft }]}>
            <Text style={[s.pillChipTxt, { color: T.brandDeep }]}>预计缺口 +{deficit.kcal}</Text>
          </View>
          <View style={[s.pillChip, { backgroundColor: T.fill }]}>
            <Text style={s.pillChipTxt}>目标缺口 {targets.deficitTarget}</Text>
          </View>
        </View>
        <Text style={s.heroNote}>
          {deficit.note} · 日耗 {targets.tdee} · 基础代谢 {targets.bmr} · 运动不折算加餐
        </Text>
      </View>

      {/* 四营养 2×2 */}
      <View style={s.macroGrid}>
        <MacroCard label="蛋白质" eaten={intake.totals.protein} target={targets.macrosTarget.protein} color={T.P} />
        <MacroCard label="碳水" eaten={intake.totals.carb} target={targets.macrosTarget.carb} color={T.C} />
        <MacroCard label="脂肪" eaten={intake.totals.fat} target={targets.macrosTarget.fat} color={T.F} />
        <MacroCard label="膳食纤维" eaten={intake.totals.fiber} target={targets.macrosTarget.fiber} color={T.Fib} />
      </View>
      {overProtein ? (
        <Text style={s.overProteinNote}>
          已超 {proteinOverBy}g · 蛋白偏多
        </Text>
      ) : null}

      {/* 蛋白过量纠偏提示 */}
      {isProteinOverWarn(intake.totals.protein, targets.macrosTarget.protein) ? (
        <View style={s.warnCard}>
          <Text style={s.warnTitle}>蛋白够啦，别再猛加鸡胸了</Text>
          <Text style={s.warnBody}>
            当前蛋白 {Math.round(intake.totals.protein)}g（目标 {targets.macrosTarget.protein}g），多吃鸡胸不会多长肌肉，但热量会超。缺口偏大或睡前饿可加一杯无糖酸奶（约 120 千卡）。
          </Text>
        </View>
      ) : null}

      <QuickAdd />

      {/* 今日已吃（只属于该成员的份额） */}
      <View style={{ marginTop: 22 }}>
        <SectionTitle title={`今日已吃（只属于 ${profile.name} 的份额）`} sub={`${myMeals.length} 条`} />
        <View style={{ marginTop: 10, gap: 10 }}>
          {myMeals.length === 0 ? (
            <View style={[s.emptyCard, cardShadow]}>
              <Text style={s.emptyTxt}>今天还没记，先来一餐吧。</Text>
            </View>
          ) : (
            myMeals.map((m) => (
              <MealRow
                key={m.id}
                meal={m}
                memberIds={[profile.id]}
                profiles={app.profiles}
                lookup={lookup}
                onEdit={() => app.editEntry(m)}
                onDelete={() => app.deleteMealEntry(m.id)}
              />
            ))
          )}
        </View>
      </View>
    </>
  );
}

function TwoPersonView({
  profiles,
  meals,
  lookup,
  today,
  app,
}: {
  profiles: Profile[];
  meals: MealEntry[];
  lookup: Lookup;
  today: string;
  app: ReturnType<typeof useApp>;
}) {
  const cards = profiles.slice(0, 2).map((p) => {
    const { intake, targets } = app.getDailyFor(p.id, today);
    return {
      p,
      eaten: Math.round(intake.totals.kcal),
      budget: targets.dailyBudget,
      remain: remainingKcal(targets.dailyBudget, intake.totals.kcal),
      deficit: estimateDeficit(targets.tdee, intake.totals.kcal, hasDinnerLogged(meals, p.id, today)),
      protein: intake.totals.protein,
      proteinTarget: targets.macrosTarget.protein,
    };
  });
  const dayMeals = sortMeals(meals.filter((m) => m.date === today));
  const memberIds = profiles.map((p) => p.id);

  return (
    <>
      <View style={s.compareRow}>
        {cards.map((c) => (
          <View key={c.p.id} style={[s.compareCard, cardShadow]}>
            <View style={s.compareNameRow}>
              <View style={[s.dot, { backgroundColor: c.p.id === profiles[0].id ? T.brand : T.amber }]} />
              <Text style={s.compareName}>{c.p.name}</Text>
            </View>
            <Text style={s.compareRemainLabel}>还能吃</Text>
            <Text style={s.compareRemain}>{c.remain}</Text>
            <Text style={s.compareSub}>
              已吃 {c.eaten} / 预算 {c.budget}
            </Text>
            <Text style={s.compareDeficit}>缺口预计 +{c.deficit.kcal}</Text>
            <View style={{ marginTop: 10 }}>
              <Progress value={c.proteinTarget > 0 ? (c.protein / c.proteinTarget) * 100 : 0} color={T.P} height={7} />
            </View>
            <Text style={s.compareProtein}>
              蛋白 {Math.round(c.protein)} / {c.proteinTarget}g
            </Text>
          </View>
        ))}
      </View>

      <View style={{ marginTop: 22 }}>
        <SectionTitle title="今日双人账单明细" sub={`${dayMeals.length} 条`} />
        <View style={{ marginTop: 10, gap: 10 }}>
          {dayMeals.length === 0 ? (
            <View style={[s.emptyCard, cardShadow]}>
              <Text style={s.emptyTxt}>今天还没有任何记录。</Text>
            </View>
          ) : (
            dayMeals.map((m) => (
                <MealRow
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
    </>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: T.bg },
  scroll: { paddingHorizontal: 16, paddingTop: 18, paddingBottom: 112 },

  header: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  greeting: { fontSize: 20, fontWeight: '700', color: T.ink },
  headerSub: { fontSize: 13, color: T.sub, marginTop: 4 },
  mascotBtn: { width: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center' },

  switchRow: { paddingTop: 14, paddingBottom: 4, gap: 8 },
  pill: { height: 36, paddingHorizontal: 16, borderRadius: T.rPill, alignItems: 'center', justifyContent: 'center' },
  pillOn: { backgroundColor: T.ink },
  pillOff: { backgroundColor: T.card },
  pillTxt: { fontSize: 13, fontWeight: '700' },

  hero: { backgroundColor: T.card, borderRadius: T.rHero, padding: 20, marginTop: 12 },
  heroLabel: { fontSize: 13.5, color: T.sub, fontWeight: '600' },
  heroNum: { fontSize: 68, fontWeight: '800', color: T.ink, letterSpacing: -2, lineHeight: 74 },
  heroUnit: { fontSize: 15, color: T.sub, fontWeight: '600', marginLeft: 8, marginBottom: 12 },
  heroMetaRow: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 8 },
  heroMeta: { fontSize: 12.5, color: T.sub },
  heroPillRow: { flexDirection: 'row', gap: 8, marginTop: 16 },
  pillChip: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: T.rPill },
  pillChipTxt: { fontSize: 12.5, color: T.inkSoft, fontWeight: '700' },
  heroNote: { fontSize: 11.5, color: T.muted, marginTop: 10, lineHeight: 16 },

  macroGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 14 },
  macroCard: { width: '48%', flexGrow: 1, backgroundColor: T.card, borderRadius: T.rTile, padding: 14 },
  macroLabel: { fontSize: 12.5, color: T.sub, fontWeight: '600' },
  macroVal: { fontSize: 22, fontWeight: '800', color: T.ink, marginTop: 4, marginBottom: 10 },
  macroUnit: { fontSize: 12.5, color: T.muted, fontWeight: '600' },
  overProteinNote: { fontSize: 12.5, color: T.over, fontWeight: '700', marginTop: 8, marginLeft: 4 },

  warnCard: { backgroundColor: '#FBF3EA', borderRadius: T.rCard, padding: 16, marginTop: 14 },
  warnTitle: { fontSize: 14.5, fontWeight: '800', color: '#9A5B22' },
  warnBody: { fontSize: 12.5, color: '#7A5330', lineHeight: 19, marginTop: 6 },

  quickBtn: { flex: 1, minHeight: 62, backgroundColor: T.card, borderRadius: T.rTile, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6 },
  quickTxt: { fontSize: 12.5, fontWeight: '700', color: T.ink, textAlign: 'center' },

  sectionTitleRow: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' },
  sectionTitle: { fontSize: 15.5, fontWeight: '800', color: T.ink },
  sectionSub: { fontSize: 12, color: T.muted },

  entryCard: { backgroundColor: T.card, borderRadius: T.rCard, padding: 14 },
  entryTop: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  entryMeal: { fontSize: 14.5, fontWeight: '800', color: T.ink },
  tag: { backgroundColor: T.fill, borderRadius: T.rPill, paddingHorizontal: 9, paddingVertical: 4 },
  tagTxt: { fontSize: 11.5, color: T.inkSoft, fontWeight: '600' },
  entryLines: { fontSize: 12.5, color: T.sub, marginTop: 7, lineHeight: 18 },
  contribRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 6 },
  contrib: { fontSize: 12.5, color: T.inkSoft, fontWeight: '700' },
  actionRow: { flexDirection: 'row', gap: 8, marginTop: 10 },
  miniBtn: { paddingHorizontal: 14, paddingVertical: 7, borderRadius: T.rPill, backgroundColor: T.fill2 },
  miniTxt: { fontSize: 12.5, color: T.ink, fontWeight: '700' },

  emptyCard: { backgroundColor: T.card, borderRadius: T.rCard, padding: 18 },
  emptyTxt: { fontSize: 13, color: T.muted },

  compareRow: { flexDirection: 'row', gap: 10, marginTop: 12 },
  compareCard: { flex: 1, backgroundColor: T.card, borderRadius: T.rCard, padding: 14 },
  compareNameRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  compareName: { fontSize: 13.5, fontWeight: '800', color: T.ink },
  compareRemainLabel: { fontSize: 11.5, color: T.muted, marginTop: 8 },
  compareRemain: { fontSize: 30, fontWeight: '800', color: T.ink, lineHeight: 36 },
  compareSub: { fontSize: 11.5, color: T.sub, marginTop: 2 },
  compareDeficit: { fontSize: 11.5, color: T.brandDeep, fontWeight: '700', marginTop: 8 },
  compareProtein: { fontSize: 11, color: T.muted, marginTop: 6 },
});
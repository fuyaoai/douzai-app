import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet, ScrollView, Modal, SafeAreaView, Platform } from 'react-native';
import { T, cardShadow } from '../theme/tokens';
import { useApp } from '../state/AppContext';
import { Mascot, MASCOT_META } from '../components/Mascot';
import { computeMealForMember } from '@douzai/core';

// 分享组件：选择这顿饭「谁吃的 + 比例」，手动/语音/拍照共用
export interface AllocationPickerProps {
  mealType: 'breakfast' | 'lunch' | 'dinner' | 'snack';
  shareMode: 'solo' | 'ratio';
  selectedIds: string[];
  ratios: Record<string, number>; // 同 selectedIds 对应，solo 时忽略
  onChange: (next: { shareMode: 'solo' | 'ratio'; selectedIds: string[]; ratios: Record<string, number> }) => void;
  compact?: boolean;
}

export function AllocationPicker({ mealType, shareMode, selectedIds, ratios, onChange, compact }: AllocationPickerProps) {
  const { profiles, dinnerRatio } = useApp();
  const n = selectedIds.length || 1;

  const setMode = (m: 'solo' | 'ratio') => {
    if (m === 'solo') {
      const first = selectedIds[0] || profiles[0].id;
      onChange({ shareMode: 'solo', selectedIds: [first], ratios: { [first]: 1 } });
    } else {
      const ids = selectedIds.length >= 2 ? selectedIds : profiles.slice(0, 2).map((p) => p.id);
      const base: Record<string, number> = {};
      ids.forEach((id) => { base[id] = dinnerRatio[id] ?? 1 / ids.length; });
      const sum = Object.values(base).reduce((a, b) => a + b, 0) || 1;
      Object.keys(base).forEach((k) => { base[k] = Math.round((base[k] / sum) * 100) / 100; });
      // 修正四舍五入差额给第一个人
      const fixedSum = Object.values(base).reduce((a, b) => a + b, 0);
      if (ids.length && Math.abs(1 - fixedSum) > 0.001) base[ids[0]] = Math.round((base[ids[0]] + (1 - fixedSum)) * 100) / 100;
      onChange({ shareMode: 'ratio', selectedIds: ids, ratios: base });
    }
  };

  const togglePerson = (id: string) => {
    if (shareMode === 'solo') {
      onChange({ shareMode: 'solo', selectedIds: [id], ratios: { [id]: 1 } });
      return;
    }
    // ratio 模式支持勾两人或一人
    let nextIds: string[];
    if (selectedIds.includes(id)) {
      nextIds = selectedIds.filter((x) => x !== id);
      if (!nextIds.length) nextIds = [id];
    } else {
      nextIds = profiles.map((p) => p.id).filter((pid) => selectedIds.includes(pid) || pid === id);
    }
    const nextRatios: Record<string, number> = {};
    if (nextIds.length === 1) nextRatios[nextIds[0]] = 1;
    else {
      nextIds.forEach((pid) => {
        const prevOther = pid === id ? (dinnerRatio[pid] ?? 0.4) : ratios[pid];
        nextRatios[pid] = prevOther && prevOther < 1 ? prevOther : 1 / nextIds.length;
      });
      const sum = nextIds.reduce((s, k) => s + nextRatios[k], 0);
      nextIds.forEach((k) => { nextRatios[k] = Math.round((nextRatios[k] / sum) * 100) / 100; });
      const rSum = nextIds.reduce((s, k) => s + nextRatios[k], 0);
      nextRatios[nextIds[0]] = Math.round((nextRatios[nextIds[0]] + (1 - rSum)) * 100) / 100;
    }
    onChange({ shareMode: 'ratio', selectedIds: nextIds, ratios: nextRatios });
  };

  const adjustRatio = (id: string, deltaPct: number) => {
    if (shareMode !== 'ratio' || selectedIds.length < 2) return;
    const others = selectedIds.filter((x) => x !== id);
    const cur = Math.round((ratios[id] || 0) * 100);
    const nextVal = Math.max(0, Math.min(100, cur + deltaPct));
    const otherSumCur = others.reduce((s, o) => s + Math.round((ratios[o] || 0) * 100), 0) || 1;
    const nextRatios: Record<string, number> = { [id]: nextVal / 100 };
    let acc = nextVal;
    others.forEach((o, idx) => {
      if (idx === others.length - 1) {
        nextRatios[o] = (100 - acc) / 100;
      } else {
        const v = Math.round(((ratios[o] || 0) * 100 / otherSumCur) * (100 - nextVal));
        nextRatios[o] = v / 100;
        acc += v;
      }
    });
    onChange({ shareMode: 'ratio', selectedIds, ratios: nextRatios });
  };

  const setPreset = (p1: number) => {
    if (shareMode !== 'ratio' || selectedIds.length !== 2) return;
    onChange({ shareMode: 'ratio', selectedIds, ratios: { [selectedIds[0]]: p1 / 100, [selectedIds[1]]: (100 - p1) / 100 } });
  };

  return (
    <View style={{ backgroundColor: '#fff', borderRadius: T.rCard, padding: compact ? 14 : 16, marginTop: 10 }}>
      <Text style={{ fontSize: 14, fontWeight: '700', color: T.ink, marginBottom: 10 }}>这顿饭谁吃了？</Text>
      <View style={{ flexDirection: 'row', backgroundColor: T.fill, borderRadius: T.rPill, padding: 3, marginBottom: 12 }}>
        <TouchableOpacity accessibilityLabel="模式-单独吃" onPress={() => setMode('solo')} style={[s.modeBtn, shareMode === 'solo' && s.modeBtnOn]}>
          <Text style={[s.modeTxt, shareMode === 'solo' && { color: T.ink, fontWeight: '700' }]}>单独给某人记</Text>
        </TouchableOpacity>
        <TouchableOpacity accessibilityLabel="模式-一起吃" onPress={() => setMode('ratio')} style={[s.modeBtn, shareMode === 'ratio' && s.modeBtnOn]}>
          <Text style={[s.modeTxt, shareMode === 'ratio' && { color: T.ink, fontWeight: '700' }]}>一起吃（按比例分）</Text>
        </TouchableOpacity>
      </View>

      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {profiles.map((p) => {
          const on = selectedIds.includes(p.id);
          return (
            <TouchableOpacity key={p.id} accessibilityLabel={`成员-${p.name}`} onPress={() => togglePerson(p.id)}
              style={{ paddingHorizontal: 14, paddingVertical: 9, borderRadius: T.rPill, backgroundColor: on ? T.ink : T.fill2, flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <Text style={{ fontSize: 13, fontWeight: '600', color: on ? '#fff' : T.inkSoft }}>{p.name}</Text>
              {on && shareMode === 'ratio' && selectedIds.length > 1 && (
                <Text style={{ fontSize: 12, color: '#B6F2CE', fontWeight: '700' }}>{Math.round((ratios[p.id] || 0) * 100)}%</Text>
              )}
            </TouchableOpacity>
          );
        })}
      </View>

      {shareMode === 'ratio' && selectedIds.length >= 2 && (
        <View style={{ marginTop: 14, backgroundColor: T.fill2, borderRadius: 16, padding: 12 }}>
          {selectedIds.length === 2 && (
            <View style={{ flexDirection: 'row', gap: 8, marginBottom: 10 }}>
              {[50, 60, 70].map((v) => (
                <TouchableOpacity key={v} accessibilityLabel={`预设-${v}`} onPress={() => setPreset(v)} style={{ backgroundColor: '#fff', paddingHorizontal: 10, paddingVertical: 6, borderRadius: T.rPill }}>
                  <Text style={{ fontSize: 12, color: T.ink, fontWeight: '600' }}>{v}% / {100 - v}%</Text>
                </TouchableOpacity>
              ))}
              {mealType === 'dinner' && (
                <TouchableOpacity accessibilityLabel="用上次的晚饭比例" onPress={() => {
                  const a = selectedIds[0], b = selectedIds[1];
                  const ra = dinnerRatio[a] ?? 0.6, rb = dinnerRatio[b] ?? (1 - ra);
                  const sum = ra + rb || 1;
                  onChange({ shareMode: 'ratio', selectedIds, ratios: { [a]: ra / sum, [b]: rb / sum } });
                }} style={{ backgroundColor: T.brandSoft, paddingHorizontal: 10, paddingVertical: 6, borderRadius: T.rPill }}>
                  <Text style={{ fontSize: 12, color: T.brandDeep, fontWeight: '600' }}>按上次比例</Text>
                </TouchableOpacity>
              )}
            </View>
          )}
          {selectedIds.map((id) => {
            const p = profiles.find((x) => x.id === id);
            return (
              <View key={id} style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 5 }}>
                <Text style={{ fontSize: 13, color: T.ink, fontWeight: '600' }}>{p?.name} 吃了</Text>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                  <TouchableOpacity accessibilityLabel={`减少-${id}`} onPress={() => adjustRatio(id, -5)} style={s.stepBtn}><Text style={s.stepTxt}>−</Text></TouchableOpacity>
                  <Text style={{ fontSize: 16, fontWeight: '800', color: T.ink, minWidth: 44, textAlign: 'center' }}>{Math.round((ratios[id] || 0) * 100)}%</Text>
                  <TouchableOpacity accessibilityLabel={`增加-${id}`} onPress={() => adjustRatio(id, 5)} style={s.stepBtn}><Text style={s.stepTxt}>+</Text></TouchableOpacity>
                </View>
              </View>
            );
          })}
          <Text style={{ fontSize: 11.5, color: T.sub, marginTop: 6 }}>所有比例自动相加为 100%，晚餐比例会记为下次默认。</Text>
        </View>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  modeBtn: { flex: 1, height: 36, borderRadius: T.rPill, alignItems: 'center', justifyContent: 'center' },
  modeBtnOn: { backgroundColor: '#fff' },
  modeTxt: { fontSize: 12.5, color: T.sub, fontWeight: '500' },
  stepBtn: { width: 32, height: 32, borderRadius: 16, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' },
  stepTxt: { fontSize: 18, color: T.ink, fontWeight: '700', lineHeight: 20 },
});

// 确认/修改餐食底部弹层：三条录入路径（手动选食物、语音、拍照）统一在此确认克重与分账
export interface MealConfirmModalProps {
  unmatchedNames?: string[]; // 语音/拍照等路径未匹配到食物库的食材名，仅展示提醒
}

export function MealConfirmModal({ unmatchedNames }: MealConfirmModalProps = {}) {
  const { modal, closeModal, draft, setDraft, profiles, allFoods, saveDraftMeal, dinnerRatio, editingEntry, commitEntryWithLines } = useApp();
  const [shareMode, setShareMode] = React.useState<'solo' | 'ratio'>('solo');
  const [selectedIds, setSelectedIds] = React.useState<string[]>([profiles[0].id]);
  const [ratios, setRatios] = React.useState<Record<string, number>>({ [profiles[0].id]: 1 });
  const [errMsg, setErrMsg] = React.useState('');

  React.useEffect(() => {
    if (modal !== 'confirmDraft') return;
    if (editingEntry) {
      setShareMode(editingEntry.shareMode === 'ratio' ? 'ratio' : 'solo');
      const ids = editingEntry.allocations.map((a) => a.memberId);
      setSelectedIds(ids.length ? ids : [profiles[0].id]);
      const r: Record<string, number> = {};
      editingEntry.allocations.forEach((a) => { if (a.ratio !== undefined) r[a.memberId] = a.ratio; });
      if (!Object.keys(r).length) ids.forEach((id) => { r[id] = 1 / (ids.length || 1); });
      setRatios(r);
    } else {
      // 晚饭默认进入双人按比例（方便老大对象共同吃晚饭）；早餐午餐默认单人
      if (draft?.mealType === 'dinner') {
        setShareMode('ratio');
        const ids = profiles.slice(0, 2).map((p) => p.id);
        setSelectedIds(ids);
        setRatios(dinnerRatio);
      } else {
        setShareMode('solo');
        setSelectedIds([profiles[0].id]);
        setRatios({ [profiles[0].id]: 1 });
      }
    }
    setErrMsg('');
  }, [modal, editingEntry, draft?.mealType]);

  if (modal !== 'confirmDraft' || !draft) return null;

  const lookup = (id: string) => allFoods.find((f) => f.id === id);
  const perOfLine = (l: any) => lookup(l.foodId)?.per100g || l.tempPer100g || { kcal: 130, protein: 8, fat: 6, carb: 12, fiber: 1.5 };
  const totalRef = (mFactor: number, memberId?: string) => {
    let kcal = 0, protein = 0, fat = 0, carb = 0, fiber = 0;
    draft.lines.forEach((l) => {
      const p = perOfLine(l);
      const k = (l.grams * mFactor) / 100;
      kcal += p.kcal * k; protein += p.protein * k; fat += p.fat * k; carb += p.carb * k; fiber += p.fiber * k;
    });
    return { kcal: Math.round(kcal), protein: Math.round(protein * 10) / 10, fat: Math.round(fat * 10) / 10, carb: Math.round(carb * 10) / 10, fiber: Math.round(fiber * 10) / 10 };
  };

  // 预估单人参考热量：solo 时全额；ratio 时汇总全额（表格行展示整份克重热量）
  const sumFactor = 1;

  const onConfirm = () => {
    if (editingEntry) {
      const alloc = selectedIds.map((id) => shareMode === 'solo' ? { memberId: id } : { memberId: id, ratio: ratios[id] ?? 0 });
      const r = commitEntryWithLines(editingEntry.id, { shareMode, lines: draft.lines, allocations: alloc });
      if (!r.ok) { setErrMsg(r.errors.join('；')); return; }
      closeModal();
      return;
    }
    const alloc = selectedIds.map((id) => shareMode === 'solo' ? { memberId: id } : { memberId: id, ratio: ratios[id] ?? 0 });
    const r = saveDraftMeal({ shareMode, allocations: alloc });
    if (!r.ok) { setErrMsg(r.errors.join('；')); return; }
  };

  const mealNames: Record<string, string> = { breakfast: '早餐', lunch: '午餐', dinner: '晚餐', snack: '加餐' };

  return (
    <Modal visible transparent animationType="slide" onRequestClose={closeModal}>
      <View style={{ flex: 1, backgroundColor: 'rgba(25,30,26,0.38)', justifyContent: 'flex-end' }}>
        <View style={{ backgroundColor: T.bg, borderTopLeftRadius: T.rSheet, borderTopRightRadius: T.rSheet, maxHeight: '92%', flex: 1 }}>
          <View style={{ width: 38, height: 5, borderRadius: 3, backgroundColor: '#D8D8D1', alignSelf: 'center', marginTop: 10 }} />
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, paddingVertical: 12 }}>
            <TouchableOpacity accessibilityLabel="关闭确认页" onPress={closeModal} style={{ width: 34, height: 34, borderRadius: 17, backgroundColor: T.fill, alignItems: 'center', justifyContent: 'center' }}><Text style={{ color: T.ink, fontSize: 16 }}>×</Text></TouchableOpacity>
            <View style={{ alignItems: 'center' }}>
              <Text style={{ fontSize: 17, fontWeight: '700', color: T.ink }}>{editingEntry ? '修改记录与分餐' : `确认${mealNames[draft.mealType]}营养`}</Text>
              <Text style={{ fontSize: 12, color: T.sub, marginTop: 2 }}>核对克重和谁吃了，营养由食物库计算</Text>
            </View>
            <View style={{ width: 34 }} />
          </View>

          <ScrollView contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 24 }} keyboardShouldPersistTaps="handled">
            {unmatchedNames && unmatchedNames.length ? (
              <Text accessibilityLabel="确认页未匹配食物提示" style={{ fontSize: 12, color: T.amber, lineHeight: 18, backgroundColor: '#fff', borderRadius: T.rCard, padding: 12, marginBottom: 8 }}>
                以下食物暂未自动入库：{unmatchedNames.join('、')}，可先手动调整或稍后在手动选食物里补充
              </Text>
            ) : null}
            {draft.lines.map((line, idx) => {
              const f = lookup(line.foodId);
              const per = perOfLine(line);
              const kcal = Math.round(per.kcal * line.grams / 100);
              return (
                <View key={line.foodId + idx} style={{ backgroundColor: '#fff', borderRadius: T.rCard, padding: 14, marginBottom: 8 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                    <View style={{ flex: 1 }}>
                      <Text style={{ fontSize: 14.5, fontWeight: '700', color: T.ink }}>{f ? f.name : (line.customName || '临时食材')}</Text>
                      <Text style={{ fontSize: 12, color: f ? T.sub : T.amber, marginTop: 3 }}>{f ? (line.note || f.category || '') : `未在食物库找到 · 暂按 ${Math.round(per.kcal)} 千卡/100g 估，可点下方改`}</Text>
                    </View>
                    <Text style={{ fontSize: 20, fontWeight: '800', color: T.ink }}>{kcal}<Text style={{ fontSize: 11, color: T.muted, fontWeight: '500' }}> 千卡</Text></Text>
                    {draft.lines.length > 1 && (
                      <TouchableOpacity accessibilityLabel={`移除该项-${line.foodId}-${idx}`} onPress={() => setDraft({ ...draft, lines: draft.lines.filter((_, i) => i !== idx) })} style={{ marginLeft: 10, width: 28, height: 28, borderRadius: 14, backgroundColor: T.fill, alignItems: 'center', justifyContent: 'center' }}>
                        <Text style={{ fontSize: 14, color: T.sub, fontWeight: '700' }}>×</Text>
                      </TouchableOpacity>
                    )}
                  </View>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 12 }}>
                    <TouchableOpacity accessibilityLabel={`减克-${line.foodId}-${idx}`} onPress={() => setDraft({ ...draft, lines: draft.lines.map((l, i) => i === idx ? { ...l, grams: Math.max(5, l.grams - 10) } : l) })} style={s.stepBtn}><Text style={s.stepTxt}>−</Text></TouchableOpacity>
                    <View style={{ backgroundColor: T.fill2, borderRadius: T.rPill, paddingHorizontal: 12, paddingVertical: 7 }}><Text style={{ fontWeight: '700', color: T.ink }}>{line.grams} g</Text></View>
                    <TouchableOpacity accessibilityLabel={`加克-${line.foodId}-${idx}`} onPress={() => setDraft({ ...draft, lines: draft.lines.map((l, i) => i === idx ? { ...l, grams: l.grams + 10 } : l) })} style={s.stepBtn}><Text style={s.stepTxt}>+</Text></TouchableOpacity>
                    {!f && [50, 130, 200, 300].map((kc) => (
                        <TouchableOpacity key={kc} accessibilityLabel={`改热量-${line.foodId}-${kc}`} onPress={() => setDraft({ ...draft, lines: draft.lines.map((l, i) => i === idx ? { ...l, tempPer100g: { ...per, kcal: kc } } : l) })} style={{ backgroundColor: Math.round(per.kcal) === kc ? T.ink : T.amberSoft, borderRadius: T.rPill, paddingHorizontal: 8, paddingVertical: 7 }}>
                          <Text style={{ fontSize: 11, color: Math.round(per.kcal) === kc ? '#fff' : T.amber, fontWeight: '700' }}>{kc}卡/百克</Text>
                        </TouchableOpacity>
                      ))}
                      {f?.units.map((u) => (
                      <TouchableOpacity key={u.label} onPress={() => setDraft({ ...draft, lines: draft.lines.map((l, i) => i === idx ? { ...l, grams: u.grams } : l) })} style={{ backgroundColor: line.grams === u.grams ? T.ink : T.fill, borderRadius: T.rPill, paddingHorizontal: 10, paddingVertical: 7 }}>
                        <Text style={{ fontSize: 11.5, color: line.grams === u.grams ? '#fff' : T.inkSoft, fontWeight: '600' }}>{u.label}</Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                </View>
              );
            })}

            <AllocationPicker
              mealType={draft.mealType}
              shareMode={shareMode}
              selectedIds={selectedIds}
              ratios={ratios}
              onChange={(next) => { setShareMode(next.shareMode); setSelectedIds(next.selectedIds); setRatios(next.ratios); }}
            />

            {/* 分配预览：一眼看到两个人各自吃到多少千卡 */}
            <View style={{ backgroundColor: T.brandSoft, borderRadius: T.rCard, padding: 16, marginTop: 12 }}>
              <Text style={{ fontSize: 13, fontWeight: '700', color: T.brandDeep, marginBottom: 8 }}>分账预览（各自计入各自的一天）</Text>
              {profiles.map((p) => {
                if (!selectedIds.includes(p.id)) return null;
                const factor = shareMode === 'solo' ? 1 : (ratios[p.id] || 0);
                const m = totalRef(factor, p.id);
                return (
                  <View key={p.id} style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 4 }}>
                    <Text style={{ fontSize: 13.5, fontWeight: '600', color: T.ink }}>{p.name}{shareMode === 'ratio' && selectedIds.length > 1 ? `（${Math.round(factor * 100)}%）` : ''}</Text>
                    <Text style={{ fontSize: 13.5, fontWeight: '700', color: T.ink }}>{m.kcal} 千卡 · 蛋白 {Math.round(m.protein)}g</Text>
                  </View>
                );
              })}
              {errMsg ? <Text style={{ color: T.over, fontSize: 12.5, marginTop: 8 }}>{errMsg}</Text> : null}
            </View>
          </ScrollView>

          <View style={{ padding: 16, paddingBottom: 30, backgroundColor: T.bg, borderTopWidth: 1, borderTopColor: T.hairline }}>
            <TouchableOpacity accessibilityLabel="确认入账按钮" onPress={onConfirm} style={{ height: 52, borderRadius: T.rPill, backgroundColor: T.ink, alignItems: 'center', justifyContent: 'center' }}>
              <Text style={{ color: '#fff', fontSize: 16, fontWeight: '700' }}>{editingEntry ? '保存修改' : '确认入账'}</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
}

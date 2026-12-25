import React from 'react';
import {
  KeyboardAvoidingView, Modal, Platform, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View,
} from 'react-native';
import { useApp } from '../../state/AppContext';
import { T, cardShadow } from '../../theme/tokens';
import { makeCustomFoodFromLabel } from '@douzai/core';
import { computeLabel, LabelBasis, LabelFormValues } from './customFoodMath';

export interface CustomFoodModalProps {
  visible: boolean;
  onClose: () => void;
  onAdded?: (foodId: string) => void;
}

interface NumField {
  key: 'kcal' | 'protein' | 'fat' | 'carb' | 'fiber';
  label: string;
  unit: string;
  a11y: string;
}

const NUM_FIELDS: NumField[] = [
  { key: 'kcal', label: '能量', unit: '千卡', a11y: '自定义食物千卡' },
  { key: 'protein', label: '蛋白质', unit: 'g', a11y: '自定义食物蛋白质' },
  { key: 'fat', label: '脂肪', unit: 'g', a11y: '自定义食物脂肪' },
  { key: 'carb', label: '碳水', unit: 'g', a11y: '自定义食物碳水' },
  { key: 'fiber', label: '膳食纤维', unit: 'g', a11y: '自定义食物膳食纤维' },
];

const EMPTY_NUM: Record<NumField['key'], string> = {
  kcal: '',
  protein: '',
  fat: '',
  carb: '',
  fiber: '',
};

/** 手动新建自定义食物弹层：用户手输营养标示（每 100g 或每份），生成自定义 FoodItem 入库。 */
export function CustomFoodModal({ visible, onClose, onAdded }: CustomFoodModalProps) {
  const app = useApp();

  const [name, setName] = React.useState('');
  const [basis, setBasis] = React.useState<LabelBasis>('100g');
  const [servingGrams, setServingGrams] = React.useState('');
  const [nums, setNums] = React.useState(EMPTY_NUM);
  const [error, setError] = React.useState<string | null>(null);

  const setNum = (key: NumField['key'], v: string) => {
    setNums((prev) => ({ ...prev, [key]: v }));
    setError(null);
  };

  const reset = () => {
    setName('');
    setBasis('100g');
    setServingGrams('');
    setNums(EMPTY_NUM);
    setError(null);
  };

  const handleClose = () => {
    reset();
    onClose();
  };

  const handleSave = () => {
    const values: LabelFormValues = {
      basis,
      servingGrams,
      kcal: nums.kcal,
      protein: nums.protein,
      fat: nums.fat,
      carb: nums.carb,
      fiber: nums.fiber,
    };
    const result = computeLabel(values);

    const cleanName = name.trim();
    if (!cleanName) {
      setError('请填写食品名称，如「XX牌全麦吐司」');
      return;
    }
    if (!result.valid) {
      setError(result.errors[0] || '请检查填写内容');
      return;
    }

    const defaultGrams = basis === 'serving' ? result.servingGrams : 100;
    const food = makeCustomFoodFromLabel(cleanName, result.per100g, defaultGrams);
    app.addCustomFood(food);

    if (onAdded) {
      onAdded(food.id);
      handleClose();
      return;
    }
    app.startDraft({
      mealType: 'dinner',
      lines: [{ foodId: food.id, grams: food.defaultGrams }],
      source: 'manual',
    });
    onClose();
  };

  const result = computeLabel({
    basis,
    servingGrams,
    kcal: nums.kcal,
    protein: nums.protein,
    fat: nums.fat,
    carb: nums.carb,
    fiber: nums.fiber,
  });
  const showMismatch = result.valid && result.kcalMismatch;

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={handleClose}>
      <View style={styles.backdrop}>
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.kav}>
          <View style={[styles.card, cardShadow]}>
            <ScrollView
              contentContainerStyle={styles.scrollContent}
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
            >
              <View style={styles.headerRow}>
                <Text style={styles.title}>新建自定义食物</Text>
                <TouchableOpacity
                  style={styles.closeBtn}
                  onPress={handleClose}
                  accessibilityLabel="关闭自定义食物弹层"
                >
                  <Text style={styles.closeText}>关闭</Text>
                </TouchableOpacity>
              </View>
              <Text style={styles.subtitle}>照着包装营养标示填，存进食物库后本餐直接可用。</Text>

              {/* 名称 */}
              <Text style={styles.fieldLabel}>食品名称</Text>
              <TextInput
                style={styles.input}
                value={name}
                onChangeText={(v) => {
                  setName(v);
                  setError(null);
                }}
                placeholder="如：XX牌全麦吐司"
                placeholderTextColor={T.muted}
                accessibilityLabel="自定义食物名称"
              />

              {/* 标示基准 */}
              <Text style={styles.fieldLabel}>营养标示基准</Text>
              <View style={styles.segment}>
                <TouchableOpacity
                  style={[styles.segmentBtn, basis === '100g' && styles.segmentBtnOn]}
                  onPress={() => setBasis('100g')}
                  accessibilityLabel="自定义食物基准-每100g"
                >
                  <Text style={[styles.segmentText, basis === '100g' && styles.segmentTextOn]}>每 100g</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.segmentBtn, basis === 'serving' && styles.segmentBtnOn]}
                  onPress={() => setBasis('serving')}
                  accessibilityLabel="自定义食物基准-每份"
                >
                  <Text style={[styles.segmentText, basis === 'serving' && styles.segmentTextOn]}>每份</Text>
                </TouchableOpacity>
              </View>

              {basis === 'serving' && (
                <>
                  <Text style={styles.fieldLabel}>每份多少克</Text>
                  <View style={styles.unitInputWrap}>
                    <TextInput
                      style={styles.unitInput}
                      value={servingGrams}
                      onChangeText={(v) => {
                        setServingGrams(v);
                        setError(null);
                      }}
                      keyboardType="numeric"
                      placeholder="如 40"
                      placeholderTextColor={T.muted}
                      accessibilityLabel="自定义食物每份克数"
                    />
                    <Text style={styles.unitSuffix}>g</Text>
                  </View>
                </>
              )}

              {/* 营养数值 */}
              <Text style={styles.fieldLabel}>营养成分（按所选基准填写）</Text>
              {NUM_FIELDS.map((f) => (
                <View key={f.key} style={styles.numRow}>
                  <Text style={styles.numLabel}>{f.label}</Text>
                  <View style={styles.numInputWrap}>
                    <TextInput
                      style={styles.numInput}
                      value={nums[f.key]}
                      onChangeText={(v) => setNum(f.key, v)}
                      keyboardType="numeric"
                      placeholder="0"
                      placeholderTextColor={T.muted}
                      accessibilityLabel={f.a11y}
                    />
                    <Text style={styles.numUnit}>{f.unit}</Text>
                  </View>
                </View>
              ))}

              {showMismatch && (
                <View style={styles.hintBox}>
                  <Text style={styles.hintText}>热量与三大营养换算略有差异，已按你填写的千卡记录</Text>
                </View>
              )}

              {error && <Text style={styles.errorText}>{error}</Text>}

              <TouchableOpacity
                style={styles.saveBtn}
                onPress={handleSave}
                accessibilityLabel="保存自定义食物"
              >
                <Text style={styles.saveText}>保存并加入本餐</Text>
              </TouchableOpacity>
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(31,36,32,0.45)', justifyContent: 'flex-end' },
  kav: { maxHeight: '92%' },
  card: {
    backgroundColor: T.card,
    borderTopLeftRadius: T.rCard,
    borderTopRightRadius: T.rCard,
    borderBottomLeftRadius: T.rCard,
    borderBottomRightRadius: T.rCard,
    margin: 12,
    paddingBottom: 6,
  },
  scrollContent: { paddingHorizontal: 18, paddingTop: 18, paddingBottom: 20 },
  headerRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  title: { fontSize: 20, fontWeight: '800', color: T.ink },
  closeBtn: { paddingHorizontal: 13, paddingVertical: 7, backgroundColor: T.fill, borderRadius: T.rPill },
  closeText: { color: T.ink, fontWeight: '600', fontSize: 13 },
  subtitle: { fontSize: 12.5, color: T.sub, marginTop: 6, marginBottom: 14 },

  fieldLabel: { fontSize: 12.5, fontWeight: '700', color: T.inkSoft, marginTop: 12, marginBottom: 7 },
  input: { height: 46, backgroundColor: T.fill2, borderRadius: 16, paddingHorizontal: 14, color: T.ink, fontSize: 14 },

  segment: { flexDirection: 'row', backgroundColor: T.fill, borderRadius: T.rPill, padding: 4 },
  segmentBtn: { flex: 1, height: 38, borderRadius: T.rPill, alignItems: 'center', justifyContent: 'center' },
  segmentBtnOn: { backgroundColor: T.ink },
  segmentText: { fontSize: 13, fontWeight: '600', color: T.sub },
  segmentTextOn: { color: '#fff', fontWeight: '700' },

  unitInputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: T.fill2,
    borderRadius: 16,
    paddingHorizontal: 14,
    height: 46,
  },
  unitInput: { flex: 1, fontSize: 15, fontWeight: '700', color: T.ink, padding: 0 },
  unitSuffix: { fontSize: 14, color: T.sub, fontWeight: '600', marginLeft: 6 },

  numRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 9 },
  numLabel: { width: 72, fontSize: 13.5, color: T.inkSoft, fontWeight: '600' },
  numInputWrap: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: T.fill2,
    borderRadius: 14,
    paddingHorizontal: 12,
    height: 44,
  },
  numInput: { flex: 1, fontSize: 15, fontWeight: '700', color: T.ink, padding: 0, textAlign: 'right' },
  numUnit: { fontSize: 13, color: T.sub, fontWeight: '600', marginLeft: 6, minWidth: 28, textAlign: 'right' },

  hintBox: { marginTop: 10, backgroundColor: T.amberSoft, borderRadius: 14, paddingHorizontal: 12, paddingVertical: 10 },
  hintText: { fontSize: 12, color: T.amber, lineHeight: 18 },
  errorText: { marginTop: 10, fontSize: 12.5, color: T.over, fontWeight: '600' },

  saveBtn: { marginTop: 16, height: 52, borderRadius: T.rPill, backgroundColor: T.ink, alignItems: 'center', justifyContent: 'center' },
  saveText: { color: '#fff', fontSize: 16, fontWeight: '700' },
});

// default 导出保留兼容旧引用；新代码请用命名导入 { CustomFoodModal }
export default CustomFoodModal;

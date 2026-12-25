import React, { useState } from 'react';
import {
  Image, Modal, SafeAreaView, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View,
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { parseMealImageWithLlm, ParsedFoodDraft } from '@douzai/core';
import { useApp } from '../../state/AppContext';
import { Mascot } from '../../components/Mascot';
import { T, cardShadow } from '../../theme/tokens';
import { buildLabelCustomFood, inferMealType, mapFoodDrafts } from './photoDraft';

export type PhotoMode = 'food' | 'label';

export default function PhotoCaptureModal() {
  const app = useApp();
  const [mode, setMode] = useState<PhotoMode>('food');
  const [imageUri, setImageUri] = useState<string | null>(null);
  const [dataUrl, setDataUrl] = useState<string | null>(null);
  const [hint, setHint] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [unmatchedNames, setUnmatchedNames] = useState<string[]>([]);
  const [draftsPreview, setDraftsPreview] = useState<ParsedFoodDraft[] | null>(null);

  if (app.modal !== 'photo') return null;

  const resetResult = () => {
    setError(null);
    setUnmatchedNames([]);
    setDraftsPreview(null);
  };

  const pickImage = async (fromCamera: boolean) => {
    if (loading) return;
    resetResult();
    try {
      if (fromCamera) {
        const perm = await ImagePicker.requestCameraPermissionsAsync();
        if (!perm.granted) {
          setError('相机权限未开启，请允许相机权限或改用相册选图。');
          return;
        }
      }
      const res = fromCamera
        ? await ImagePicker.launchCameraAsync({ quality: 0.7, base64: true })
        : await ImagePicker.launchImageLibraryAsync({ quality: 0.7, base64: true });
      if (res.canceled || !res.assets?.[0]) return;
      const asset = res.assets[0];
      setImageUri(asset.uri);
      setDataUrl(asset.base64 ? `data:image/jpeg;base64,${asset.base64}` : asset.uri);
    } catch (e: any) {
      setError(`选图失败：${e?.message || String(e)}`);
    }
  };

  const submitDrafts = (items: ParsedFoodDraft[], note?: string) => {
    const mealType = inferMealType(new Date().getHours());
    if (mode === 'food') {
      const { lines, unmatchedNames: unmatched } = mapFoodDrafts(items, app.allFoods);
      setUnmatchedNames(unmatched);
      setDraftsPreview(items);
      if (!lines.length) {
        setError(unmatched.length
          ? `未能在本地食物库找到：${unmatched.join('、')}。请改用手动录入搜索添加。`
          : '没有识别到可入账的食物，请重拍或改用手动录入。');
        return;
      }
      app.startDraft({ mealType, lines, source: 'photoFood', note: note || undefined });
      resetResult();
      return;
    }
    try {
      const food = buildLabelCustomFood(items);
      app.addCustomFood(food);
      app.startDraft({
        mealType,
        lines: [{ foodId: food.id, grams: food.defaultGrams }],
        source: 'photoLabel',
        note: note || undefined,
      });
      resetResult();
    } catch (e: any) {
      setError(e?.message || String(e));
    }
  };

  const handleParse = async () => {
    if (loading) return;
    resetResult();
    if (!app.llmSettings.apiKey?.trim()) {
      setError('尚未配置大模型 API Key，请到『我的 → AI 大模型设置』填写你的 Key');
      return;
    }
    if (!dataUrl) {
      setError('请先拍照或从相册选择一张图片');
      return;
    }
    setLoading(true);
    try {
      const items = await parseMealImageWithLlm(app.llmSettings, dataUrl, mode);
      submitDrafts(items, hint.trim() || undefined);
    } catch (e: any) {
      setError(e?.message || String(e));
    } finally {
      setLoading(false);
    }
  };

  const handleClose = () => {
    if (loading) return;
    resetResult();
    app.closeModal();
  };

  return (
    <Modal visible animationType="slide" onRequestClose={handleClose}>
      <SafeAreaView style={styles.safe}>
        <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
          <View style={styles.headerRow}>
            <Text style={styles.title}>拍照记饮食</Text>
            <TouchableOpacity style={styles.closeBtn} onPress={handleClose} disabled={loading} accessibilityLabel="关闭拍照弹层">
              <Text style={styles.closeText}>关闭</Text>
            </TouchableOpacity>
          </View>

          <View style={styles.segment}>
            {(['food', 'label'] as const).map((m) => (
              <TouchableOpacity
                key={m}
                style={[styles.segmentBtn, mode === m && styles.segmentBtnActive]}
                onPress={() => { setMode(m); resetResult(); }}
                disabled={loading}
                accessibilityLabel={m === 'food' ? '切换到拍食物实物' : '切换到拍营养标签'}
              >
                <Text style={[styles.segmentText, mode === m && styles.segmentTextActive]}>
                  {m === 'food' ? '拍食物实物' : '拍营养标签'}
                </Text>
              </TouchableOpacity>
            ))}
          </View>

          <Text style={styles.desc}>
            {mode === 'food'
              ? '拍食物实物：AI 估食材和克重，克重与营养由本地食物库代码计算。拍实物热量估算有 ±20–35% 误差，请核对克重。'
              : '拍营养标签：拍包装食品背面的营养成分表，自动读取每 100g 千卡/蛋白/脂肪/碳水/纤维（千焦自动换算千卡），生成自定义包装食品。'}
          </Text>

          <View style={[styles.card, cardShadow]}>
            {imageUri ? (
              <Image source={{ uri: imageUri }} style={styles.preview} resizeMode="cover" />
            ) : (
              <View style={[styles.preview, styles.previewEmpty]}>
                <Text style={styles.muted}>{mode === 'food' ? '拍一张餐盘或食材照片' : '对准营养成分表正面，保持文字清晰'}</Text>
              </View>
            )}
            <View style={styles.pickRow}>
              <TouchableOpacity style={styles.secondaryBtn} onPress={() => pickImage(true)} disabled={loading} accessibilityLabel="photo-take-camera">
                <Text style={styles.secondaryText}>拍照</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.secondaryBtn} onPress={() => pickImage(false)} disabled={loading} accessibilityLabel="photo-pick-library">
                <Text style={styles.secondaryText}>从相册选择</Text>
              </TouchableOpacity>
            </View>
            <TextInput
              style={styles.input}
              placeholder="补充说明（可选），如：大概吃了一小碗"
              placeholderTextColor={T.muted}
              value={hint}
              onChangeText={setHint}
              editable={!loading}
              accessibilityLabel="photo-hint-input"
            />
            <TouchableOpacity style={[styles.primaryBtn, loading && styles.disabledBtn]} onPress={handleParse} disabled={loading} accessibilityLabel="photo-start-parse">
              <Text style={styles.primaryText}>{loading ? '识别中…' : '开始识别'}</Text>
            </TouchableOpacity>
          </View>

          {loading && (
            <View style={[styles.card, cardShadow, styles.loadingBox]}>
              <Mascot kind={app.mascotKind} mood="listen" size={88} />
              <Text style={styles.loadingText}>AI 正在看图，约需 10–30 秒…</Text>
            </View>
          )}

          {error && (
            <View style={styles.errorBox}>
              <Text style={styles.errorText}>{error}</Text>
              {error.includes('API Key') && (
                <TouchableOpacity
                  style={styles.secondaryBtn}
                  onPress={() => { resetResult(); app.setActiveTab('me'); app.closeModal(); }}
                  accessibilityLabel="photo-go-config-api"
                >
                  <Text style={styles.secondaryText}>去配置 API</Text>
                </TouchableOpacity>
              )}
            </View>
          )}

          {unmatchedNames.length > 0 && (
            <View style={styles.card}>
              <Text style={styles.errorText}>未匹配到本地食物库（建议手动搜索添加）：{unmatchedNames.join('、')}</Text>
            </View>
          )}
          {draftsPreview && mode === 'label' && !error && (
            <View style={styles.card}>
              <Text style={styles.muted}>已读取营养标签并生成自定义食品，请在确认页核对后入账。</Text>
            </View>
          )}
        </ScrollView>
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: T.bg },
  container: { padding: 20, paddingBottom: 112 },
  headerRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 },
  title: { fontSize: 24, fontWeight: '800', color: T.ink },
  closeBtn: { paddingHorizontal: 14, paddingVertical: 8, backgroundColor: T.fill, borderRadius: T.rPill },
  closeText: { color: T.ink, fontWeight: '600' },
  segment: { flexDirection: 'row', backgroundColor: T.fill, borderRadius: T.rPill, padding: 4, marginBottom: 12 },
  segmentBtn: { flex: 1, height: 40, borderRadius: T.rPill, alignItems: 'center', justifyContent: 'center' },
  segmentBtnActive: { backgroundColor: T.card },
  segmentText: { color: T.sub, fontWeight: '600' },
  segmentTextActive: { color: T.ink, fontWeight: '800' },
  desc: { fontSize: 13, lineHeight: 20, color: T.sub, marginBottom: 16 },
  card: { backgroundColor: T.card, borderRadius: T.rCard, padding: 16, marginBottom: 14 },
  preview: { width: '100%', height: 210, borderRadius: 18, marginBottom: 14 },
  previewEmpty: { backgroundColor: T.fill2, alignItems: 'center', justifyContent: 'center', padding: 20 },
  muted: { color: T.sub, fontSize: 13, lineHeight: 20 },
  pickRow: { flexDirection: 'row', gap: 10, marginBottom: 12 },
  secondaryBtn: { flex: 1, height: 44, borderRadius: T.rPill, backgroundColor: T.fill, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 14 },
  secondaryText: { color: T.ink, fontWeight: '700' },
  input: { height: 46, backgroundColor: T.fill2, borderRadius: 16, paddingHorizontal: 14, color: T.ink, marginBottom: 14 },
  primaryBtn: { height: 50, borderRadius: T.rPill, backgroundColor: T.ink, alignItems: 'center', justifyContent: 'center' },
  disabledBtn: { opacity: 0.5 },
  primaryText: { color: '#FFFFFF', fontSize: 16, fontWeight: '700' },
  loadingBox: { alignItems: 'center' },
  loadingText: { marginTop: 8, color: T.ink, fontWeight: '600' },
  errorBox: { backgroundColor: T.overSoft, borderRadius: T.rCard, padding: 16, marginBottom: 14 },
  errorText: { color: T.over, fontSize: 14, lineHeight: 20, marginBottom: 8 },
});

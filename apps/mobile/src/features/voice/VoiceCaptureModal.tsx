import React from 'react';
import {
  View, Text, TextInput, TouchableOpacity, ScrollView, StyleSheet, Modal, SafeAreaView,
} from 'react-native';
import { parseMealTextWithLlm, matchFoodIdSmart, resolveDraftToFood, type IngredientLine, type MealType } from '@douzai/core';
import { useApp } from '../../state/AppContext';
import { Mascot } from '../../components/Mascot';
import { T, cardShadow } from '../../theme/tokens';
import { transcribeAudioFile } from '../../services/asr';

const SAMPLE_TEXT = '晚上我和对象一起吃了 400 克鸡胸肉、300 克米饭和 300 克菠菜';
const PREVIEW_NOTICE = '当前预览环境未启用手机麦克风录音文件，已为你填入示例语音文本，你可以直接修改后点下方「AI 拆解」体验真实大模型拆解；安装到手机后开启麦克风权限即可真声录入';

function inferMealType(text: string): MealType {
  if (/早饭|早餐|早上|清晨/.test(text)) return 'breakfast';
  if (/午饭|午餐|中午/.test(text)) return 'lunch';
  if (/加餐|零食|夜宵|下午茶/.test(text)) return 'snack';
  return 'dinner';
}

function formatMmss(totalSeconds: number): string {
  const total = Math.max(0, Math.floor(totalSeconds));
  const mm = String(Math.floor(total / 60)).padStart(2, '0');
  const ss = String(total % 60).padStart(2, '0');
  return `${mm}:${ss}`;
}

export default function VoiceCaptureModal() {
  const app = useApp();
  const [recording, setRecording] = React.useState(false);
  const [seconds, setSeconds] = React.useState(0);
  const [waveTick, setWaveTick] = React.useState(0);
  const [text, setText] = React.useState('');
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState('');
  const [notice, setNotice] = React.useState('');
  const [unmatched, setUnmatched] = React.useState<string[]>([]);
  const timerRef = React.useRef<ReturnType<typeof setInterval> | null>(null);

  React.useEffect(() => {
    if (app.modal !== 'voice') {
      if (timerRef.current) clearInterval(timerRef.current);
      timerRef.current = null;
      setRecording(false);
      setSeconds(0);
      setError('');
      setNotice('');
      setUnmatched([]);
      setBusy(false);
    }
  }, [app.modal]);

  React.useEffect(() => {
    return () => { if (timerRef.current) clearInterval(timerRef.current); };
  }, []);

  if (app.modal !== 'voice') return null;

  const stopTimer = () => {
    if (timerRef.current) clearInterval(timerRef.current);
    timerRef.current = null;
  };

  const onToggleRecord = () => {
    setError('');
    if (recording) {
      stopTimer();
      setRecording(false);
      // 预览环境拿不到真实录音文件：诚实提示并仅在输入框为空时填入示例文本
      setNotice(PREVIEW_NOTICE);
      setText((prev) => (prev.trim() ? prev : SAMPLE_TEXT));

      // 原生录音分支预留：安装到手机并接入 expo-audio 后，拿到真实 audioUri 时改为：
      // const audioUri = await stopNativeRecording();
      // const transcript = await transcribeAudioFile(app.llmSettings, audioUri, 'audio/m4a');
      // setText((prev) => (prev.trim() ? prev : transcript));
      // 当前 send 分支中已接好 transcribeAudioFile 的调用，可直接在拿到 uri 后复用。
      return;
    }
    setNotice('');
    setSeconds(0);
    setRecording(true);
    let tick = 0;
    timerRef.current = setInterval(() => {
      tick += 1;
      setSeconds(tick);
      setWaveTick(tick);
    }, 1000);
  };

  const onParse = async () => {
    const clean = text.trim();
    setUnmatched([]);
    setNotice('');
    if (!clean) {
      setError('先说点什么或点上方填入示例');
      return;
    }
    if (!app.llmSettings.apiKey.trim()) {
      setError('还没配置大模型 API Key，无法拆解语音内容。可去「我的 → AI 接口设置」填写后回来继续。');
      return;
    }
    setError('');
    setBusy(true);
    try {
      // 若原生录音已拿到 fileUri，走这段转写；当前预览环境没有真实音频文件，直接用可编辑文本
      let draftText = clean;
      // const nativeAudioUri: string | undefined = undefined;
      // if (nativeAudioUri) draftText = await transcribeAudioFile(app.llmSettings, nativeAudioUri, 'audio/m4a');

      const parsed = await parseMealTextWithLlm(app.llmSettings, draftText, undefined, app.allFoods);
      const lines: IngredientLine[] = [];
      const missing: string[] = [];
      parsed.forEach((it) => {
        const matchedId = it.matchedFoodId || matchFoodIdSmart(it.foodName, app.allFoods);
        const food = resolveDraftToFood(it.foodName, app.allFoods, matchedId);
        if (food) {
          lines.push({ foodId: food.id, grams: it.grams, note: it.note, confidence: it.confidence });
        } else {
          // 绝不丢菜：未入库食材作为「待核对临时项」进入确认卡，附保守默认热量供用户修改
          missing.push(it.foodName);
          lines.push({ foodId: 'temp:' + it.foodName, customName: it.foodName, grams: it.grams, note: (it.note ? it.note + ' · ' : '') + '库中暂无此食材', confidence: 'low', tempPer100g: { kcal: 130, protein: 8, fat: 6, carb: 12, fiber: 1.5 } });
        }
      });
      if (missing.length) setUnmatched(missing);
      if (!lines.length) {
        setError('没有识别出食物，换个说法再试试，比如「一碗米饭、120克鸡胸」。');
        return;
      }
      // 关键顺序：先 closeModal 把 modal 置 null，再 startDraft 设为 confirmDraft，避免被后者关闭
      app.closeModal();
      app.startDraft({
        mealType: inferMealType(clean), lines, source: 'voice', note: clean.slice(0, 40),
        unmatchedNames: missing.length ? missing : undefined,
      });
    } catch (e: any) {
      setError(`AI 拆解失败：${e?.message ? String(e.message) : '未知错误'}`);
    } finally {
      setBusy(false);
    }
  };

  const goSettings = () => {
    app.setActiveTab('me');
    app.closeModal();
  };

  const mmss = formatMmss(seconds);

  return (
    <Modal visible transparent animationType="slide" onRequestClose={app.closeModal}>
      <View style={s.backdrop}>
        <SafeAreaView style={s.sheet}>
          <View style={{ width: 38, height: 5, borderRadius: 3, backgroundColor: '#D8D8D1', alignSelf: 'center', marginTop: 10 }} />
          <View style={s.header}>
            <View style={{ width: 34 }} />
            <Text style={s.title}>语音记饮食</Text>
            <TouchableOpacity accessibilityLabel="关闭语音录入" onPress={app.closeModal} style={s.closeBtn}>
              <Text style={s.closeTxt}>×</Text>
            </TouchableOpacity>
          </View>

          <ScrollView contentContainerStyle={{ paddingHorizontal: 18, paddingBottom: 24 }} keyboardShouldPersistTaps="handled">
            <View style={s.mascotCard}>
              <Mascot kind={app.mascotKind} mood={recording ? 'listen' : 'normal'} size={124} />
              <Text style={s.statusTxt}>{recording ? `正在听… ${mmss}` : '按住说话，或点击下方开始录音'}</Text>
              <View style={s.waveRow}>
                {[0, 1, 2, 3, 4, 5, 6].map((i) => {
                  const h = recording ? 8 + ((waveTick * 7 + i * 13) % 24) : 8;
                  return <View key={i} style={{ width: 4, height: h, borderRadius: 2, backgroundColor: recording ? T.brand : T.muted, marginHorizontal: 3 }} />;
                })}
              </View>
              <TouchableOpacity
                accessibilityLabel="voice-record-toggle"
                onPress={onToggleRecord}
                style={[s.recordBtn, recording && s.recordBtnStop]}
              >
                <Text style={s.recordTxt}>{recording ? `结束录音 · ${mmss}` : '开始录音'}</Text>
              </TouchableOpacity>
            </View>

            {notice ? <View style={s.noticeBox}><Text style={s.noticeTxt}>{notice}</Text></View> : null}

            <View style={s.editorCard}>
              <Text style={s.label}>转写文本（可直接修改）</Text>
              <TextInput
                accessibilityLabel="voice-transcript-input"
                style={s.input}
                multiline
                value={text}
                onChangeText={setText}
                placeholder="说你想吃的，例如：晚上我和对象一起吃了 400 克鸡胸肉、300 克米饭和 300 克菠菜…"
                placeholderTextColor={T.muted}
                textAlignVertical="top"
              />
              <TouchableOpacity accessibilityLabel="voice-fill-sample" onPress={() => { setText(SAMPLE_TEXT); setError(''); }} style={s.sampleBtn}>
                <Text style={s.sampleTxt}>填入双人晚餐示例</Text>
              </TouchableOpacity>
            </View>

            {unmatched.length ? (
              <Text style={s.warnTxt}>
                以下食物暂未自动入库：{unmatched.join('、')}，可先手动调整或稍后在手动选食物里补充
              </Text>
            ) : null}
            {error ? <Text style={s.errorTxt}>{error}</Text> : null}
            {error && !app.llmSettings.apiKey.trim() ? (
              <TouchableOpacity accessibilityLabel="去设置 API Key" onPress={goSettings} style={s.settingsBtn}>
                <Text style={s.settingsTxt}>去设置 API Key</Text>
              </TouchableOpacity>
            ) : null}

            <TouchableOpacity
              accessibilityLabel="voice-parse-btn"
              disabled={busy}
              onPress={onParse}
              style={[s.primaryBtn, busy && { opacity: 0.5 }]}
            >
              <Text style={s.primaryTxt}>{busy ? 'AI 拆解中…' : '帮我拆解营养（AI 只拆食物，代码算热量）'}</Text>
            </TouchableOpacity>
          </ScrollView>
        </SafeAreaView>
      </View>
    </Modal>
  );
}

const s = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(25,30,26,0.38)', justifyContent: 'flex-end' },
  sheet: { backgroundColor: T.bg, borderTopLeftRadius: T.rSheet, borderTopRightRadius: T.rSheet, maxHeight: '94%', flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 18, paddingVertical: 12 },
  title: { fontSize: 17, fontWeight: '700', color: T.ink },
  closeBtn: { width: 34, height: 34, borderRadius: 17, backgroundColor: T.fill, alignItems: 'center', justifyContent: 'center' },
  closeTxt: { fontSize: 18, color: T.ink },
  mascotCard: { backgroundColor: T.card, borderRadius: T.rHero, padding: 18, alignItems: 'center', ...cardShadow },
  statusTxt: { fontSize: 13.5, color: T.inkSoft, marginTop: 8 },
  waveRow: { flexDirection: 'row', height: 32, alignItems: 'center', justifyContent: 'center', marginTop: 4, marginBottom: 10 },
  recordBtn: { height: 48, borderRadius: T.rPill, backgroundColor: T.ink, paddingHorizontal: 30, alignItems: 'center', justifyContent: 'center', minWidth: 160 },
  recordBtnStop: { backgroundColor: T.over },
  recordTxt: { color: '#fff', fontSize: 14.5, fontWeight: '700' },
  noticeBox: { backgroundColor: T.brandSoft, borderRadius: 16, padding: 12, marginTop: 10 },
  noticeTxt: { fontSize: 12, color: T.brandDeep, lineHeight: 18 },
  editorCard: { backgroundColor: T.card, borderRadius: T.rCard, padding: 14, marginTop: 10, ...cardShadow },
  label: { fontSize: 13, fontWeight: '700', color: T.ink, marginBottom: 8 },
  input: { minHeight: 92, backgroundColor: T.fill2, borderRadius: 16, padding: 12, fontSize: 13.5, color: T.ink, lineHeight: 20 },
  sampleBtn: { alignSelf: 'flex-start', backgroundColor: T.fill, borderRadius: T.rPill, paddingHorizontal: 12, paddingVertical: 7, marginTop: 10 },
  sampleTxt: { fontSize: 12, color: T.ink, fontWeight: '600' },
  warnTxt: { fontSize: 12, color: T.amber, lineHeight: 18, marginTop: 10 },
  errorTxt: { fontSize: 12.5, color: T.over, lineHeight: 18, marginTop: 10 },
  settingsBtn: { alignSelf: 'flex-start', backgroundColor: T.fill, borderRadius: T.rPill, paddingHorizontal: 14, paddingVertical: 8, marginTop: 8 },
  settingsTxt: { fontSize: 12.5, color: T.ink, fontWeight: '700' },
  primaryBtn: { height: 52, borderRadius: T.rPill, backgroundColor: T.ink, alignItems: 'center', justifyContent: 'center', marginTop: 14 },
  primaryTxt: { color: '#fff', fontSize: 14.5, fontWeight: '700' },
});

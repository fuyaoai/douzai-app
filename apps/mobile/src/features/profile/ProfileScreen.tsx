import { checkForUpdate, downloadAndInstallApk, currentAppVersion, openReleasePage } from '../../services/updater';
// 豆仔「我的」页：身体档案（多成员独立）+ 自配大模型 API（BYOK）+ 豆仔搭子选择
import React, { useEffect, useRef, useState } from 'react';
import {
  View, Text, TextInput, TouchableOpacity, ScrollView, StyleSheet, ActivityIndicator,
  TextInputInstance,
} from 'react-native';
import { T, cardShadow } from '../../theme/tokens';
import { useApp } from '../../state/AppContext';
import { Mascot, MASCOT_META, MascotKind } from '../../components/Mascot';
import { BYOK_PRESETS, ByokPreset } from '../../services/byokTemplates';
import { Profile, Sex, LlmSettings, calcTargets, callChatCompletion } from '@douzai/core';

type SubTab = 'body' | 'byok' | 'mascot' | 'update';

const SUB_TABS: { key: SubTab; label: string }[] = [
  { key: 'body', label: '身体档案' },
  { key: 'byok', label: 'AI 接口设置' },
  { key: 'mascot', label: '豆仔搭子' },
  { key: 'update', label: '更新' },
];

const ACTIVITY_OPTIONS = [
  { value: '1.2', label: '1.2 久坐不动' },
  { value: '1.375', label: '1.375 轻度活动' },
  { value: '1.55', label: '1.55 中度运动' },
  { value: '1.725', label: '1.725 高强度' },
];

const WEEKLY_GOAL_OPTIONS = [
  { value: '0', label: '0 维持体重' },
  { value: '0.25', label: '每周减 0.25kg' },
  { value: '0.5', label: '每周减 0.5kg' },
  { value: '0.75', label: '每周减 0.75kg' },
];

// 极端兜底：理论上 profiles 永不为空，避免渲染时 crash
const GUEST_PROFILE: Profile = {
  id: 'guest', name: '新成员', sex: 'female', age: 30, heightCm: 165, weightKg: 60,
  targetWeightKg: 55, activityFactor: 1.375, weeklyGoalKg: 0.3, proteinPerKg: 1.6,
};

interface Draft {
  name: string;
  sex: Sex;
  age: string;
  heightCm: string;
  weightKg: string;
  targetWeightKg: string;
  activityFactor: string;
  weeklyGoalKg: string;
}

function makeDraft(p: Profile): Draft {
  return {
    name: p.name, sex: p.sex, age: String(p.age), heightCm: String(p.heightCm),
    weightKg: String(p.weightKg), targetWeightKg: String(p.targetWeightKg),
    activityFactor: String(p.activityFactor), weeklyGoalKg: String(p.weeklyGoalKg),
  };
}

/** 字符串转数字：非法/空输入一律回退到上一次合法值，绝不产生 NaN。 */
function numOr(s: string, fallback: number, allowZero = false): number {
  const t = String(s).trim();
  if (t === '') return fallback;
  const n = Number(t);
  return Number.isFinite(n) && (allowZero ? n >= 0 : n > 0) ? n : fallback;
}

function buildFromDraft(p: Profile, d: Draft): Profile {
  return {
    ...p,
    name: d.name.trim() || p.name,
    sex: d.sex,
    age: numOr(d.age, p.age),
    heightCm: numOr(d.heightCm, p.heightCm),
    weightKg: numOr(d.weightKg, p.weightKg),
    targetWeightKg: numOr(d.targetWeightKg, p.targetWeightKg),
    activityFactor: numOr(d.activityFactor, p.activityFactor),
    weeklyGoalKg: numOr(d.weeklyGoalKg, p.weeklyGoalKg, true),
  };
}

// ---------- 通用小组件 ----------

function Field({ label, a11y, value, onChange, placeholder, keyboardType = 'default', secure, right }: {
  label: string;
  a11y: string;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  keyboardType?: 'default' | 'numeric' | 'decimal-pad' | 'url';
  secure?: boolean;
  right?: React.ReactNode;
}) {
  return (
    <View>
      <Text style={s.label}>{label}</Text>
      <View style={[s.inputWrap, right ? { flexDirection: 'row', alignItems: 'center' } : null]}>
        <TextInput
          accessibilityLabel={a11y}
          value={value}
          onChangeText={onChange}
          placeholder={placeholder}
          placeholderTextColor={T.muted}
          keyboardType={keyboardType}
          secureTextEntry={secure}
          returnKeyType="done"
          style={[s.input, right ? { flex: 1 } : null]}
        />
        {right}
      </View>
    </View>
  );
}

function Chip({ label, on, onPress, a11y, small }: { label: string; on: boolean; onPress: () => void; a11y: string; small?: boolean }) {
  return (
    <TouchableOpacity accessibilityLabel={a11y} onPress={onPress} style={[s.chip, small && s.chipSmall, on && s.chipOn]}>
      <Text style={[s.chipTxt, on && s.chipTxtOn]}>{label}</Text>
    </TouchableOpacity>
  );
}

function SavedTip({ show, text = '已保存，预算已更新' }: { show: boolean; text?: string }) {
  if (!show) return null;
  return <Text style={s.savedTip}>{text}</Text>;
}

// ---------- 子 Tab 1：身体档案 ----------

function BodyTab({ profile, onPick, onAdd }: { profile: Profile; onPick: (id: string) => void; onAdd: () => void }) {
  const app = useApp();
  const [draft, setDraft] = useState<Draft>(() => makeDraft(profile));
  const [savedTip, setSavedTip] = useState(false);

  useEffect(() => {
    if (!savedTip) return;
    const t = setTimeout(() => setSavedTip(false), 2000);
    return () => clearTimeout(t);
  }, [savedTip]);

  const previewProfile = buildFromDraft(profile, draft);
  const targets = calcTargets(previewProfile);
  const records = app.weights
    .filter((w) => w.memberId === profile.id)
    .slice()
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, 8);

  const save = () => {
    const next = buildFromDraft(profile, draft);
    app.upsertProfile(next);
    if (Math.abs(next.weightKg - profile.weightKg) > 0.001) {
      app.addWeightRecord(next.id, app.todayStr(), next.weightKg);
    }
    setSavedTip(true);
  };

  const recordToday = () => {
    const kg = numOr(draft.weightKg, profile.weightKg);
    app.addWeightRecord(profile.id, app.todayStr(), kg);
    setDraft((d) => ({ ...d, weightKg: String(kg) }));
    setSavedTip(true);
  };

  const patch = (k: keyof Draft) => (v: string) => setDraft((d) => ({ ...d, [k]: v }));

  return (
    <View>
      <Text style={s.sectionTitle}>选一位成员编辑</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 4 }}>
        <View style={{ flexDirection: 'row' }}>
          {app.profiles.map((p) => (
            <Chip key={p.id} label={p.name} a11y={`切换成员-${p.id}`} on={p.id === profile.id} onPress={() => onPick(p.id)} />
          ))}
          <TouchableOpacity accessibilityLabel="add-family-member" onPress={onAdd} style={[s.chip, s.chipAdd]}>
            <Text style={s.chipAddTxt}>+ 新成员</Text>
          </TouchableOpacity>
        </View>
      </ScrollView>

      <View style={s.card}>
        <Field label="称呼" a11y="profile-name-input" value={draft.name} onChange={patch('name')} placeholder="如：老大 / 对象 / 妈妈" />
        <Text style={s.label}>性别</Text>
        <View style={{ flexDirection: 'row', marginBottom: 12 }}>
          <Chip label="男" a11y="性别-male" on={draft.sex === 'male'} onPress={() => setDraft((d) => ({ ...d, sex: 'male' }))} />
          <Chip label="女" a11y="性别-female" on={draft.sex === 'female'} onPress={() => setDraft((d) => ({ ...d, sex: 'female' }))} />
        </View>
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <View style={{ flex: 1 }}>
            <Field label="年龄（岁）" a11y="profile-age-input" value={draft.age} onChange={patch('age')} keyboardType="numeric" placeholder="30" />
          </View>
          <View style={{ flex: 1 }}>
            <Field label="身高（cm）" a11y="profile-height-input" value={draft.heightCm} onChange={patch('heightCm')} keyboardType="decimal-pad" placeholder="170" />
          </View>
        </View>
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <View style={{ flex: 1 }}>
            <Field label="当前体重（kg）" a11y="profile-weight-input" value={draft.weightKg} onChange={patch('weightKg')} keyboardType="decimal-pad" placeholder="60" />
          </View>
          <View style={{ flex: 1 }}>
            <Field label="目标体重（kg）" a11y="profile-target-input" value={draft.targetWeightKg} onChange={patch('targetWeightKg')} keyboardType="decimal-pad" placeholder="55" />
          </View>
        </View>

        <Text style={s.label}>日常活动量</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
          {ACTIVITY_OPTIONS.map((o) => (
            <Chip key={o.value} label={o.label} small a11y={`活动量-${o.value}`} on={draft.activityFactor === o.value} onPress={() => setDraft((d) => ({ ...d, activityFactor: o.value }))} />
          ))}
        </View>

        <Text style={[s.label, { marginTop: 14 }]}>每周减重目标</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
          {WEEKLY_GOAL_OPTIONS.map((o) => (
            <Chip key={o.value} label={o.label} small a11y={`每周目标-${o.value}`} on={draft.weeklyGoalKg === o.value} onPress={() => setDraft((d) => ({ ...d, weeklyGoalKg: o.value }))} />
          ))}
        </View>

        <TouchableOpacity accessibilityLabel={`保存档案-${profile.id}`} onPress={save} style={s.primaryBtn}>
          <Text style={s.primaryTxt}>保存 {previewProfile.name} 的档案</Text>
        </TouchableOpacity>
        <SavedTip show={savedTip} />
      </View>

      <View style={s.card}>
        <Text style={s.previewTitle}>{previewProfile.name} 的专属预算（实时预览）</Text>
        <Text style={s.previewSub}>按当前表单即时计算 · 各成员预算相互独立、互不影响</Text>
        <View style={{ flexDirection: 'row', marginTop: 12 }}>
          <View style={[s.statTile, { marginRight: 8 }]}>
            <Text style={s.statLabel}>基础代谢 BMR</Text>
            <Text style={s.statValue}>{targets.bmr}</Text>
            <Text style={s.statUnit}>千卡 / 天</Text>
          </View>
          <View style={s.statTile}>
            <Text style={s.statLabel}>每日消耗 TDEE</Text>
            <Text style={s.statValue}>{targets.tdee}</Text>
            <Text style={s.statUnit}>千卡 / 天</Text>
          </View>
        </View>
        <View style={{ flexDirection: 'row', marginTop: 8 }}>
          <View style={[s.statTile, { marginRight: 8, backgroundColor: T.brandSoft }]}>
            <Text style={[s.statLabel, { color: T.brandDeep }]}>每日热量预算</Text>
            <Text style={s.statValue}>{targets.dailyBudget}</Text>
            <Text style={[s.statUnit, { color: T.brandDeep }]}>千卡 / 天</Text>
          </View>
          <View style={s.statTile}>
            <Text style={s.statLabel}>目标缺口</Text>
            <Text style={s.statValue}>{targets.deficitTarget}</Text>
            <Text style={s.statUnit}>千卡 / 天</Text>
          </View>
        </View>
        <View style={s.macroRow}>
          <View style={s.macroChip}>
            <View style={[s.macroDot, { backgroundColor: T.P }]} />
            <Text style={s.macroLabel}>蛋白</Text>
            <Text style={s.macroValue}>{targets.macrosTarget.protein}g</Text>
          </View>
          <View style={s.macroChip}>
            <View style={[s.macroDot, { backgroundColor: T.F }]} />
            <Text style={s.macroLabel}>脂肪</Text>
            <Text style={s.macroValue}>{targets.macrosTarget.fat}g</Text>
          </View>
          <View style={s.macroChip}>
            <View style={[s.macroDot, { backgroundColor: T.C }]} />
            <Text style={s.macroLabel}>碳水</Text>
            <Text style={s.macroValue}>{targets.macrosTarget.carb}g</Text>
          </View>
          <View style={s.macroChip}>
            <View style={[s.macroDot, { backgroundColor: T.Fib }]} />
            <Text style={s.macroLabel}>纤维</Text>
            <Text style={s.macroValue}>{targets.macrosTarget.fiber}g</Text>
          </View>
        </View>
      </View>

      <View style={s.card}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <Text style={s.cardTitle}>{profile.name} 的体重记录</Text>
          <TouchableOpacity accessibilityLabel={`记录今日体重-${profile.id}`} onPress={recordToday} style={s.miniBtn}>
            <Text style={s.miniBtnTxt}>记录今日体重</Text>
          </TouchableOpacity>
        </View>
        {records.length === 0
          ? <Text style={s.emptyTxt}>还没有记录。保存档案时若体重有变化会自动记一笔，也可以点右上角手动记录。</Text>
          : records.map((r, i) => (
            <View key={r.id} style={[s.weightRow, i === 0 ? { borderTopWidth: 0 } : null]}>
              <Text style={s.weightDate}>{r.date}</Text>
              <Text style={s.weightVal}>{r.weightKg} kg</Text>
            </View>
          ))}
      </View>
    </View>
  );
}

// ---------- 子 Tab 2：AI 接口设置（BYOK） ----------

function ByokTab() {
  const app = useApp();
  const [draft, setDraft] = useState(() => ({
    baseUrl: app.llmSettings.baseUrl,
    apiKey: app.llmSettings.apiKey,
    model: app.llmSettings.model,
    visionModel: app.llmSettings.visionModel,
  }));
  const [asr, setAsr] = useState(() => ({
    baseUrl: app.llmSettings.asrBaseUrl ?? '',
    model: app.llmSettings.asrModel ?? '',
  }));
  const [showKey, setShowKey] = useState(false);
  const [showAsr, setShowAsr] = useState(false);
  const [presetHint, setPresetHint] = useState<string | null>(null);
  const [savedTip, setSavedTip] = useState(false);
  const [test, setTest] = useState<{ status: 'idle' | 'loading' | 'success' | 'error'; message: string }>({ status: 'idle', message: '' });
  const baseUrlRef = useRef<TextInputInstance>(null);

  useEffect(() => {
    if (!savedTip) return;
    const t = setTimeout(() => setSavedTip(false), 2000);
    return () => clearTimeout(t);
  }, [savedTip]);

  const buildSettings = (): LlmSettings => ({
    ...app.llmSettings,
    mode: 'byok',
    baseUrl: draft.baseUrl.trim(),
    apiKey: draft.apiKey,
    model: draft.model.trim(),
    visionModel: draft.visionModel.trim(),
    asrBaseUrl: asr.baseUrl.trim() || undefined,
    asrModel: asr.model.trim() || undefined,
  });

  const applyPreset = (p: ByokPreset) => {
    setPresetHint(p.hint);
    setTest({ status: 'idle', message: '' });
    if (p.id === 'custom') {
      // 自定义：保留已填内容，只把光标带到 Base URL
      baseUrlRef.current?.focus();
      return;
    }
    setDraft((d) => ({ ...d, baseUrl: p.baseUrl, model: p.model, visionModel: p.visionModel }));
  };

  const save = () => {
    app.updateLlmSettings(buildSettings());
    setSavedTip(true);
  };

  const testConnection = async () => {
    setTest({ status: 'loading', message: '正在测试连接…' });
    try {
      const reply = await callChatCompletion(
        buildSettings(),
        [{ role: 'user', content: '你好，请只回复四个字：连接成功' }],
        { timeoutMs: 30000 }
      );
      setTest({ status: 'success', message: reply.trim().slice(0, 40) });
    } catch (e) {
      setTest({ status: 'error', message: e instanceof Error ? e.message : String(e) });
    }
  };

  return (
    <View>
      <View style={s.card}>
        <Text style={s.cardTitle}>豆仔支持你自己接入大模型</Text>
        <Text style={s.descTxt}>
          豆仔支持你自己接入任何 OpenAI 兼容格式的大模型 API。你的 Key 只存在本机，直接调用你选择的大模型厂商，不经过任何中转服务器。
        </Text>
        <Text style={s.descNote}>API Key 明文保存在本机，请勿在公共设备上填写。</Text>
      </View>

      <Text style={s.sectionTitle}>常用平台模板</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false}>
        <View style={{ flexDirection: 'row', gap: 10 }}>
          {BYOK_PRESETS.map((p) => (
            <TouchableOpacity key={p.id} accessibilityLabel={`预设-${p.id}`} onPress={() => applyPreset(p)} style={s.presetCard}>
              <Text style={s.presetLabel}>{p.label}</Text>
              <Text style={s.presetUrl} numberOfLines={1}>{p.baseUrl || '自己填 Base URL'}</Text>
              <Text style={s.presetModel} numberOfLines={1}>{p.model ? `文本 ${p.model}` : '模型名自定义'}</Text>
              <Text style={s.presetModel} numberOfLines={1}>{p.visionModel ? `视觉 ${p.visionModel}` : '视觉模型自定义'}</Text>
            </TouchableOpacity>
          ))}
        </View>
      </ScrollView>
      {presetHint ? <Text style={s.presetHint}>{presetHint}</Text> : null}

      <View style={s.card}>
        <Field label="API Base URL" a11y="byok-baseurl-input" value={draft.baseUrl} onChange={(v) => setDraft((d) => ({ ...d, baseUrl: v }))} placeholder="https://api.deepseek.com/v1" keyboardType="url" />
        <View>
          <Text style={s.label}>API Key</Text>
          <View style={s.inputWrap}>
            <TextInput
              accessibilityLabel="byok-key-input"
              value={draft.apiKey}
              onChangeText={(v) => setDraft((d) => ({ ...d, apiKey: v }))}
              placeholder="粘贴你的 API Key，只存本机"
              placeholderTextColor={T.muted}
              secureTextEntry={!showKey}
              returnKeyType="done"
              style={[s.input, { flex: 1 }]}
            />
            <TouchableOpacity accessibilityLabel="byok-toggle-key" onPress={() => setShowKey((v) => !v)} style={s.keyToggle}>
              <Text style={s.keyToggleTxt}>{showKey ? '隐藏' : '显示'}</Text>
            </TouchableOpacity>
          </View>
        </View>
        <Field label="文本模型名称" a11y="byok-model-input" value={draft.model} onChange={(v) => setDraft((d) => ({ ...d, model: v }))} placeholder="deepseek-chat" />
        <Field label="视觉模型名称" a11y="byok-vision-input" value={draft.visionModel} onChange={(v) => setDraft((d) => ({ ...d, visionModel: v }))} placeholder="glm-4v-flash" />
        <Text style={s.fieldNote}>用于拍照识物与拍营养表，需填支持图片输入的模型名。</Text>

        <TouchableOpacity accessibilityLabel="展开语音识别设置" onPress={() => setShowAsr((v) => !v)} style={s.asrToggle}>
          <Text style={s.asrToggleTxt}>语音识别接口（可选，不配则复用上面设置）</Text>
          <Text style={s.asrArrow}>{showAsr ? '收起' : '展开'}</Text>
        </TouchableOpacity>
        {showAsr && (
          <View>
            <Field label="ASR Base URL" a11y="asr-baseurl-input" value={asr.baseUrl} onChange={(v) => setAsr((a) => ({ ...a, baseUrl: v }))} placeholder="留空则复用上面的 Base URL" keyboardType="url" />
            <Field label="ASR 模型名" a11y="asr-model-input" value={asr.model} onChange={(v) => setAsr((a) => ({ ...a, model: v }))} placeholder="whisper-1 或 paraformer-v2" />
          </View>
        )}

        <TouchableOpacity accessibilityLabel="byok-save-btn" onPress={save} style={s.primaryBtn}>
          <Text style={s.primaryTxt}>保存 API 配置</Text>
        </TouchableOpacity>
        <SavedTip show={savedTip} text="已保存" />
        <TouchableOpacity
          accessibilityLabel="byok-test-btn"
          onPress={testConnection}
          disabled={test.status === 'loading'}
          style={[s.ghostBtn, test.status === 'loading' && { opacity: 0.7 }]}
        >
          <Text style={s.ghostTxt}>测试连接（真发一次请求）</Text>
        </TouchableOpacity>
        <Text style={s.fieldNote}>测试会真实发送一条消息到你填的接口，可能产生少量费用。</Text>

        {test.status === 'loading' && (
          <View style={s.testRow}>
            <ActivityIndicator size="small" color={T.ink} />
            <Text style={s.testText}>正在测试连接…</Text>
          </View>
        )}
        {test.status === 'success' && (
          <View style={s.testOk}>
            <Text style={s.testOkTxt}>连接成功：{test.message}</Text>
          </View>
        )}
        {test.status === 'error' && (
          <View style={s.testErr}>
            <Text style={s.testErrTxt}>连接失败：{test.message}</Text>
          </View>
        )}
      </View>
    </View>
  );
}

// ---------- 子 Tab 3：豆仔搭子 ----------

function MascotTab() {
  const app = useApp();
  const kinds = Object.keys(MASCOT_META) as MascotKind[];
  return (
    <View>
      <Text style={s.sectionTitle}>挑一位陪你聊、陪你吃的搭子</Text>
      <Text style={s.descTxt}>切换后首页、语音和教练页的豆仔会立即换成它。专业计算标准一样，只是陪你说话的风格不同。</Text>
      <View style={s.mascotGrid}>
        {kinds.map((k) => {
          const m = MASCOT_META[k];
          const on = k === app.mascotKind;
          return (
            <TouchableOpacity
              key={k}
              accessibilityLabel={`选择搭子-${k}`}
              onPress={() => app.setMascotKind(k)}
              style={[s.mascotCard, on && s.mascotCardOn]}
            >
              {on && (
                <View style={s.mascotBadge}>
                  <Text style={s.mascotBadgeTxt}>当前</Text>
                </View>
              )}
              <Mascot kind={k} size={80} mood={on ? 'happy' : 'normal'} />
              <Text style={s.mascotName}>{m.species} · {m.name}</Text>
              <Text style={s.mascotTag}>{m.tag}</Text>
              <View style={s.tagRow}>
                {m.tags.map((t) => (
                  <View key={t} style={s.tagChip}>
                    <Text style={s.tagTxt}>{t}</Text>
                  </View>
                ))}
              </View>
              <Text style={s.mascotCatch}>{m.catch}</Text>
            </TouchableOpacity>
          );
        })}
      </View>
    </View>
  );
}

// ---------- 页面入口 ----------

export interface ProfileScreenProps {
  initialTab?: SubTab;
}

export function ProfileScreen({ initialTab = 'body' }: ProfileScreenProps = {}) {
  const app = useApp();
  const [tab, setTab] = useState<SubTab>(initialTab);
  const [editingId, setEditingId] = useState<string>(app.profiles[0]?.id ?? 'me');
  const currentProfile: Profile = app.profiles.find((p) => p.id === editingId) ?? app.profiles[0] ?? GUEST_PROFILE;

  const addMember = () => {
    const n = app.profiles.length + 1;
    const p: Profile = {
      id: 'member-' + Date.now(),
      name: `家人${n}`,
      sex: 'female',
      age: 30,
      heightCm: 165,
      weightKg: 60,
      targetWeightKg: 55,
      activityFactor: 1.375,
      weeklyGoalKg: 0.3,
      proteinPerKg: 1.6,
    };
    app.upsertProfile(p);
    setEditingId(p.id);
  };

  return (
    <View style={s.screen}>
      <ScrollView contentContainerStyle={s.content} keyboardShouldPersistTaps="handled">
        <Text style={s.title}>我的</Text>
        <Text style={s.subtitle}>身体档案、AI 接口和豆仔搭子都在这里管理</Text>
        <View style={s.segWrap}>
          {SUB_TABS.map((t) => (
            <TouchableOpacity
              key={t.key}
              accessibilityLabel={`子标签-${t.label}`}
              onPress={() => setTab(t.key)}
              style={[s.segItem, tab === t.key && s.segItemOn]}
            >
              <Text style={[s.segTxt, tab === t.key && s.segTxtOn]}>{t.label}</Text>
            </TouchableOpacity>
          ))}
        </View>

        {tab === 'body' && <BodyTab key={currentProfile.id} profile={currentProfile} onPick={setEditingId} onAdd={addMember} />}
        {tab === 'byok' && <ByokTab />}
        {tab === 'mascot' && <MascotTab />}
        {tab === 'update' && <UpdateTab />}
      </ScrollView>
    </View>
  );
}

export default ProfileScreen;


function UpdateTab() {
  const [checking, setChecking] = React.useState(false);
  const [result, setResult] = React.useState<any>(null);
  const [error, setError] = React.useState('');
  const [downloading, setDownloading] = React.useState(false);
  const [progress, setProgress] = React.useState(0);

  const onCheck = async () => {
    setChecking(true); setError(''); setResult(null);
    try {
      const r = await checkForUpdate();
      setResult(r);
    } catch (e: any) {
      setError(e?.message || '检查更新失败，请检查网络（访问 GitHub 在国内有时需要代理）');
    } finally {
      setChecking(false);
    }
  };

  const onDownload = async () => {
    if (!result?.apkUrl) return;
    setDownloading(true); setError(''); setProgress(0);
    try {
      await downloadAndInstallApk(result.apkUrl, (f) => setProgress(f));
    } catch (e: any) {
      setError(e?.message || '下载或安装失败');
    } finally {
      setDownloading(false);
    }
  };

  return (
    <View style={s.card}>
      <Text style={s.sectionTitle}>检查更新 · GitHub 云发包</Text>
      <Text style={{ fontSize: 13, color: T.sub, lineHeight: 20 }}>
        当前版本：{currentAppVersion()}（安装包名称：豆仔）{'\n'}
        来源：GitHub {require('../../services/updater').UPDATE_REPO} Releases{'\n'}
        原理：每次发布新版会自动上传新 APK 到 GitHub，App 只比对版本号，有新包时点一下自动下载并调起安卓安装器覆盖升级（身体数据保留在本机不会丢）。
      </Text>

      <TouchableOpacity accessibilityLabel="检查更新按钮" onPress={onCheck} disabled={checking || downloading} style={[s.primaryBtn, { marginTop: 16 }]}>
        <Text style={{ color: '#fff', fontSize: 14, fontWeight: '700' }}>{checking ? '正在检查 GitHub 新版本…' : '检查 GitHub 有没有新版本'}</Text>
      </TouchableOpacity>

      {result && (
        <View style={{ marginTop: 16, backgroundColor: result.hasUpdate ? T.brandSoft : T.fill, borderRadius: 16, padding: 14 }}>
          <Text style={{ fontSize: 14, fontWeight: '800', color: result.hasUpdate ? T.brandDeep : T.ink }}>
            {result.hasUpdate ? `🎉 发现新版本 v${result.latestVersion}` : `✓ 已是最新版本（v${result.currentVersion}）`}
          </Text>
          {result.releaseNotes ? <Text style={{ fontSize: 12.5, color: T.inkSoft, marginTop: 8, lineHeight: 19 }}>更新说明：{'\n'}{result.releaseNotes}</Text> : null}
          {result.hasUpdate && result.apkUrl ? (
            <TouchableOpacity accessibilityLabel="立即下载安装新版本" onPress={onDownload} disabled={downloading} style={[s.primaryBtn, { marginTop: 12 }]}>
              <Text style={{ color: '#fff', fontSize: 14, fontWeight: '700' }}>{downloading ? `下载中 ${Math.round(progress * 100)}%…` : '立即下载并安装更新'}</Text>
            </TouchableOpacity>
          ) : null}
          {result.apkUrl && !result.hasUpdate ? (
            <Text style={{ fontSize: 12, color: T.muted, marginTop: 8 }}>若你想重装当前版本，也可打开 Release 页下载同名 APK 直接覆盖安装。</Text>
          ) : null}
          <TouchableOpacity accessibilityLabel="打开发布页面" onPress={() => openReleasePage(result.htmlUrl)} style={{ marginTop: 12 }}>
            <Text style={{ color: T.brandDeep, fontSize: 13, fontWeight: '700' }}>在浏览器打开 GitHub 发布页 ↗</Text>
          </TouchableOpacity>
        </View>
      )}

      {error ? <Text accessibilityLabel="更新错误提示" style={{ color: T.over, fontSize: 12.5, marginTop: 12, lineHeight: 19 }}>{error}</Text> : null}
    </View>
  );
}

// ---------- 样式 ----------

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: T.bg },
  content: { padding: 16, paddingBottom: 120 },
  title: { fontSize: 26, fontWeight: '800', color: T.ink, marginTop: 6 },
  subtitle: { fontSize: 13, color: T.sub, marginTop: 4, marginBottom: 2 },

  segWrap: { flexDirection: 'row', backgroundColor: T.fill, borderRadius: T.rPill, padding: 3, marginTop: 14 },
  segItem: { flex: 1, paddingVertical: 9, borderRadius: T.rPill, alignItems: 'center' },
  segItemOn: { backgroundColor: '#FFFFFF' },
  segTxt: { fontSize: 13, fontWeight: '600', color: T.sub },
  segTxtOn: { color: T.ink, fontWeight: '700' },

  sectionTitle: { fontSize: 14, fontWeight: '700', color: T.ink, marginTop: 18, marginBottom: 10 },
  card: { backgroundColor: T.card, borderRadius: T.rCard, padding: 16, marginTop: 14, ...cardShadow },
  cardTitle: { fontSize: 14, fontWeight: '700', color: T.ink },
  label: { fontSize: 12.5, fontWeight: '600', color: T.sub, marginBottom: 6 },
  inputWrap: { backgroundColor: T.fill2, borderRadius: 14, paddingHorizontal: 12, marginBottom: 10 },
  input: { color: T.ink, fontSize: 14, paddingVertical: 10, paddingHorizontal: 0 },
  fieldNote: { fontSize: 11.5, color: T.muted, marginTop: -4, marginBottom: 8, lineHeight: 16 },

  chip: { paddingHorizontal: 14, paddingVertical: 9, borderRadius: T.rPill, backgroundColor: T.fill2, marginRight: 8, marginBottom: 8 },
  chipSmall: { paddingHorizontal: 11, paddingVertical: 7 },
  chipOn: { backgroundColor: T.ink },
  chipTxt: { fontSize: 12.5, fontWeight: '600', color: T.inkSoft },
  chipTxtOn: { color: '#FFFFFF', fontWeight: '700' },
  chipAdd: { backgroundColor: T.fill },
  chipAddTxt: { fontSize: 12.5, fontWeight: '700', color: T.inkSoft },

  primaryBtn: { height: 52, borderRadius: T.rPill, backgroundColor: T.ink, alignItems: 'center', justifyContent: 'center', marginTop: 16 },
  primaryTxt: { color: '#FFFFFF', fontSize: 15, fontWeight: '700' },
  ghostBtn: { height: 50, borderRadius: T.rPill, backgroundColor: T.fill, alignItems: 'center', justifyContent: 'center', marginTop: 10 },
  ghostTxt: { color: T.ink, fontSize: 14, fontWeight: '700' },
  savedTip: { color: T.brandDeep, fontSize: 13, fontWeight: '700', marginTop: 10, textAlign: 'center' },

  previewTitle: { fontSize: 14, fontWeight: '700', color: T.ink },
  previewSub: { fontSize: 11.5, color: T.muted, marginTop: 3 },
  statTile: { flex: 1, backgroundColor: T.fill2, borderRadius: 16, padding: 12 },
  statLabel: { fontSize: 11, color: T.sub, fontWeight: '600' },
  statValue: { fontSize: 24, fontWeight: '800', color: T.ink, marginTop: 4 },
  statUnit: { fontSize: 11, color: T.sub, fontWeight: '600', marginTop: 2 },
  macroRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 12 },
  macroChip: { width: '48%', flexDirection: 'row', alignItems: 'center', backgroundColor: T.fill2, borderRadius: 14, paddingHorizontal: 12, paddingVertical: 10 },
  macroDot: { width: 8, height: 8, borderRadius: 4, marginRight: 8 },
  macroLabel: { fontSize: 12, color: T.sub, fontWeight: '600', flex: 1 },
  macroValue: { fontSize: 13.5, fontWeight: '800', color: T.ink },

  miniBtn: { backgroundColor: T.fill, borderRadius: T.rPill, paddingHorizontal: 12, paddingVertical: 8 },
  miniBtnTxt: { fontSize: 12.5, fontWeight: '700', color: T.ink },
  emptyTxt: { fontSize: 12.5, color: T.muted, marginTop: 10, lineHeight: 18 },
  weightRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 10, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: T.hairline },
  weightDate: { fontSize: 12.5, color: T.sub },
  weightVal: { fontSize: 15, fontWeight: '800', color: T.ink },

  descTxt: { fontSize: 13, color: T.sub, lineHeight: 20, marginTop: 8 },
  descNote: { fontSize: 11.5, color: T.muted, marginTop: 8 },
  presetCard: { width: 134, backgroundColor: T.card, borderRadius: 16, padding: 12, ...cardShadow },
  presetLabel: { fontSize: 14, fontWeight: '700', color: T.ink },
  presetUrl: { fontSize: 10, color: T.muted, marginTop: 5 },
  presetModel: { fontSize: 11, color: T.sub, marginTop: 3 },
  presetHint: { fontSize: 12, color: T.sub, lineHeight: 18, marginTop: 10 },
  keyToggle: { paddingHorizontal: 10, paddingVertical: 8 },
  keyToggleTxt: { fontSize: 12.5, color: T.inkSoft, fontWeight: '700' },
  asrToggle: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 14, marginBottom: 10 },
  asrToggleTxt: { fontSize: 13, color: T.inkSoft, fontWeight: '600' },
  asrArrow: { fontSize: 12, color: T.muted, fontWeight: '700' },

  testRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 12 },
  testText: { fontSize: 13, color: T.sub, fontWeight: '600' },
  testOk: { backgroundColor: T.brandSoft, borderRadius: 14, paddingHorizontal: 12, paddingVertical: 10, marginTop: 12 },
  testOkTxt: { color: T.brandDeep, fontSize: 13, fontWeight: '700' },
  testErr: { backgroundColor: T.overSoft, borderRadius: 14, paddingHorizontal: 12, paddingVertical: 10, marginTop: 12 },
  testErrTxt: { color: T.over, fontSize: 13, fontWeight: '600', lineHeight: 18 },

  mascotGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 14 },
  mascotCard: { width: '48%', backgroundColor: T.card, borderRadius: T.rCard, padding: 14, alignItems: 'center', ...cardShadow },
  mascotCardOn: { borderWidth: 2, borderColor: T.ink },
  mascotBadge: { position: 'absolute', top: 10, right: 10, backgroundColor: T.ink, borderRadius: T.rPill, paddingHorizontal: 8, paddingVertical: 3 },
  mascotBadgeTxt: { color: '#FFFFFF', fontSize: 10, fontWeight: '700' },
  mascotName: { fontSize: 14, fontWeight: '700', color: T.ink, marginTop: 8 },
  mascotTag: { fontSize: 11, color: T.muted, marginTop: 2 },
  tagRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 5, marginTop: 8, justifyContent: 'center' },
  tagChip: { backgroundColor: T.fill2, borderRadius: T.rPill, paddingHorizontal: 8, paddingVertical: 3 },
  tagTxt: { fontSize: 10.5, color: T.sub, fontWeight: '600' },
  mascotCatch: { fontSize: 13, color: T.sub, lineHeight: 18, marginTop: 8, textAlign: 'center' },
});

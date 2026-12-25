import React from 'react';
import {
  View, Text, ScrollView, TextInput, TouchableOpacity, StyleSheet, KeyboardAvoidingView, Platform,
  type ScrollViewInstance,
} from 'react-native';
import { callChatCompletion, type LlmMessage } from '@douzai/core';
import { useApp } from '../../state/AppContext';
import { Mascot, MASCOT_META, type MascotKind } from '../../components/Mascot';
import { T, cardShadow } from '../../theme/tokens';
import { buildCoachSystemPrompt, localRuleReply, type CoachContextInput, type CoachDailySnapshot } from './coachContext';

const MASCOT_KINDS: MascotKind[] = ['potato', 'sweetpotato', 'blackbean', 'soybean', 'redbean', 'fava', 'pea'];
const QUICK_QUESTIONS = [
  '我今天还能吃多少？',
  '我蛋白是不是吃多了？',
  '晚饭俩人一起吃怎么搭？',
  '帮我看看我俩今天的饮食',
];

interface ChatMessage {
  role: 'user' | 'assistant';
  text: string;
}

export default function CoachScreen() {
  const app = useApp();
  const [messages, setMessages] = React.useState<ChatMessage[]>([
    { role: 'assistant', text: MASCOT_META[app.mascotKind].sample },
  ]);
  const [input, setInput] = React.useState('');
  const [sending, setSending] = React.useState(false);
  const listRef = React.useRef<ScrollViewInstance>(null);

  const meta = MASCOT_META[app.mascotKind] || MASCOT_META.potato;
  const today = app.todayStr();
  const todayMeals = app.meals.filter((m) => m.date === today);

  React.useEffect(() => {
    const t = setTimeout(() => listRef.current?.scrollToEnd({ animated: true }), 60);
    return () => clearTimeout(t);
  }, [messages.length, sending]);

  const buildContext = (): CoachContextInput => {
    const dailyByMember: Record<string, CoachDailySnapshot> = {};
    app.profiles.forEach((p) => {
      const d = app.getDailyFor(p.id, today);
      dailyByMember[p.id] = { intake: d.intake, targets: d.targets };
    });
    return {
      profiles: app.profiles,
      dailyByMember,
      meals: todayMeals,
      allFoods: app.allFoods,
      activeMemberId: app.activeMemberId,
      viewingAll: app.viewingAll,
      mascot: {
        species: meta.species,
        name: meta.name,
        tags: meta.tags,
        persona: meta.persona,
        catch: meta.catch,
      },
      date: today,
    };
  };

  const send = async (rawText: string) => {
    const text = rawText.trim();
    if (!text || sending) return;
    setInput('');
    setMessages((prev) => [...prev, { role: 'user', text }]);
    setSending(true);

    const ctx = buildContext();
    if (!app.llmSettings.apiKey.trim()) {
      const reply = localRuleReply(ctx, text);
      setMessages((prev) => [...prev, { role: 'assistant', text: reply }]);
      setSending(false);
      return;
    }

    try {
      const sys = buildCoachSystemPrompt(ctx);
      // 跳过开场白的示例气泡，只把真实对话历史发给模型
      const historyBase = messages[0]?.text === meta.sample ? messages.slice(1) : messages;
      const history: LlmMessage[] = [
        ...historyBase.map((m) => ({ role: m.role, content: m.text })),
        { role: 'user', content: text },
      ];
      const answer = await callChatCompletion(
        app.llmSettings,
        [{ role: 'system', content: sys }, ...history],
        { timeoutMs: 45000 }
      );
      setMessages((prev) => [...prev, { role: 'assistant', text: answer.trim() }]);
    } catch (e: any) {
      const reason = e?.message ? String(e.message) : '未知错误';
      setMessages((prev) => [...prev, {
        role: 'assistant',
        text: `这次大模型没连上：${reason}。可去「我的 → AI 接口设置」检查 Key 和 Base URL；也可以先用本地账本问我「我今天还能吃多少」。`,
      }]);
    } finally {
      setSending(false);
    }
  };

  return (
    <KeyboardAvoidingView style={s.root} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView style={s.root} contentContainerStyle={{ paddingBottom: 112 }}>
        {/* 顶部搭子卡 */}
        <View style={[s.hero, { backgroundColor: meta.soft }]}>
          <Mascot kind={app.mascotKind} mood="normal" size={84} />
          <View style={{ flex: 1, marginLeft: 14 }}>
            <Text style={s.heroTitle}>{meta.species} · {meta.name}</Text>
            <Text style={s.heroTagline}>{meta.tag}</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 8 }}>
              {meta.tags.map((tag) => (
                <View key={tag} style={s.tagPill}><Text style={s.tagTxt}>{tag}</Text></View>
              ))}
            </View>
            <Text style={s.heroPersona}>{meta.persona}</Text>
          </View>
        </View>

        {/* 7 个角色快捷切换 */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 12, paddingBottom: 4 }}>
          {MASCOT_KINDS.map((k) => {
            const m = MASCOT_META[k];
            const on = k === app.mascotKind;
            return (
              <TouchableOpacity
                key={k}
                accessibilityLabel={`快速换搭子-${k}`}
                onPress={() => app.setMascotKind(k)}
                style={[s.avatarChip, on ? s.avatarChipOn : s.avatarChipOff]}
              >
                <Mascot kind={k} size={44} />
                <Text style={[s.avatarName, on && { color: '#fff' }]}>{m.name}</Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>

        {/* 数据上下文横幅 */}
        <View style={{ paddingHorizontal: 16, marginTop: 10 }}>
          <View style={s.dataBanner}>
            <View style={s.dataDot} />
            <Text style={s.dataBannerTxt}>
              已同步 {app.profiles.length} 位成员身体数据与今日 {todayMeals.length} 条饮食记录
            </Text>
          </View>
        </View>

        {/* 对话气泡 */}
        <ScrollView
          ref={listRef}
          style={{ maxHeight: 420, marginTop: 10 }}
          contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 12, gap: 12 }}
          keyboardShouldPersistTaps="handled"
        >
          {messages.map((m, idx) => (
            <View key={idx} style={[s.bubbleRow, m.role === 'user' ? s.bubbleRowRight : s.bubbleRowLeft]}>
              {m.role === 'assistant' && <Mascot kind={app.mascotKind} mood="normal" size={32} />}
              <View style={[s.bubble, m.role === 'user' ? s.bubbleUser : s.bubbleBot]}>
                <Text style={[s.bubbleTxt, m.role === 'user' && s.bubbleTxtUser]}>{m.text}</Text>
              </View>
            </View>
          ))}
          {sending && (
            <View style={s.bubbleRowLeft}>
              <Mascot kind={app.mascotKind} mood="listen" size={32} />
              <View style={[s.bubble, s.bubbleBot]}><Text style={s.bubbleTxt}>正在翻你的账本…</Text></View>
            </View>
          )}
        </ScrollView>

        {/* 快捷提问 */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 6, gap: 8 }}>
          {QUICK_QUESTIONS.map((q, idx) => (
            <TouchableOpacity
              key={q}
              accessibilityLabel={`快捷提问-${idx}`}
              disabled={sending}
              onPress={() => send(q)}
              style={s.quickPill}
            >
              <Text style={s.quickTxt}>{q}</Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
      </ScrollView>

      {/* 底部输入栏 */}
      <View style={s.inputBar}>
        <TextInput
          accessibilityLabel="coach-input"
          style={s.input}
          value={input}
          onChangeText={setInput}
          placeholder="问问我吃了啥、怎么搭…"
          placeholderTextColor={T.muted}
          onSubmitEditing={() => send(input)}
          returnKeyType="send"
        />
        <TouchableOpacity
          accessibilityLabel="coach-send"
          disabled={sending || !input.trim()}
          onPress={() => send(input)}
          style={[s.sendBtn, (sending || !input.trim()) && { opacity: 0.45 }]}
        >
          <Text style={s.sendTxt}>{sending ? '…' : '发送'}</Text>
        </TouchableOpacity>
      </View>
    </KeyboardAvoidingView>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: T.bg },
  hero: { margin: 16, borderRadius: T.rHero, padding: 18, flexDirection: 'row', alignItems: 'center', ...cardShadow },
  heroTitle: { fontSize: 20, fontWeight: '800', color: T.ink },
  heroTagline: { fontSize: 12, color: T.sub, marginTop: 3 },
  tagPill: { backgroundColor: 'rgba(255,255,255,0.72)', borderRadius: T.rPill, paddingHorizontal: 10, paddingVertical: 4 },
  tagTxt: { fontSize: 11.5, color: T.inkSoft, fontWeight: '600' },
  heroPersona: { fontSize: 12, color: T.inkSoft, marginTop: 8, lineHeight: 18 },
  avatarChip: { alignItems: 'center', paddingHorizontal: 12, paddingVertical: 8, borderRadius: 18, marginRight: 8, gap: 2 },
  avatarChipOn: { backgroundColor: T.ink },
  avatarChipOff: { backgroundColor: T.card, ...cardShadow },
  avatarName: { fontSize: 11.5, fontWeight: '700', color: T.inkSoft },
  dataBanner: { flexDirection: 'row', alignItems: 'center', backgroundColor: T.brandSoft, borderRadius: T.rPill, paddingHorizontal: 12, paddingVertical: 8, alignSelf: 'flex-start', gap: 8 },
  dataDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: T.brand },
  dataBannerTxt: { fontSize: 11.5, color: T.brandDeep, fontWeight: '600' },
  bubbleRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  bubbleRowRight: { justifyContent: 'flex-end' },
  bubbleRowLeft: { justifyContent: 'flex-start' },
  bubble: { maxWidth: '80%', borderRadius: T.rCard, paddingHorizontal: 14, paddingVertical: 11 },
  bubbleUser: { backgroundColor: T.ink, borderBottomRightRadius: 6 },
  bubbleBot: { backgroundColor: T.card, borderBottomLeftRadius: 6, ...cardShadow },
  bubbleTxt: { fontSize: 13.5, color: T.ink, lineHeight: 20 },
  bubbleTxtUser: { color: '#fff' },
  quickPill: { backgroundColor: T.fill, borderRadius: T.rPill, paddingHorizontal: 13, paddingVertical: 9 },
  quickTxt: { fontSize: 12, color: T.ink, fontWeight: '600' },
  inputBar: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 16, paddingTop: 10, paddingBottom: 12, marginBottom: 78, backgroundColor: T.bg, borderTopWidth: 1, borderTopColor: T.hairline },
  input: { flex: 1, height: 46, borderRadius: T.rPill, backgroundColor: T.card, paddingHorizontal: 16, fontSize: 14, color: T.ink, ...cardShadow },
  sendBtn: { height: 46, borderRadius: T.rPill, backgroundColor: T.ink, paddingHorizontal: 20, alignItems: 'center', justifyContent: 'center' },
  sendTxt: { color: '#fff', fontSize: 14, fontWeight: '700' },
});

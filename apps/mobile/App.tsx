import React, { useEffect } from 'react';
import { View, Text, TouchableOpacity, ScrollView, StyleSheet, Platform, Modal } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import Svg, { Path, Rect, Circle } from 'react-native-svg';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { AppProvider, useApp, ActiveTab } from './src/state/AppContext';
import { T, cardShadow } from './src/theme/tokens';
import { Mascot, MASCOT_META, MascotKind } from './src/components/Mascot';
import { MealConfirmModal } from './src/components/MealConfirmModal';
import TodayScreen from './src/features/today/TodayScreen';
import DiaryScreen from './src/features/diary/DiaryScreen';
import ManualFoodScreen from './src/features/manual/ManualFoodScreen';
import CoachScreen from './src/features/coach/CoachScreen';
import ProfileScreen from './src/features/profile/ProfileScreen';
import VoiceCaptureModal from './src/features/voice/VoiceCaptureModal';
import PhotoCaptureModal from './src/features/photo/PhotoCaptureModal';


function TabIcon({ name, on }: { name: string; on: boolean }) {
  const color = on ? T.ink : T.muted;
  const common = { width: 21, height: 21, viewBox: '0 0 24 24', fill: 'none', stroke: color, strokeWidth: on ? 2.2 : 1.8, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
  switch (name) {
    case 'today': return <Svg {...common}><Path d="M4 10.5L12 4l8 6.5"/><Path d="M6 9.5V20h12V9.5"/></Svg>;
    case 'diary': return <Svg {...common}><Rect x="5" y="4" width="14" height="16" rx="3"/><Path d="M9 9h6M9 13h6"/></Svg>;
    case 'coach': return <Svg {...common}><Path d="M12 3l1.8 4.8L19 9.6l-4.2 3.2L12 17l-2.8-4.2L5 9.6l5.2-1.8z"/></Svg>;
    default: return <Svg {...common}><Circle cx="12" cy="8" r="3.5"/><Path d="M5 20c1.2-3.5 3.8-5 7-5s5.8 1.5 7 5"/></Svg>;
  }
}

function BottomNavBar() {
  const { activeTab, setActiveTab, openModal } = useApp();
  const leftItems: Array<[ActiveTab, string]> = [['today', '今日'], ['diary', '日记']];
  const rightItems: Array<[ActiveTab, string]> = [['coach', '搭子'], ['me', '我的']];
  const renderTab = (id: ActiveTab, label: string) => {
    const on = activeTab === id;
    return (
      <TouchableOpacity key={id} accessibilityLabel={`底部导航-${label}`} onPress={() => setActiveTab(id)} style={styles.tabBtn}>
        <View style={[styles.tabIconWrap, on && styles.tabIconWrapOn]}>
          <TabIcon name={id} on={on} />
        </View>
        <Text style={{ fontSize: 10.5, fontWeight: on ? '700' : '500', color: on ? T.ink : T.muted, marginTop: 2 }}>{label}</Text>
      </TouchableOpacity>
    );
  };
  return (
    <View style={styles.bottomWrap} pointerEvents="box-none">
      <View style={styles.bottomPill}>
        <View style={styles.navSide}>{leftItems.map(([id, label]) => renderTab(id, label))}</View>
        <View style={{ width: 74 }} />
        <View style={styles.navSide}>{rightItems.map(([id, label]) => renderTab(id, label))}</View>
      </View>
      {/* 中央独立语音主操作键：底栏只有「4 个去处 + 1 个记饭键」 */}
      <TouchableOpacity accessibilityLabel="底部语音快捷按钮" onPress={() => openModal('voice')} style={styles.micFab}>
        <Svg width={24} height={24} viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth={2.1} strokeLinecap="round"><Rect x="9" y="3" width="6" height="11" rx="3"/><Path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21"/></Svg>
      </TouchableOpacity>
    </View>
  );
}

function MascotPickerModal() {
  const { modal, closeModal, mascotKind, setMascotKind } = useApp();
  if (modal !== 'mascotPicker') return null;
  return (
    <Modal visible transparent animationType="fade" onRequestClose={closeModal}>
      <View style={{ flex: 1, backgroundColor: 'rgba(25,30,26,0.4)', justifyContent: 'flex-end' }}>
        <View style={{ backgroundColor: T.bg, borderTopLeftRadius: T.rSheet, borderTopRightRadius: T.rSheet, padding: 22, paddingBottom: 34 }}>
          <View style={{ width: 38, height: 5, borderRadius: 3, backgroundColor: '#D8D8D1', alignSelf: 'center', marginBottom: 16 }} />
          <Text style={{ fontSize: 19, fontWeight: '800', color: T.ink, marginBottom: 4 }}>选一位你的饮食搭子</Text>
          <Text style={{ fontSize: 12.5, color: T.sub, marginBottom: 16 }}>专业计算标准一样，只是陪你说话的风格不同</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', gap: 10 }}>
            {(Object.keys(MASCOT_META) as MascotKind[]).map((k) => {
              const m = MASCOT_META[k];
              const on = k === mascotKind;
              return (
                <TouchableOpacity key={k} accessibilityLabel={`弹层选搭子-${k}`} onPress={() => { setMascotKind(k); closeModal(); }}
                  style={{ width: '31%', backgroundColor: m.soft, borderRadius: T.rCard, padding: 12, alignItems: 'center', borderWidth: on ? 2 : 0, borderColor: T.ink }}>
                  <Mascot kind={k} size={56} mood={on ? 'happy' : 'normal'} />
                  <Text style={{ fontSize: 13, fontWeight: '700', color: T.ink, marginTop: 8 }}>{m.species}·{m.name}</Text>
                </TouchableOpacity>
              );
            })}
          </View>
          <TouchableOpacity onPress={closeModal} style={{ marginTop: 18, height: 48, borderRadius: T.rPill, backgroundColor: T.ink, alignItems: 'center', justifyContent: 'center' }}>
            <Text style={{ color: '#fff', fontWeight: '700' }}>关闭</Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
}

function Shell() {
  const { activeTab, setActiveTab } = useApp();
  const prevRef = React.useRef<ActiveTab>('today');
  useEffect(() => {
    if (activeTab !== 'manual') {
      prevRef.current = activeTab;
      try { (window as any).__douzaiLastTab = activeTab; } catch {}
    }
  }, [activeTab]);
  // native fallback ref in case window undefined
  const returnTo = prevRef.current;
  return (
    <View style={{ flex: 1, backgroundColor: '#E8E6E0', alignItems: 'center' }}>
      <View style={styles.phoneFrame}>
        <SafeAreaView style={{ flex: 1, backgroundColor: T.bg }} edges={['top', 'bottom']}>
          <StatusBar style="dark" />
          <View style={{ flex: 1 }}>
            {activeTab === 'today' && <TodayScreen />}
            {activeTab === 'manual' && <ManualFoodScreenWithBack onBack={() => setActiveTab(returnTo)} />}
            {activeTab === 'diary' && <DiaryScreen />}
            {activeTab === 'coach' && <CoachScreen />}
            {activeTab === 'me' && <ProfileScreen />}
          </View>
          <BottomNavBar />
          <MealConfirmModal />
          <VoiceCaptureModal />
          <PhotoCaptureModal />
          <MascotPickerModal />
        </SafeAreaView>
      </View>
    </View>
  );
}

function ManualFoodScreenWithBack({ onBack }: { onBack: () => void }) {
  const [customSignal, setCustomSignal] = React.useState(0);
  return (
    <View style={{ flex: 1, backgroundColor: T.bg }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingTop: 4, paddingBottom: 0, justifyContent: 'space-between' }}>
        <TouchableOpacity accessibilityLabel="选食物返回" onPress={onBack} style={{ backgroundColor: T.fill, borderRadius: 999, paddingHorizontal: 14, paddingVertical: 8 }}>
          <Text style={{ fontSize: 13.5, fontWeight: '700', color: T.ink }}>‹ 返回</Text>
        </TouchableOpacity>
        <TouchableOpacity accessibilityLabel="manual-open-custom-food" onPress={() => setCustomSignal((n) => n + 1)} style={{ backgroundColor: T.brandSoft, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 8 }}>
          <Text style={{ fontSize: 12.5, fontWeight: '700', color: T.brandDeep }}>+ 手输营养表</Text>
        </TouchableOpacity>
      </View>
      <ManualFoodScreen customOpenSignal={customSignal} />
    </View>
  );
}

const styles = StyleSheet.create({
  phoneFrame: {
    flex: 1,
    width: '100%',
    maxWidth: Platform.OS === 'web' ? 430 : undefined,
    backgroundColor: T.bg,
    shadowColor: '#000',
    shadowOpacity: 0.08,
    shadowRadius: 28,
    elevation: 4,
    overflow: 'hidden',
  },
  bottomWrap: { position: 'absolute', bottom: 12, left: 14, right: 14, zIndex: 30, alignItems: 'center' },
  bottomPill: {
    height: 68, backgroundColor: 'rgba(255,255,255,0.96)', borderRadius: 34, paddingHorizontal: 8,
    flexDirection: 'row', alignItems: 'center', ...cardShadow,
    shadowOpacity: 0.10, shadowRadius: 22,
  },
  navSide: { flex: 1, flexDirection: 'row' },
  tabBtn: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: 4 },
  tabIconWrap: { width: 34, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  tabIconWrapOn: { backgroundColor: T.brandSoft },
  micFab: {
    position: 'absolute', top: -18, width: 62, height: 62, borderRadius: 31,
    backgroundColor: T.ink, alignItems: 'center', justifyContent: 'center',
    borderWidth: 5, borderColor: T.bg,
    shadowColor: '#1F2420', shadowOffset: { width: 0, height: 6 }, shadowOpacity: 0.24, shadowRadius: 12, elevation: 8,
  },
});

export default function App() {
  return (
    <SafeAreaProvider>
      <AppProvider>
        <Shell />
      </AppProvider>
    </SafeAreaProvider>
  );
}

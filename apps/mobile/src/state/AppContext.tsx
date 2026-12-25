import React, { createContext, useContext, useState, useEffect, useCallback, useMemo } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  Profile, FoodItem, MealEntry, LlmSettings, MacroSet, DailyIntake, MemberAllocation, IngredientLine, MealType,
  DEFAULT_PROFILES, DEFAULT_LLM_SETTINGS, SEED_FOODS, DEFAULT_DINNER_RATIO,
  calcTargets, computeDailyIntake, validateMealAllocation, makeCustomFoodFromLabel, computeMealForMember,
} from '@douzai/core';
import { MascotKind } from '../components/Mascot';

export interface WeightRecord { id: string; memberId: string; date: string; weightKg: number; }

export interface MealDraft {
  mealType: MealType;
  lines: IngredientLine[];
  source: MealEntry['source'];
  note?: string;
  labelPer100g?: MacroSet; // 拍营养表得到的临时每100g营养（确认页据此入库或暂存）
  labelFoodName?: string;
  unmatchedNames?: string[]; // 未匹配到本地食物库的食材名，仅用于确认页提醒
}

export interface MealTemplateForAlloc {
  shareMode: 'solo' | 'ratio' | 'byPersonItems';
  memberIds: string[];
  ratios: Record<string, number>; // 总和=1
}

export type ActiveTab = 'today' | 'manual' | 'diary' | 'coach' | 'me';
export type ModalType = null | 'manualPicker' | 'voice' | 'photo' | 'confirmDraft' | 'mascotPicker' | 'profileEdit';

interface AppStateShape {
  profiles: Profile[];
  activeMemberId: string; // 首页当前查看谁的账本；也支持 'all' 双人对比
  viewingAll: boolean;
  mascotKind: MascotKind;
  customFoods: FoodItem[];
  allFoods: FoodItem[];
  meals: MealEntry[];
  weights: WeightRecord[];
  llmSettings: LlmSettings;
  dinnerRatio: Record<string, number>; // 晚饭默认比例（跨会话记忆上次设置）
  activeTab: ActiveTab;
  modal: ModalType;
  draft: MealDraft | null;
  editingEntry: MealEntry | null;
}

interface AppContextValue extends AppStateShape {
  hydrated: boolean;
  setActiveTab: (t: ActiveTab) => void;
  setActiveMemberId: (id: string) => void;
  setViewingAll: (v: boolean) => void;
  setMascotKind: (k: MascotKind) => void;
  openModal: (m: ModalType) => void;
  closeModal: () => void;
  startDraft: (d: MealDraft) => void;
  setDraft: (d: MealDraft | null) => void;
  editEntry: (entry: MealEntry) => void;
  saveDraftMeal: (alloc: { shareMode: 'solo' | 'ratio'; allocations: MemberAllocation[] }) => { ok: boolean; errors: string[] };
  commitEntryWithLines: (entryId: string, next: Partial<Pick<MealEntry, 'shareMode' | 'lines' | 'allocations'>>) => { ok: boolean; errors: string[] };
  deleteMealEntry: (id: string) => void;
  upsertProfile: (p: Profile) => void;
  addWeightRecord: (memberId: string, date: string, weightKg: number) => void;
  addCustomFood: (f: FoodItem) => void;
  updateLlmSettings: (s: LlmSettings) => void;
  updateDinnerRatio: (ratio: Record<string, number>) => void;
  getDailyFor: (memberId: string, date: string) => { intake: DailyIntake; targets: ReturnType<typeof calcTargets> };
  todayStr: () => string;
}

const Ctx = createContext<AppContextValue | null>(null);
const STORAGE_KEY = 'douzai:v2:state';

function isoToday(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [hydrated, setHydrated] = useState(false);
  const [profiles, setProfiles] = useState<Profile[]>(DEFAULT_PROFILES);
  const [activeMemberId, setActiveMemberIdState] = useState('me');
  const [viewingAll, setViewingAllState] = useState(false);
  const [mascotKind, setMascotKindState] = useState<MascotKind>('potato');
  const [customFoods, setCustomFoods] = useState<FoodItem[]>([]);
  const [meals, setMeals] = useState<MealEntry[]>([]);
  const [weights, setWeights] = useState<WeightRecord[]>([]);
  const [llmSettings, setLlmSettings] = useState<LlmSettings>(DEFAULT_LLM_SETTINGS);
  const [dinnerRatio, setDinnerRatio] = useState<Record<string, number>>(DEFAULT_DINNER_RATIO);
  const [activeTab, setActiveTab] = useState<ActiveTab>('today');
  const [modal, setModal] = useState<ModalType>(null);
  const [draft, setDraft] = useState<MealDraft | null>(null);
  const [editingEntry, setEditingEntry] = useState<MealEntry | null>(null);

  useEffect(() => {
    (async () => {
      try {
        const raw = await AsyncStorage.getItem(STORAGE_KEY);
        if (raw) {
          const s = JSON.parse(raw);
          if (Array.isArray(s.profiles) && s.profiles.length) setProfiles(s.profiles);
          if (Array.isArray(s.customFoods)) setCustomFoods(s.customFoods);
          if (Array.isArray(s.meals)) setMeals(s.meals);
          if (Array.isArray(s.weights)) setWeights(s.weights);
          if (s.llmSettings) setLlmSettings({ ...DEFAULT_LLM_SETTINGS, ...s.llmSettings });
          if (s.dinnerRatio) setDinnerRatio(s.dinnerRatio);
          if (s.mascotKind) setMascotKindState(s.mascotKind as MascotKind);
          if (s.activeMemberId) setActiveMemberIdState(s.activeMemberId);
        }
      } catch (e) {
        // 持久化损坏时保持初始状态，绝不让应用启动即崩溃
      } finally {
        setHydrated(true);
      }
    })();
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    const payload = { profiles, customFoods, meals, weights, llmSettings, dinnerRatio, mascotKind, activeMemberId };
    AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(payload)).catch(() => {});
  }, [hydrated, profiles, customFoods, meals, weights, llmSettings, dinnerRatio, mascotKind, activeMemberId]);

  const allFoods = useMemo(() => [...customFoods, ...SEED_FOODS], [customFoods]);
  const foodLookup = useCallback((id: string) => allFoods.find((f) => f.id === id), [allFoods]);

  const openModal = useCallback((m: ModalType) => setModal(m), []);
  const closeModal = useCallback(() => { setModal(null); setEditingEntry(null); }, []);
  const setActiveMemberId = useCallback((id: string) => { setActiveMemberIdState(id); setViewingAllState(false); }, []);
  const setViewingAll = useCallback((v: boolean) => { setViewingAllState(v); if (v) setActiveTab('today'); }, []);

  const startDraft = useCallback((d: MealDraft) => {
    setEditingEntry(null);
    setDraft(d);
    setModal('confirmDraft');
  }, []);

  const editEntry = useCallback((entry: MealEntry) => {
    setEditingEntry(entry);
    setDraft({
      mealType: entry.mealType, lines: entry.lines, source: entry.source, note: entry.note,
    });
    setModal('confirmDraft');
  }, []);

  const saveDraftMeal = useCallback((alloc: { shareMode: 'solo' | 'ratio'; allocations: MemberAllocation[] }) => {
    if (!draft) return { ok: false, errors: ['没有待入账的食物清单'] };
    const memberIds = profiles.map((p) => p.id);
    const cleanLines = draft.lines.filter((l) => l.grams > 0);
    if (!cleanLines.length) return { ok: false, errors: ['请先添加至少一种食物'] };
    const errs = validateMealAllocation({ shareMode: alloc.shareMode, lines: cleanLines, allocations: alloc.allocations }, memberIds);
    if (errs.length) return { ok: false, errors: errs };

    const entry: MealEntry = {
      id: 'meal-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6),
      date: isoToday(),
      mealType: draft.mealType,
      source: draft.source,
      note: draft.note,
      createdAt: Date.now(),
      shareMode: alloc.shareMode,
      lines: cleanLines,
      allocations: alloc.allocations,
    };
    setMeals((prev) => [entry, ...prev]);
    if (draft.mealType === 'dinner' && alloc.shareMode === 'ratio') {
      const r: Record<string, number> = {};
      alloc.allocations.forEach((a) => { if (a.ratio !== undefined) r[a.memberId] = a.ratio; });
      if (Object.keys(r).length) setDinnerRatio(r);
    }
    setDraft(null);
    setModal(null);
    setActiveTab('today');
    return { ok: true, errors: [] };
  }, [draft, profiles]);

  const commitEntryWithLines = useCallback((entryId: string, next: Partial<Pick<MealEntry, 'shareMode' | 'lines' | 'allocations'>>) => {
    const target = meals.find((m) => m.id === entryId);
    if (!target) return { ok: false, errors: ['未找到该条记录'] };
    const merged = { ...target, ...next };
    const errs = validateMealAllocation(merged, profiles.map((p) => p.id));
    if (errs.length) return { ok: false, errors: errs };
    setMeals((prev) => prev.map((m) => (m.id === entryId ? merged : m)));
    return { ok: true, errors: [] };
  }, [meals, profiles]);

  const deleteMealEntry = useCallback((id: string) => setMeals((prev) => prev.filter((m) => m.id !== id)), []);

  const upsertProfile = useCallback((p: Profile) => {
    setProfiles((prev) => {
      const exists = prev.some((x) => x.id === p.id);
      return exists ? prev.map((x) => (x.id === p.id ? p : x)) : [...prev, p];
    });
  }, []);

  const addWeightRecord = useCallback((memberId: string, date: string, weightKg: number) => {
    if (!(weightKg > 20 && weightKg < 300)) return;
    setWeights((prev) => {
      const filtered = prev.filter((w) => !(w.memberId === memberId && w.date === date));
      return [...filtered, { id: `${memberId}-${date}`, memberId, date, weightKg }].sort((a, b) => a.date.localeCompare(b.date));
    });
    setProfiles((prev) => prev.map((p) => (p.id === memberId ? { ...p, weightKg } : p)));
  }, []);

  const addCustomFood = useCallback((f: FoodItem) => {
    setCustomFoods((prev) => (prev.some((x) => x.id === f.id) ? prev : [f, ...prev]));
  }, []);

  const updateLlmSettings = useCallback((s: LlmSettings) => setLlmSettings(s), []);
  const updateDinnerRatio = useCallback((r: Record<string, number>) => setDinnerRatio(r), []);
  const getDailyFor = useCallback((memberId: string, date: string) => {
    const profile = profiles.find((p) => p.id === memberId) || profiles[0];
    const intake = computeDailyIntake(memberId, date, meals, foodLookup);
    const targets = calcTargets(profile);
    return { intake, targets };
  }, [profiles, meals, foodLookup]);

  const value: AppContextValue = {
    profiles, activeMemberId, viewingAll, mascotKind, customFoods, allFoods, meals, weights, llmSettings, dinnerRatio,
    activeTab, modal, draft, editingEntry, hydrated,
    setActiveTab, setActiveMemberId, setViewingAll, setMascotKind: setMascotKindState, openModal, closeModal,
    startDraft, setDraft, editEntry, saveDraftMeal, commitEntryWithLines, deleteMealEntry,
    upsertProfile, addWeightRecord, addCustomFood, updateLlmSettings, updateDinnerRatio, getDailyFor,
    todayStr: isoToday,
  };

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useApp(): AppContextValue {
  const v = useContext(Ctx);
  if (!v) throw new Error('useApp must be used inside AppProvider');
  return v;
}

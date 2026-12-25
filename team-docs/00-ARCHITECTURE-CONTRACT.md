# 豆仔 App · 全员必读工程契约（改前读，违反=返工）

## 仓库与命令
- 主仓库：`/Users/zhenglianghao/Fuyao/workspace/douzai-app`（npm workspaces：`packages/core` 纯 TS 核心 + `apps/mobile` Expo 58 / React Native 0.89 / Web）。
- 你的分支在专属 worktree 里（任务卡会写具体路径），**只准写分配给你的文件，严禁改别人的文件、严禁改 `packages/core/src/types.ts` 和 `apps/mobile/src/state/AppContext.tsx`**（发现缺字段在交活说明里写，由总负责人统一加）。
- 必须通过的验收命令（在任务书指定 worktree 根目录跑）：
  1. `npx tsc --noEmit -p apps/mobile/tsconfig.json` （必须 0 error）
  2. 若你改了 `packages/core`：在 worktree 根跑 `npx vitest run packages/core/src`（必须全绿；注意 worktree 根 `node_modules` 是软链到主仓的，vitest 主配置或路径以实际解析为准，若失败可在主仓跑同样文件路径或 `npm run test:core` 复核并说明）
  3. **git 提交纪律**：只 `git add <你负责的显式文件路径>` 后 `git commit`，严禁 `git add -A`、严禁 push、严禁合并别人的分支。
- 环境：Node 22。Expo 打包 Web 已验证可跑（`npx expo export --platform web`），单测用 Vitest 跑纯 TS 逻辑。

## 视觉铁律（严格对齐《豆仔 DESIGN v1.0》，拒绝 AI 感）
- 统一从 `apps/mobile/src/theme/tokens.ts` 导入 `T` 和 `cardShadow`。
- 背景 `T.bg`（#F5F4F0）+ 白色卡片 `T.card` 圆角 **24/28px**（`T.rCard` / `T.rHero`），**禁止给普通卡片加灰色 borderWidth**，用 `cardShadow`。
- 主按钮：墨炭黑 `T.ink` 底 + 白字，全胶囊 `borderRadius: T.rPill`，高度 50–52px；次按钮/未选中 chip：`T.fill` 底 `T.ink` 字全胶囊。
- 品牌叶绿 `T.brand` 只做进度条、选中态小色块，面积别超过 10%；营养四色固定用 `T.P`（蛋白）/ `T.C`（碳水）/ `T.F`（脂肪）/ `T.Fib`（纤维）。数字大且粗（22–32px，fontWeight '800'）用 `T.ink`，不要写成彩色大数字。
- 避免满屏 emoji 和彩色小图标底框，保持克制、大留白、信息层级清晰。中文面向用户写「千卡」不写 KCAL。
- 手机宽度按 390px 设计但容器宽度自适应（`flex: 1` / 百分比），底部内容留 `paddingBottom: 112` 防止被悬浮底栏挡住。
- 为了方便我（总负责人）后续用 Playwright 做端到端点击验收：所有可点按钮/TouchableOpacity 必须加 `accessibilityLabel="<清晰的中文唯一标识>"`，例如 `accessibilityLabel="保存档案-老大"`、`accessibilityLabel="添加食物-rice"`。

## 数据与核心函数（已写好且测过，直接 import 使用）
### 核心包 `@douzai/core`（在 `packages/core/src`）
- 类型：`Profile { id, name, sex:'male'|'female', age, heightCm, weightKg, targetWeightKg, activityFactor, weeklyGoalKg, proteinPerKg }`、`MacroSet { kcal, protein, fat, carb, fiber }`、`FoodItem { id, name, category, defaultGrams, units:[{label,grams}], per100g:MacroSet }`、`MealEntry { id, date:'YYYY-MM-DD', mealType:'breakfast'|'lunch'|'dinner'|'snack', source:'manual'|'voice'|'photoFood'|'photoLabel', note?, shareMode:'solo'|'ratio'|'byPersonItems', lines:IngredientLine[], allocations:MemberAllocation[] }`。
- 函数：
  - `calcTargets(profile)` → `{ bmr, tdee, deficitTarget, dailyBudget, macrosTarget:{kcal,protein,fat,carb,fiber}, proteinUpperWarn }`
  - `computeMealForMember(meal, memberId, foodLookup)` → 该成员从这一餐实际摄入的 `MacroSet`（支持 solo / ratio / customLines）
  - `validateMealAllocation({shareMode, lines, allocations}, memberIds)` → 错误字符串数组
  - `computeDailyIntake(memberId, date, meals, foodLookup)` → `{ totals:MacroSet, byMeal:Record<MealType,MacroSet>, entryCount }`
  - `makeCustomFoodFromLabel(name, per100g, defaultGrams)` → `FoodItem`（拍营养表生成自定义食物）
  - `callChatCompletion(settings, messages, opts?:{json?:boolean, timeoutMs?:number, useVision?:boolean})` → `Promise<string>`（真实请求 OpenAI 兼容 `/chat/completions`）
  - `parseMealTextWithLlm(settings, text, customHint?)` → `Promise<ParsedFoodDraft[]>`（`{foodName, grams, confidence:'high'|'medium'|'low', note?}`，**LLM 只报食物名与克重，营养值由本地库算**）
  - `parseMealImageWithLlm(settings, imageDataUrl, mode:'food'|'label')` → `Promise<ParsedFoodDraft[]>`（mode='label' 时含 `labelPer100g`）
  - `matchFoodIdByName(name, foods)` → `string | undefined`、`resolveDraftToFood(name, foods, matchedFoodId?)` → `FoodItem | undefined`、`extractJson(raw)`。
- 种子数据：`SEED_FOODS`（20 种常见食物含米饭、鸡胸肉、菠菜、玉米、鸡蛋等，带默认克重和「1 碗/1 个」份数单位）、`DEFAULT_PROFILES`（`id='me'` 老大，`id='partner'` 对象）。

### 状态中心 `apps/mobile/src/state/AppContext.tsx`
- 钩子：`const app = useApp();` 关键字段与动作：
  - `profiles: Profile[]`（所有成员）、`activeMemberId: string`、`viewingAll: boolean`、`mascotKind: MascotKind`、`customFoods`、`allFoods`（自定义+种子全部食物）、`meals: MealEntry[]`、`weights: {id,memberId,date,weightKg}[]`、`llmSettings: LlmSettings`、`dinnerRatio: Record<string,number>`（默认 `{me:0.6, partner:0.4}`）、`activeTab`、`modal`、`draft`、`editingEntry`。
  - `setActiveTab('today'|'manual'|'diary'|'coach'|'me')`
  - `setActiveMemberId(id)`（切换看谁的账本）、`setViewingAll(true/false)`（双人对比模式）、`setMascotKind(kind)`（7 选 1）
  - `openModal('manualPicker'|'voice'|'photo'|'mascotPicker'|'profileEdit')` / `closeModal()`
  - `startDraft({ mealType, lines, source, note? })`：**所有录入路径统一入口**，会打开共享确认弹层 `MealConfirmModal`，在那里完成「单独给某人记 / 一起吃按比例分（默认晚饭 60:40）/ 调百分比 / 改克重 / 确认入账」。
  - `saveDraftMeal({shareMode, allocations})`、`editEntry(entry)`（修改已有餐食）、`commitEntryWithLines(entryId, {shareMode, lines, allocations})`、`deleteMealEntry(id)`
  - `upsertProfile(profile)`、`addWeightRecord(memberId, date, weightKg)`、`addCustomFood(foodItem)`、`updateLlmSettings(settings)`、`updateDinnerRatio(ratioMap)`
  - `getDailyFor(memberId, date)` → `{ intake: {totals, byMeal, entryCount}, targets: {bmr, tdee, deficitTarget, dailyBudget, macrosTarget, proteinUpperWarn} }`、`todayStr()` → 今天 `YYYY-MM-DD`。
  - `openModal('mascotPicker')` 目前可以打开共享角色选择（也可组件内直接换），`openModal('voice')` / `openModal('photo')` 打开对应录入弹层（由总壳挂载）。

## 共享 UI 组件（已写好）
- `Mascot({ kind, mood?, size })` 与 `MASCOT_META`（位于 `src/components/Mascot.tsx`）：`kind` ∈ `'potato'|'sweetpotato'|'blackbean'|'soybean'|'redbean'|'fava'|'pea'`，`mood` ∈ `'normal'|'happy'|'wink'|'listen'|'care'`。
- `AllocationPicker` 与 `MealConfirmModal`（位于 `src/components/MealConfirmModal.tsx`）：确认弹层和统一「谁吃了/比例」选择器。

# packages/core 边界测试与审查报告（樟树）

日期：2026-12-25
分支检查：主仓当前 `HEAD` 为 `main`（`.git/HEAD` → `refs/heads/main`）。读取 `.git` 引用与 reflog：`main` 最新提交为 `5fad91b`（docs: architecture contract and optional ASR settings fields）；本地分支 `feat/coach-voice`、`feat/llm-photo`、`feat/manual`、`feat/profile-byok`、`feat/today-diary` 均存在（其中 `feat/manual` ref 仍指向初始提交 `fcfa8c3`），**没有任何 feature 分支已合并进 `main`**。按任务书要求未做任何 merge、未改他人源码。

## ⚠️ 执行状态说明（诚实披露）

**本成员当前 bash 执行权限未开启**（所有 `bash` 调用均被系统拒绝：「执行命令的权限没开：团队 → 资源与权限 → 给这个成员打开」）。因此：
- `npx vitest run` **尚未在本环境实际运行**。`boundary.test.ts` 已按源码逐行推演断言值编写；开启权限后请在 `/Users/zhenglianghao/Fuyao/workspace/douzai-app/packages/core` 执行 `npx vitest run src/boundary.test.ts` 复核。
- `git add` / `git commit` **尚未执行**。已显式新建且仅新建以下两个文件，未触碰 `core.test.ts`、`types.ts` 或任何他人文件：
  - `packages/core/src/boundary.test.ts`
  - `packages/core/src/boundary-report.md`
  - 开启 bash 后提交命令：
    ```
    cd /Users/zhenglianghao/Fuyao/workspace/douzai-app
    git add packages/core/src/boundary.test.ts packages/core/src/boundary-report.md
    git commit -m "test(core): add boundary tests and review report"
    ```
- 已按架构契约阅读 `team-docs/00-ARCHITECTURE-CONTRACT.md`。

## 覆盖范围（boundary.test.ts）

1. **三人共餐比例守恒**：50% / 30% / 20%（0.5+0.3+0.2=1），校验 `validateMealAllocation` 通过、三人摄入加总等于整桌热量；总和偏离 1（1.1）被拒绝；重复成员 ID、未知成员 ID、空分配被拒绝。
2. **ratio 单项越界漏洞**：负比例 `-0.2 + 1.2 = 1`、`-0.5 + 1.5 = 1` 两组用例以 `it.fails` 标记正确行为期望（当前 `validateMealAllocation` 不报错，故 `it.fails` 预期为「失败通过」，套件整体绿；修复源码后需将 `it.fails` 改为 `it`）。
3. **memberGrams 优先级与克重守恒**：`memberGrams` 覆盖 `ratio`（即使 ratio 写成 0.9/0.9 也按克重算）；全部填 `memberGrams` 但总和 700g vs 总重 1000g 报错；误差 0.5%（在 2% 容差内）通过。
4. **customLines 混合计算**：`ratio: 0.5` 吃桌菜 + 个人追加 180g 苹果（116 + 93.6 = 209.6 kcal），不影响另一成员。
5. **跨天过滤**：昨天（2026-12-24）、明天（2026-12-26）、他人独餐均不计入 `me` 在 `2026-12-25` 的 `computeDailyIntake`。
6. **体重范围与维持热量**：纯函数等价复刻 `AppContext.tsx:196` 的判定 `weightKg > 20 && weightKg < 300`，验证 20、19.9、300、300.1、NaN 拒绝，20.1、299.9 接受；`calcTargets` 在 `weeklyGoalKg=0` 时 `deficitTarget=0` 且 `dailyBudget >= tdee`。
7. **自定义食物精度与空 Key**：`makeCustomFoodFromLabel` 四舍五入保留 1 位小数；`vi.stubGlobal('fetch', fetchMock)` 下空 `apiKey`（含纯空格）直接 reject 且 `expect(fetchMock).not.toHaveBeenCalled()` 成立。

## 待修复核心漏洞清单（交扶摇修 `packages/core/src/sharing.ts`）

1. **`validateMealAllocation` 不拒绝单项 `ratio < 0` 或 `ratio > 1`**（第 72–79 行只校验 `ratio` 之和是否接近 1）。
   - 后果：`ratio` 为负数时 `computeMealForMember` 产出**负热量/负营养摄入**，抵销当天真实摄入；单人也超过 100% 分配。
   - 建议修复：对每个有 `ratio` 的 allocation 校验 `0 <= ratio && ratio <= 1`（并视需拒绝 `NaN`/非有限数）。
2. **`ratio` 与 `memberGrams` 混合填写时校验失真**（第 71–85 行 + `computeMealForMember` 第 21–29 行）：
   - `allHaveRatio` 为 false 时进入克重分支，仅按 `memberGrams ?? 0` 求和；只填了 `ratio` 的成员被当成 0g，容易误报「按克重分配总和不接近总份量」。
   - 反之当 `allHaveRatio` 为 true 时，只校验 `ratio` 总和=1，**完全不校验 `memberGrams`**；而 `computeMealForMember` 对填了 `memberGrams` 的人优先按克重缩放、其余人按 `ratio` 缩放，导致各成员实际摄入比例之和偏离 100%（超分或欠分）。
   - 建议修复：明确二选一模式（全部用 `ratio` 或全部用 `memberGrams`），或在校验中统一折算成实际克重后核对总重。
3. **`memberGrams` 未校验非负**：`memberGrams: -100` 可产生负摄入，且克重求和分支也未拦截负数。
4. **`lines.length === 0` 时 ratio 校验被整体跳过**（`meal.shareMode === 'ratio' && meal.lines.length > 0`）：若纯靠 `customLines` 组餐，`ratio` 越界/不守恒不会被校验。

## 其他核查结论（非漏洞）

- `AppContext.tsx` 的 `addWeightRecord` 已有 `if (!(weightKg > 20 && weightKg < 300)) return;` 保护（含 NaN 拦截），符合预期。
- `calcTargets` 在 `weeklyGoalKg=0` 时 `deficitTarget=0`、`dailyBudget=tdee`（不低于 floorBudget），逻辑正确。
- `makeCustomFoodFromLabel` 对 kcal/protein/fat/carb/fiber 均做 `Math.round(x * 10) / 10`；`callChatCompletion` 在请求前检查 `!settings.apiKey.trim()` 并抛错，不会发起 `fetch`。

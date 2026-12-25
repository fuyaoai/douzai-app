// 手动选食物页 · 单位/份量换算纯函数（不依赖 React Native，可单测）
// 约定：所有克重以「可食部净重」计；非法/负数/空输入一律回退为 0，绝不让 NaN 流进营养计算。

/** 把任意数字收敛成安全的克重：非有限数或 <=0 → 0，最多保留 1 位小数。 */
export function clampGrams(n: number): number {
  if (!Number.isFinite(n) || n <= 0) return 0;
  return Math.round(n * 10) / 10;
}

/** 按份数换算克重：unitGrams 为该单位对应克数，count 为份数/个数（支持 0.5 步进）。 */
export function gramsForCount(unitGrams: number, count: number): number {
  const unit = Number.isFinite(unitGrams) && unitGrams > 0 ? unitGrams : 0;
  const c = Number.isFinite(count) && count > 0 ? count : 0;
  return clampGrams(unit * c);
}

/** 反推份数：grams 对应多少个单位（保留 2 位小数）。单位非法时返回 0。 */
export function countForGrams(unitGrams: number, grams: number): number {
  if (!Number.isFinite(unitGrams) || unitGrams <= 0) return 0;
  const g = Number.isFinite(grams) && grams > 0 ? grams : 0;
  return Math.round((g / unitGrams) * 100) / 100;
}

/** 解析用户手输的克重字符串：空串/非法/负数 → 0；自动去掉单位与空格（如 "150g" → 150）。 */
export function parseGramsInput(raw: string): number {
  if (typeof raw !== 'string') return 0;
  const trimmed = raw.trim();
  if (!trimmed) return 0;
  if (trimmed.startsWith('-')) return 0; // 明确负数直接回退 0
  const cleaned = trimmed.replace(/[^\d.]/g, '');
  if (!cleaned) return 0;
  const n = Number(cleaned);
  if (!Number.isFinite(n)) return 0;
  return clampGrams(n);
}

/** 把克重格式化回可编辑字符串：整数不带小数点，小数最多 1 位。 */
export function formatGrams(grams: number): string {
  const g = clampGrams(grams);
  return Number.isInteger(g) ? String(g) : String(Math.round(g * 10) / 10);
}

/** 把份数吸附到最接近的 0.5 步进，最小 0.5（用于份数加减按钮）。 */
export function roundToHalf(count: number): number {
  if (!Number.isFinite(count) || count <= 0) return 0.5;
  return Math.max(0.5, Math.round(count * 2) / 2);
}
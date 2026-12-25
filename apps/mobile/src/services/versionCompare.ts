/** 语义化版本比较：a > b 返回 1，相等 0，小于 -1（支持 v1.2.3 / 1.2.3-beta.1 前缀清理） */
export function compareVersions(a: string, b: string): number {
  const clean = (v: string) => String(v || '').trim().replace(/^v/i, '').split('-')[0].split('.').map((x) => parseInt(x, 10) || 0);
  const pa = clean(a);
  const pb = clean(b);
  const len = Math.max(pa.length, pb.length);
  for (let i = 0; i < len; i++) {
    const x = pa[i] || 0;
    const y = pb[i] || 0;
    if (x !== y) return x > y ? 1 : -1;
  }
  return 0;
}

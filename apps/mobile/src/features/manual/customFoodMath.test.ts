import { describe, it, expect } from 'vitest';
import { computeLabel, parseLabelNumber, kcalFromMacros, LabelFormValues } from './customFoodMath';

function form(patch: Partial<LabelFormValues>): LabelFormValues {
  return {
    basis: '100g',
    servingGrams: '',
    kcal: '0',
    protein: '0',
    fat: '0',
    carb: '0',
    fiber: '0',
    ...patch,
  };
}

describe('parseLabelNumber 手输数字解析', () => {
  it('正常数字', () => {
    expect(parseLabelNumber('12.5')).toEqual({ value: 12.5, valid: true });
    expect(parseLabelNumber(' 200 ')).toEqual({ value: 200, valid: true });
  });

  it('带单位自动剥离', () => {
    expect(parseLabelNumber('150g')).toEqual({ value: 150, valid: true });
    expect(parseLabelNumber('8.5 克')).toEqual({ value: 8.5, valid: true });
  });

  it('空串 / 负数 / 非法 → 0 且 valid=false', () => {
    expect(parseLabelNumber('')).toEqual({ value: 0, valid: false });
    expect(parseLabelNumber('abc')).toEqual({ value: 0, valid: false });
    expect(parseLabelNumber('-5')).toEqual({ value: 0, valid: false });
    expect(parseLabelNumber('..')).toEqual({ value: 0, valid: false });
  });
});

describe('kcalFromMacros 三大营养粗略热量', () => {
  it('蛋白×4 + 脂肪×9 + 碳水×4', () => {
    expect(kcalFromMacros(10, 5, 20)).toBe(165); // 40 + 45 + 80
  });

  it('负数收敛为 0，不产生 NaN', () => {
    expect(kcalFromMacros(-1, 5, 10)).toBe(85);
    expect(Number.isNaN(kcalFromMacros(NaN, NaN, NaN))).toBe(false);
  });
});

describe('computeLabel 每 100g 基准', () => {
  it('每 100g 直接透传', () => {
    const r = computeLabel(form({ basis: '100g', kcal: '250', protein: '8', fat: '9', carb: '30', fiber: '4' }));
    expect(r.valid).toBe(true);
    expect(r.per100g).toEqual({ kcal: 250, protein: 8, fat: 9, carb: 30, fiber: 4 });
    expect(r.factor).toBe(1);
    expect(r.servingGrams).toBe(100);
  });

  it('热量与三大营养偏差 >20% 时给出 mismatch', () => {
    // 标称 500 千卡，但 8/9/30 换算只有 233 → 偏差 >50%
    const r = computeLabel(form({ kcal: '500', protein: '8', fat: '9', carb: '30', fiber: '0' }));
    expect(r.valid).toBe(true);
    expect(r.kcalMismatch).toBe(true);
    expect(r.kcalFromMacros).toBe(233);
  });

  it('偏差在 20% 内不提示', () => {
    // 10*4 + 5*9 + 30*4 = 205，标称 220 → 偏差 ~7%
    const r = computeLabel(form({ kcal: '220', protein: '10', fat: '5', carb: '30', fiber: '0' }));
    expect(r.valid).toBe(true);
    expect(r.kcalMismatch).toBe(false);
  });
});

describe('computeLabel 每份基准换算', () => {
  it('每份 40g 标 120 千卡 → 每 100g 300 千卡', () => {
    const r = computeLabel(
      form({ basis: 'serving', servingGrams: '40', kcal: '120', protein: '4', fat: '5', carb: '14', fiber: '2' })
    );
    expect(r.valid).toBe(true);
    expect(r.servingGrams).toBe(40);
    expect(r.factor).toBe(2.5);
    expect(r.per100g).toEqual({ kcal: 300, protein: 10, fat: 12.5, carb: 35, fiber: 5 });
  });

  it('每份克数缺失 / 非法 → 报错且不换算', () => {
    const missing = computeLabel(form({ basis: 'serving', servingGrams: '', kcal: '120' }));
    expect(missing.valid).toBe(false);
    expect(missing.errors).toContain('每份克数请填写大于 0 的数字');

    const zero = computeLabel(form({ basis: 'serving', servingGrams: '0', kcal: '120' }));
    expect(zero.valid).toBe(false);

    const neg = computeLabel(form({ basis: 'serving', servingGrams: '-40', kcal: '120' }));
    expect(neg.valid).toBe(false);
  });

  it('每份换算结果保留 1 位小数', () => {
    const r = computeLabel(
      form({ basis: 'serving', servingGrams: '33', kcal: '100', protein: '3', fat: '3', carb: '3', fiber: '1' })
    );
    expect(r.per100g.kcal).toBe(303); // 100 * 100/33 = 303.03 → 303
    expect(r.per100g.protein).toBe(9.1); // 3 * 3.0303 = 9.09 → 9.1
  });
});

describe('computeLabel 合法性校验', () => {
  it('缺任一必填营养字段都报错', () => {
    const cases: (keyof LabelFormValues)[] = ['kcal', 'protein', 'fat', 'carb', 'fiber'];
    for (const k of cases) {
      const r = computeLabel(form({ [k]: '' } as Partial<LabelFormValues>));
      expect(r.valid).toBe(false);
      expect(r.errors.length).toBeGreaterThan(0);
    }
  });

  it('非法字段收敛为 0，不产生 NaN', () => {
    const r = computeLabel(form({ kcal: 'abc', protein: '-1', fat: '', carb: 'x', fiber: '.' }));
    expect(r.valid).toBe(false);
    expect(Number.isNaN(r.per100g.kcal)).toBe(false);
    expect(r.per100g.kcal).toBe(0);
    expect(r.per100g.protein).toBe(0);
    expect(r.kcalMismatch).toBe(false);
  });

  it('全部合法时 valid=true 且无错误', () => {
    const r = computeLabel(form({ kcal: '100', protein: '5', fat: '3', carb: '10', fiber: '2' }));
    expect(r.valid).toBe(true);
    expect(r.errors).toEqual([]);
  });
});
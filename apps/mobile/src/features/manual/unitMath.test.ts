import { describe, it, expect } from 'vitest';
import { gramsForCount, countForGrams, clampGrams, parseGramsInput, formatGrams, roundToHalf } from './unitMath';

describe('unitMath 单位/份量换算', () => {
  it('1 个中等玉米（160g/个）= 160g', () => {
    expect(gramsForCount(160, 1)).toBe(160);
  });

  it('1.5 个玉米 = 240g', () => {
    expect(gramsForCount(160, 1.5)).toBe(240);
  });

  it('0.5 碗米饭（1 标准碗 150g）= 75g', () => {
    expect(gramsForCount(150, 0.5)).toBe(75);
  });

  it('负数 / 非法输入一律回退 0（不产生 NaN）', () => {
    expect(clampGrams(-5)).toBe(0);
    expect(gramsForCount(-160, 1)).toBe(0);
    expect(gramsForCount(160, -1)).toBe(0);
    expect(countForGrams(0, 100)).toBe(0);
    expect(Number.isNaN(gramsForCount(NaN, 1))).toBe(false);
  });

  it('countForGrams 反推份数', () => {
    expect(countForGrams(160, 240)).toBe(1.5);
    expect(countForGrams(150, 75)).toBe(0.5);
    expect(countForGrams(120, 0)).toBe(0);
  });

  it('parseGramsInput 处理空串 / 非法 / 负数 / 带单位', () => {
    expect(parseGramsInput('')).toBe(0);
    expect(parseGramsInput('abc')).toBe(0);
    expect(parseGramsInput('-30')).toBe(0);
    expect(parseGramsInput('150g')).toBe(150);
    expect(parseGramsInput(' 200 克 ')).toBe(200);
  });

  it('formatGrams / roundToHalf 边界', () => {
    expect(formatGrams(75)).toBe('75');
    expect(formatGrams(7.5)).toBe('7.5');
    expect(formatGrams(-1)).toBe('0');
    expect(roundToHalf(1.2)).toBe(1);
    expect(roundToHalf(1.3)).toBe(1.5);
    expect(roundToHalf(0)).toBe(0.5);
  });
});
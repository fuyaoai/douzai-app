import { describe, it, expect } from 'vitest';
import { compareVersions } from './versionCompare';

describe('compareVersions 语义化版本比较', () => {
  it('支持 v 前缀与不同位数', () => {
    expect(compareVersions('v0.2.0', '0.1.9')).toBe(1);
    expect(compareVersions('0.1.2', 'v0.1.2')).toBe(0);
    expect(compareVersions('1.0.0', '0.9.9')).toBe(1);
    expect(compareVersions('0.1.3', '0.1.10')).toBe(-1);
    expect(compareVersions('1.2', '1.2.0')).toBe(0);
    expect(compareVersions('1.2.0-beta.1', '1.2.0')).toBe(0);
  });
});

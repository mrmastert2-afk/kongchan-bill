import { describe, expect, it } from 'vitest';
import { normalizeLaoPhone } from './phone';

describe('normalizeLaoPhone', () => {
  it('puts back the leading 0 on both shop numbers', () => {
    expect(normalizeLaoPhone('2055988559 / 2059688455')).toBe('02055988559 / 02059688455');
  });

  it('keeps numbers that already have their 0 unchanged', () => {
    expect(normalizeLaoPhone('02055988559 / 02059688455')).toBe('02055988559 / 02059688455');
    expect(normalizeLaoPhone('021 212345')).toBe('021 212345');
  });

  it('handles a number stored as a numeric value', () => {
    expect(normalizeLaoPhone(2055988559)).toBe('02055988559');
  });

  it('handles spaced mobile numbers, 030 numbers and landlines', () => {
    expect(normalizeLaoPhone('20 5598 8559')).toBe('020 5598 8559');
    expect(normalizeLaoPhone('305123456')).toBe('0305123456');
    expect(normalizeLaoPhone('21212345')).toBe('021212345');
  });

  it('leaves international numbers alone', () => {
    expect(normalizeLaoPhone('+856 2055988559')).toBe('+856 2055988559');
    expect(normalizeLaoPhone('856 2055988559')).toBe('856 2055988559');
    expect(normalizeLaoPhone('+66812345678')).toBe('+66812345678');
  });

  it('returns empty text for missing values and keeps other text', () => {
    expect(normalizeLaoPhone(null)).toBe('');
    expect(normalizeLaoPhone(undefined)).toBe('');
    expect(normalizeLaoPhone('')).toBe('');
    expect(normalizeLaoPhone('ໂທຫາແມ່ສັນ')).toBe('ໂທຫາແມ່ສັນ');
  });
});

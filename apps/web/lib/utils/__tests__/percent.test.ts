import { percentText } from '../percent';

describe('percentText', () => {
  it('자릿수와 부호', () => {
    expect(percentText(12.34, { digits: 1 })).toBe('12.3%');
    expect(percentText(12.34, { digits: 1, signed: true })).toBe('+12.3%');
    expect(percentText(-8, { signed: true })).toBe('-8%');
    expect(percentText(-0.01, { digits: 1 })).toBe('0.0%');
  });

  it('세 자리를 넘으면 줄인다', () => {
    expect(percentText(24509384.1, { signed: true })).toBe('+999% 초과');
    expect(percentText(-24509384.1, { digits: 1 })).toBe('-999% 미만');
  });
});

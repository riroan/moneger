import { comparedTo, moreOrLess, percentText } from '../percent';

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

describe('moreOrLess · comparedTo', () => {
  it.each([
    ['지난달', -17.2, '지난달보다 17% 적음'],
    ['11월', 3, '11월보다 3% 많음'],
    ['지난달', 12000, '지난달보다 훨씬 많음'],
    ['지난달', 0.2, '지난달과 비슷'],
    ['작년 이맘때', -0.4, '작년 이맘때와 비슷'],
  ])('%s, %d', (name, pct, text) => {
    expect(`${comparedTo(name, pct)} ${moreOrLess(pct)}`).toBe(text);
  });
});

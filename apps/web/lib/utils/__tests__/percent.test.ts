import { comparedTo, filledPercent, moreOrLess, moreOrLessAmount, moreOrLessSentence, percentText, shareText } from '../percent';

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

describe('filledPercent', () => {
  it.each([
    ['거의 다 모은 목표는 100%가 아니다', 9_960_000, 10_000_000, 99],
    ['조금 넘긴 예산은 100%가 아니다', 1_002_000, 1_000_000, 101],
    ['딱 맞으면 100%', 500, 500, 100],
    ['그 밖에는 반올림', 456, 1000, 46],
    ['예산이 없으면 0%', 500, 0, 0],
  ])('%s', (_name, part, whole, expected) => {
    expect(filledPercent(part, whole)).toBe(expected);
  });
});

describe('shareText', () => {
  it.each([[0, '0%'], [0.3, '1% 미만'], [61.2, '61%'], [99.6, '99%'], [100, '100%']])('%d', (ratio, text) => {
    expect(shareText(ratio)).toBe(text);
  });
});

describe('moreOrLessSentence', () => {
  it.each([
    [-17, '17% 적습니다'],
    [1200, '훨씬 많습니다'],
    [0.2, '비슷합니다'],
  ])('%p → %s', (pct, text) => {
    expect(moreOrLessSentence(pct)).toBe(text);
  });
});

describe('moreOrLessAmount', () => {
  it('부호 대신 많음·적음으로 말한다', () => {
    expect(moreOrLessAmount(-100_000)).toBe('₩100,000 적음');
    expect(moreOrLessAmount(2_500)).toBe('₩2,500 많음');
  });
});

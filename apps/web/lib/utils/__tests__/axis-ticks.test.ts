import { axisTicks, evenLabels, rangeTicks } from '../axis-ticks';

describe('axisTicks', () => {
  it('마이너스 쪽과 플러스 쪽을 자료에 맞춰 따로 자른다', () => {
    expect(axisTicks(-41_000_000, 69_000_000)).toEqual([-50_000_000, -25_000_000, 0, 25_000_000, 50_000_000, 75_000_000]);
  });

  it('마이너스가 없으면 0에서 시작한다', () => {
    expect(axisTicks(0, 9_000_000)).toEqual([0, 2_000_000, 4_000_000, 6_000_000, 8_000_000, 10_000_000]);
  });

  it('1억이 넘으면 0.1억 단위로 떨어지는 눈금만 쓴다', () => {
    const ticks = axisTicks(0, 1_150_000_000);
    expect(ticks.every((t) => t % 10_000_000 === 0)).toBe(true);
    expect(ticks[ticks.length - 1]).toBeGreaterThanOrEqual(1_150_000_000);
  });

  it('자료를 눈금 안에 모두 담고 눈금이 지나치게 많지 않다', () => {
    for (const [min, max] of [[-3, 7], [-999, 1], [0, 1], [-5_000_000_000, 12_345], [120_000, 130_000]]) {
      const ticks = axisTicks(min, max);
      expect(ticks[0]).toBeLessThanOrEqual(min);
      expect(ticks[ticks.length - 1]).toBeGreaterThanOrEqual(max);
      expect(ticks).toContain(0);
      expect(ticks.length).toBeLessThanOrEqual(8);
    }
  });

  it('모두 0이면 눈금 하나', () => {
    expect(axisTicks(0, 0)).toEqual([0]);
  });
});

describe('rangeTicks', () => {
  it('자료 언저리를 같은 간격으로 나눈다', () => {
    expect(rangeTicks(18_137_000, 18_435_000)).toEqual([18_100_000, 18_200_000, 18_300_000, 18_400_000, 18_500_000]);
  });

  it('축에 적는 단위보다 잘게 나누지 않아 같은 이름이 두 번 나오지 않는다', () => {
    expect(rangeTicks(123_450_000, 123_460_000)).toEqual([120_000_000, 130_000_000]);
    expect(rangeTicks(500_000, 503_000)).toEqual([500_000, 510_000]);
  });

  it('값이 하나뿐이면 가운데에 놓는다', () => {
    expect(rangeTicks(500_000, 500_000)).toEqual([490_000, 500_000, 510_000]);
    expect(rangeTicks(0, 0)).toEqual([0, 1]);
  });

  it('자료를 눈금 안에 모두 담는다', () => {
    for (const [min, max] of [[1, 9], [9_999, 10_001], [0, 40_000_000], [9_900_000_000, 10_100_000_000]]) {
      const ticks = rangeTicks(min, max);
      expect(ticks[0]).toBeLessThanOrEqual(min);
      expect(ticks[ticks.length - 1]).toBeGreaterThanOrEqual(max);
      expect(ticks.length).toBeLessThanOrEqual(7);
    }
  });
});

describe('가로축 이름', () => {
  const months = (n: number) => Array.from({ length: n }, (_, i) => ({ label: `${i + 1}월` }));

  it('들어갈 만큼만, 마지막부터 같은 간격으로', () => {
    expect(evenLabels(months(12), 6)).toEqual(['2월', '4월', '6월', '8월', '10월', '12월']);
    expect(evenLabels(months(11), 6)).toEqual(['1월', '3월', '5월', '7월', '9월', '11월']);
  });

  it('다 들어가면 모두, 없으면 없음', () => {
    expect(evenLabels(months(3), 6)).toEqual(['1월', '2월', '3월']);
    expect(evenLabels([], 6)).toEqual([]);
  });
});

import { axisTicks } from '../axis-ticks';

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

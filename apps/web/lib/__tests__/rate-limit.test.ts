import { RATE_LIMITS, __resetRateLimits, clearLimit, consume, refund } from '../rate-limit';

const { max, windowMs } = RATE_LIMITS.PASSWORD_CHECK;
const use = (id: string, times: number, now = 0) => {
  for (let i = 0; i < times; i++) expect(consume('PASSWORD_CHECK', id, now)).toBe(0);
};

describe('시도 횟수 제한', () => {
  beforeEach(__resetRateLimits);

  it('한도까지는 통과, 넘으면 남은 초를 알려 줌', () => {
    use('u', max);
    expect(consume('PASSWORD_CHECK', 'u', 60_000)).toBe((windowMs - 60_000) / 1000);
    expect(consume('PASSWORD_CHECK', 'other', 60_000)).toBe(0);
  });

  it('막힌 동안 더 두드려도 풀리는 시각은 그대로', () => {
    use('u', max);
    for (let t = 0; t < windowMs; t += 60_000) expect(consume('PASSWORD_CHECK', 'u', t)).toBeGreaterThan(0);
    expect(consume('PASSWORD_CHECK', 'u', windowMs)).toBe(0);
  });

  it('성공한 시도를 되돌리거나 기록을 지우면 다시 쓸 수 있음', () => {
    use('u', max);
    refund('PASSWORD_CHECK', 'u');
    use('u', 1);
    expect(consume('PASSWORD_CHECK', 'u', 0)).toBeGreaterThan(0);
    clearLimit('PASSWORD_CHECK', 'u');
    use('u', max);
  });

  it('이름을 바꿔 가며 두드려도 기록이 끝없이 늘지 않음', () => {
    use('first', max);
    for (let i = 0; i < 10_000; i++) consume('PASSWORD_CHECK', `k${i}`, 0);
    expect(consume('PASSWORD_CHECK', 'first', 0)).toBe(0); // 가장 오래된 것부터 비워졌다
  });
});

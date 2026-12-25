import { dailyBudget, restOfMonth } from '../daily-budget';

const now = new Date('2026-12-24T03:00:00Z');

describe('dailyBudget (하루에 쓸 수 있는 돈)', () => {
  it('오늘을 넣어 월말까지 나누고, 100원 단위로 내린다', () => {
    expect(dailyBudget(1_575_300, 2026, 12, now)).toBe(196_900); // 24~31일, 8일
    expect(dailyBudget(6_000, 2026, 12, now)).toBe(750);
    expect(dailyBudget(50_010, 2026, 12, new Date('2026-12-31T03:00:00Z'))).toBe(50_010);
  });

  it('다 썼으면 0, 이번 달이 아니면 없음', () => {
    expect(dailyBudget(-1, 2026, 12, now)).toBe(0);
    expect(dailyBudget(100_000, 2026, 11, now)).toBeNull();
    expect(dailyBudget(100_000, 2025, 12, now)).toBeNull();
  });

  it('날짜는 한국 시각으로 센다', () => {
    // UTC로는 아직 11월 30일, 한국은 12월 1일
    expect(dailyBudget(310_000, 2026, 12, new Date('2026-11-30T16:00:00Z'))).toBe(10_000);
  });
});

describe('restOfMonth (오늘 뒤로 더 나갈 돈)', () => {
  it('고정비는 하루 평균에서 빼고 남은 것만 그대로 더한다', () => {
    // 20일 동안 월세 60만원과 장보기 40만원, 남은 10일에 통신비 5만원
    expect(restOfMonth({ spent: 1_000_000, days: 20, daysLeft: 10, fixed: { paid: 600_000, upcoming: 50_000 } })).toBe(250_000);
  });

  it('고정비만 나갔으면 남은 고정비가 전부', () => {
    expect(restOfMonth({ spent: 600_000, days: 20, daysLeft: 10, fixed: { paid: 600_000, upcoming: 0 } })).toBe(0);
  });
});

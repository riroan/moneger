import { confirmedLabel, knownBalance, movedAccountsText, type Account } from '../types';

describe('confirmedLabel', () => {
  const now = new Date('2026-12-22T10:45:00+09:00').getTime();

  it('24시간이 안 지났어도 날짜가 바뀌면 어제', () => {
    expect(confirmedLabel('2026-12-21T17:00:00+09:00', now)).toBe('어제 확인');
    expect(confirmedLabel('2026-12-22T00:05:00+09:00', now)).toBe('오늘 확인');
  });

  it('며칠·몇 주·몇 개월', () => {
    expect(confirmedLabel('2026-12-19T23:00:00+09:00', now)).toBe('3일 전 확인');
    expect(confirmedLabel('2026-12-08T09:00:00+09:00', now)).toBe('2주 전 확인');
    expect(confirmedLabel('2026-10-20T09:00:00+09:00', now)).toBe('2개월 전 확인');
    expect(confirmedLabel(null, now)).toBe('확인 기록 없음');
  });
});

it('마이너스 잔액은 갱신 칸에 미리 적지 않는다 — 그대로는 저장할 수 없다', () => {
  expect(knownBalance({ balance: 1000 } as Account)).toBe('1000');
  expect(knownBalance({ balance: -1000 } as Account)).toBe('');
});

it('목표의 계좌를 바꿔 달라진 잔액을 한 줄로 말한다', () => {
  expect(movedAccountsText([{ name: '적금', before: 100, after: 300 }])).toBe('적금 잔액 ₩100 → ₩300');
  expect(movedAccountsText([])).toBeUndefined();
});

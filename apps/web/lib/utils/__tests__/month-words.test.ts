import { monthWords } from '@/lib/utils/month-words';

describe('monthWords', () => {
  const now = new Date(2026, 11, 24);

  it('이번 달은 말로, 지난 달은 달 이름으로 부른다', () => {
    expect(monthWords(2026, 12, now)).toEqual({ self: '이번 달', prev: '지난달' });
    expect(monthWords(2026, 11, now)).toEqual({ self: '11월', prev: '10월' });
  });

  it('1월의 앞 달은 12월, 달이 같아도 해가 다르면 이름으로', () => {
    expect(monthWords(2026, 1, now)).toEqual({ self: '1월', prev: '12월' });
    expect(monthWords(2025, 12, now)).toEqual({ self: '12월', prev: '11월' });
  });
});

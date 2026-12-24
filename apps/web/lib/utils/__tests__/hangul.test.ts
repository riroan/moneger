import { matchesTyping } from '@/lib/utils/hangul';

describe('matchesTyping', () => {
  it.each([
    ['식비', ['ㅅ', '시', '식', '식ㅂ', '식비']],
    ['교통비', ['ㄱ', '교', '굩', '교토', '교통', '통비']],
    ['의료', ['ㅇ', '으', '의', '읠', '의료']],
    ['월세', ['우', '워', '월', '웘', '월세']],
  ])('%s: 치는 중간에도 끊기지 않는다', (name, steps) => {
    for (const step of steps) expect([step, matchesTyping(name, step)]).toEqual([step, true]);
  });

  it('자음만 치면 첫소리로 찾는다 — 자판이 묶은 겹자음도 푼다', () => {
    expect(matchesTyping('식비', 'ㅅㅂ')).toBe(true);
    expect(matchesTyping('경조사', 'ㄱㅈㅅ')).toBe(true);
    expect(matchesTyping('가스비', 'ㄳ')).toBe(true);
    expect(matchesTyping('식비', 'ㅂㅅ')).toBe(false);
  });

  it('영문은 대소문자·띄어쓰기를 가리지 않고, 다른 말은 걸리지 않는다', () => {
    expect(matchesTyping('제주도 가족 여행', '가족여행')).toBe(true);
    expect(matchesTyping('Netflix', 'net')).toBe(true);
    expect(matchesTyping('식비', '교')).toBe(false);
    expect(matchesTyping('교통비', '비교')).toBe(false);
  });
});

import { needsOwnLine } from '../line-fit';

describe('needsOwnLine', () => {
  it('짧은 이름은 금액 옆에 둔다', () => {
    expect(needsOwnLine('점심', '-₩9,000')).toBe(false);
    expect(needsOwnLine('쿠팡 로켓배송 생필품', '-₩12,500')).toBe(false);
  });

  it('두 줄을 넘길 이름은 한 줄을 다 쓴다', () => {
    expect(needsOwnLine('동네 마트에서 장보기 (우유, 계란, 과일, 세제, 휴지)', '-₩8,900')).toBe(true);
    expect(needsOwnLine('제주도 가족 여행 2026 여름휴가 4박 5일', '₩1,254,400')).toBe(true);
  });

  it('금액이 길수록 이름 자리가 줄어든다', () => {
    expect(needsOwnLine('우리집 전세 보증금', '-₩10,000')).toBe(false);
    expect(needsOwnLine('우리집 전세 보증금', '-₩9,999,999,999')).toBe(true);
  });
});

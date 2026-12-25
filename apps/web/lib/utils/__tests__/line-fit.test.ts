import { formatSignedCurrency } from '@moneger/shared';
import { heroSize, needsOwnLine } from '../line-fit';

describe('needsOwnLine', () => {
  it('짧은 이름은 금액 옆에 둔다', () => {
    expect(needsOwnLine('점심', '-₩9,000')).toBe(false);
    expect(needsOwnLine('스타벅스', '-₩14,400')).toBe(false);
  });

  it('금액 옆에서 꺾일 이름은 한 줄을 다 쓴다', () => {
    expect(needsOwnLine('회사 점심', '₩2,724,100', true)).toBe(true);
    expect(needsOwnLine('쿠팡 로켓배송 생필품', '-₩7,100')).toBe(true);
    expect(needsOwnLine('헬스장 PT 10회권', '-₩990,000')).toBe(true);
    expect(needsOwnLine('동네 마트에서 장보기 (우유, 계란, 과일, 세제, 휴지)', '-₩8,900')).toBe(true);
    expect(needsOwnLine('제주도 가족 여행 2026 여름휴가 4박 5일', '₩1,254,400')).toBe(true);
  });

  it('금액이 길수록 이름 자리가 줄어든다', () => {
    expect(needsOwnLine('전세 보증금', '-₩10,000')).toBe(false);
    expect(needsOwnLine('전세 보증금', '-₩9,999,999,999')).toBe(true);
  });

  it('오른쪽에 펼침 화살표가 있으면 이름 자리가 더 좁다', () => {
    expect(needsOwnLine('월세 이체', '₩650,000')).toBe(false);
    expect(needsOwnLine('월세 이체', '₩650,000', true)).toBe(true);
    expect(needsOwnLine('보험료', '₩128,000', true)).toBe(false);
  });
});

describe('heroSize', () => {
  it('금액이 길수록 작아지고, 좁은 화면에서만 줄이는 구간이 있다', () => {
    expect(heroSize(formatSignedCurrency(-1_450_000))).toContain('min(2.25rem,');
    expect(heroSize(formatSignedCurrency(-36_737_622))).toContain('max-[359px]:text-[min(1.875rem,');
    expect(heroSize(formatSignedCurrency(-136_737_622))).toContain('min(1.875rem,');
    expect(heroSize(formatSignedCurrency(-99_997_878_943))).toContain('min(1.5rem,');
  });
});

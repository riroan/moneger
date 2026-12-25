import { formatSignedCurrency } from '@moneger/shared';
import { heroSize, needsOwnLine } from '../line-fit';

describe('needsOwnLine', () => {
  it('짧은 이름은 금액 옆에 둔다', () => {
    expect(needsOwnLine('점심', '-₩9,000')).toBe(false);
    expect(needsOwnLine('스타벅스', '-₩14,400')).toBe(false);
  });

  it('금액 옆에서 꺾일 이름은 한 줄을 다 쓴다', () => {
    expect(needsOwnLine('회사 점심', '₩2,724,100', { hasArrow: true })).toBe(true);
    expect(needsOwnLine('쿠팡 로켓배송 생필품', '-₩7,100')).toBe(true);
    expect(needsOwnLine('헬스장 PT 10회권', '-₩990,000')).toBe(true);
    expect(needsOwnLine('동네 마트에서 장보기 (우유, 계란, 과일, 세제, 휴지)', '-₩8,900')).toBe(true);
    expect(needsOwnLine('제주도 가족 여행 2026 여름휴가 4박 5일', '₩1,254,400')).toBe(true);
  });

  it('금액이 길수록 이름 자리가 줄어든다', () => {
    expect(needsOwnLine('전세 보증금', '-₩10,000')).toBe(false);
    expect(needsOwnLine('전세 보증금', '-₩9,999,999,999')).toBe(true);
  });

  it('금액이 설명 옆에도 못 들어가면 이름을 꺾는다 — 세 번째 줄에 금액만 남지 않게', () => {
    const wide = { isPlain: true };
    expect(needsOwnLine('금 실물 (골드바 100g)', '+₩420,000', wide)).toBe(true);
    expect(needsOwnLine('금 실물 (골드바 100g)', '+₩420,000', { ...wide, meta: '₩14,220,000 → ₩14,640,000' })).toBe(false);
    expect(needsOwnLine('부모님께 빌려드린 돈', '그대로', { ...wide, meta: '₩20,000,000' })).toBe(false);
    // 아이콘이 있는 줄은 이름 자리가 좁아 꺾으면 더 길어진다
    expect(needsOwnLine('아이패드 프로 13인치 M4 1TB 셀룰러', '₩3,890,000', { meta: '₩2,637,000 부족' })).toBe(true);
  });

  it('오른쪽에 펼침 화살표가 있으면 이름 자리가 더 좁다', () => {
    expect(needsOwnLine('월세 이체', '₩650,000')).toBe(false);
    expect(needsOwnLine('월세 이체', '₩650,000', { hasArrow: true })).toBe(true);
    expect(needsOwnLine('보험료', '₩128,000', { hasArrow: true })).toBe(false);
  });
});

describe('heroSize', () => {
  const rem = (won: number, isSub?: boolean) => heroSize(formatSignedCurrency(won), isSub).fontSize.match(/^min\(([\d.]+)rem, ([\d.]+)cqi\)$/)!.slice(1).map(Number);

  it('금액이 길수록 작아지고, 보조 화면은 한 단계 작다', () => {
    expect(rem(-36_737_622)[0]).toBe(2.25);
    expect(rem(-136_737_622)[0]).toBe(1.875);
    expect(rem(-99_997_878_943)[0]).toBe(1.5);
    expect(rem(-1_450_000, true)[0]).toBe(1.875);
  });

  // 글자를 키우면 카드 안쪽 폭이 줄어 화면 폭(vw)으로 잡은 상한은 넘쳤다
  it('어떤 금액이든 상한 크기로 그리면 카드 안쪽 폭 안에 든다', () => {
    for (const won of [0, -1_450_000, -36_737_622, 291_700_000, -99_997_878_943]) {
      const text = formatSignedCurrency(won);
      const width = [...text].reduce((sum, ch) => sum + (ch === ',' ? 0.301 : ch === '-' ? 0.346 : 0.565), 0);
      expect((rem(won)[1] / 100) * width).toBeLessThanOrEqual(1);
    }
  });
});

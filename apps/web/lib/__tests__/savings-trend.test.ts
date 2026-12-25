import { buildSavingsTrend } from '../utils/savings-trend';

describe('buildSavingsTrend', () => {
  it('저축을 쉰 달은 0원으로 채운다', () => {
    expect(
      buildSavingsTrend([{ month: '2026-08', amount: 100 }, { month: '2026-11', amount: 50 }], '2026-12')
    ).toEqual([
      { month: '2026-08', amount: 100, cumulative: 100 },
      { month: '2026-09', amount: 0, cumulative: 100 },
      { month: '2026-10', amount: 0, cumulative: 100 },
      { month: '2026-11', amount: 50, cumulative: 150 },
      { month: '2026-12', amount: 0, cumulative: 150 },
    ]);
  });

  it('누적은 처음부터 쌓고 최근 달만 돌려준다 (해를 넘겨도)', () => {
    const rows = [
      { month: '2025-11', amount: 10 },
      { month: '2025-12', amount: 20 },
      { month: '2026-01', amount: 30 },
    ];
    expect(buildSavingsTrend(rows, '2026-01', 2)).toEqual([
      { month: '2025-12', amount: 20, cumulative: 30 },
      { month: '2026-01', amount: 30, cumulative: 60 },
    ]);
  });

  it('넣은 것보다 많이 꺼낸 달은 누적에서 빼고, 마지막에 있어도 남긴다', () => {
    expect(buildSavingsTrend([{ month: '2026-11', amount: 100 }, { month: '2026-12', amount: -70 }], '2026-12')).toEqual([
      { month: '2026-11', amount: 100, cumulative: 100 },
      { month: '2026-12', amount: -70, cumulative: 30 },
    ]);
  });

  it('기록이 없으면 빈 목록', () => {
    expect(buildSavingsTrend([], '2026-12')).toEqual([]);
  });

  it('앞날로 적은 저축까지 담는다', () => {
    expect(buildSavingsTrend([{ month: '2027-01', amount: 5 }], '2026-12')).toEqual([
      { month: '2027-01', amount: 5, cumulative: 5 },
    ]);
  });
});

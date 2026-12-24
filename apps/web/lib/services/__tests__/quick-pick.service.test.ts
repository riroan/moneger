import { prisma } from '@/lib/prisma';
import { getQuickPicks, getUsualDescriptions } from '../quick-pick.service';

jest.mock('@/lib/prisma', () => ({
  prisma: {
    transaction: { findMany: jest.fn(), groupBy: jest.fn() },
  },
}));

const food = { name: '식비', color: '#EF4444' };
const salary = { name: '월급', color: '#10B981' };

function tx(partial: Record<string, unknown>) {
  return { type: 'EXPENSE', groupId: null, categoryId: 'c-food', category: food, ...partial };
}

describe('quick-pick.service', () => {
  const now = new Date('2026-12-16T03:00:00Z');

  beforeEach(() => jest.clearAllMocks());

  it('같은 (유형, 내용, 카테고리)는 하나로 묶고 최신 금액·그룹을 쓴다', async () => {
    // findMany는 최신순으로 준다
    (prisma.transaction.findMany as jest.Mock).mockResolvedValueOnce([
      tx({ description: '도시락', amount: 6500, groupId: 'g-work', date: new Date('2026-12-15T03:00:00Z') }),
      tx({ description: ' 도시락 ', amount: 6000, date: new Date('2026-12-10T03:00:00Z') }),
      tx({ description: '도시락', amount: 6000, date: new Date('2026-12-05T03:00:00Z') }),
    ]);

    const picks = await getQuickPicks('user-1', now);

    expect(picks).toEqual([
      {
        type: 'EXPENSE',
        description: '도시락',
        amount: 6500,
        categoryId: 'c-food',
        categoryName: '식비',
        categoryColor: '#EF4444',
        groupId: 'g-work',
        count: 3,
        lastUsedAt: '2026-12-15T03:00:00.000Z',
      },
    ]);
  });

  it('자주 쓴 순, 횟수가 같으면 최근에 쓴 순', async () => {
    (prisma.transaction.findMany as jest.Mock).mockResolvedValueOnce([
      tx({ description: '어제 한 번', amount: 1000, date: new Date('2026-12-15T03:00:00Z') }),
      tx({ description: '커피', amount: 4500, date: new Date('2026-12-14T03:00:00Z') }),
      tx({ description: '오래전 한 번', amount: 2000, date: new Date('2026-12-01T03:00:00Z') }),
      tx({ description: '커피', amount: 4500, date: new Date('2026-12-02T03:00:00Z') }),
    ]);

    const picks = await getQuickPicks('user-1', now);

    expect(picks.map((p) => p.description)).toEqual(['커피', '어제 한 번', '오래전 한 번']);
  });

  it('내용 없는 기록은 금액까지 같은 것이 두 번 이상이면 낸다', async () => {
    (prisma.transaction.findMany as jest.Mock).mockResolvedValueOnce([
      tx({ description: null, amount: 1500, date: new Date('2026-12-15T03:00:00Z') }),
      tx({ description: null, amount: 23400, date: new Date('2026-12-14T12:00:00Z') }),
      tx({ description: '', amount: 1500, date: new Date('2026-12-14T03:00:00Z') }),
    ]);

    const picks = await getQuickPicks('user-1', now);

    expect(picks).toHaveLength(1);
    expect(picks[0]).toMatchObject({ description: '', categoryName: '식비', amount: 1500, count: 2 });
  });

  it('유형이나 카테고리가 다르면 다른 기록이고, 내용 없는 거래는 한 번뿐이면 뺀다', async () => {
    (prisma.transaction.findMany as jest.Mock).mockResolvedValueOnce([
      tx({ description: '정산', amount: 10000, date: new Date('2026-12-15T03:00:00Z') }),
      tx({
        description: '정산',
        type: 'INCOME',
        amount: 10000,
        categoryId: 'c-sal',
        category: salary,
        date: new Date('2026-12-14T03:00:00Z'),
      }),
      tx({ description: '   ', amount: 2000, date: new Date('2026-12-13T03:00:00Z') }),
      tx({ description: null, amount: 3000, date: new Date('2026-12-13T03:00:00Z') }),
    ]);

    const picks = await getQuickPicks('user-1', now);

    expect(picks.map((p) => [p.type, p.description])).toEqual([
      ['EXPENSE', '정산'],
      ['INCOME', '정산'],
    ]);
  });

  it('최근 30일, 직접 입력한 거래(저축·고정비 제외)만 조회하고 개수를 제한한다', async () => {
    (prisma.transaction.findMany as jest.Mock).mockResolvedValueOnce(
      Array.from({ length: 15 }, (_, i) =>
        tx({ description: `항목${i}`, amount: 1000, date: new Date(now.getTime() - i * 3600_000) })
      )
    );

    const picks = await getQuickPicks('user-1', now, 10);

    expect(picks).toHaveLength(10);
    const { where } = (prisma.transaction.findMany as jest.Mock).mock.calls[0][0];
    expect(where).toMatchObject({
      userId: 'user-1',
      deletedAt: null,
      savingsGoalId: null,
      recurringExpenseId: null,
      category: { deletedAt: null },
    });
    expect(where.date.gte.toISOString()).toBe('2026-11-16T03:00:00.000Z');
  });
});

describe('카테고리마다 자주 적은 내용', () => {
  const now = new Date('2026-12-16T03:00:00Z');
  const row = (categoryId: string, description: string | null, count: number, day = '01') => ({
    categoryId,
    description,
    _count: { _all: count },
    _max: { date: new Date(`2026-12-${day}T03:00:00Z`) },
  });

  it('카테고리로 나눠 자주 쓴 순, 횟수가 같으면 최근 순', async () => {
    (prisma.transaction.groupBy as jest.Mock).mockResolvedValueOnce([
      row('c-ride', '택시', 2, '03'),
      row('c-food', '커피', 1),
      row('c-ride', '지하철', 9),
      row('c-ride', '버스', 2, '10'),
    ]);

    expect(await getUsualDescriptions('user-1', now)).toEqual({ 'c-ride': ['지하철', '버스', '택시'], 'c-food': ['커피'] });
  });

  it('빈 내용은 빼고, 앞뒤 빈칸만 다른 것은 하나로, 여덟 개까지', async () => {
    (prisma.transaction.groupBy as jest.Mock).mockResolvedValueOnce([
      row('c', '  ', 50),
      row('c', '커피', 40),
      row('c', '커피 ', 39),
      ...Array.from({ length: 12 }, (_, i) => row('c', `내용${i}`, 30 - i)),
    ]);

    const { c } = await getUsualDescriptions('user-1', now);
    expect(c).toHaveLength(8);
    expect(c.slice(0, 2)).toEqual(['커피', '내용0']);
  });

  it('자동으로 생긴 기록(저축 납입·고정비)은 세지 않는다', async () => {
    (prisma.transaction.groupBy as jest.Mock).mockResolvedValueOnce([]);
    await getUsualDescriptions('user-1', now);
    expect((prisma.transaction.groupBy as jest.Mock).mock.calls.at(-1)[0].where).toMatchObject({
      userId: 'user-1',
      deletedAt: null,
      savingsGoalId: null,
      recurringExpenseId: null,
    });
  });
});

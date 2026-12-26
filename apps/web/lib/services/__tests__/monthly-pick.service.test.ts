import { prisma } from '@/lib/prisma';
import { getMonthlyPicks } from '../monthly-pick.service';

jest.mock('@/lib/prisma', () => ({
  prisma: { transaction: { findMany: jest.fn() }, recurringExpense: { findMany: jest.fn() } },
}));

const now = new Date('2026-12-26T03:00:00Z');
const tx = (description: string, date: string, amount: number) => ({
  description, amount, date: new Date(`${date}T03:00:00Z`), categoryId: 'c-sub', category: { color: '#EF4444' },
});

/** 최신순으로 준다(서비스가 그렇게 묻는다) */
const picksOf = async (rows: ReturnType<typeof tx>[], registered: string[] = []) => {
  (prisma.transaction.findMany as jest.Mock).mockResolvedValueOnce([...rows].sort((a, b) => Number(b.date) - Number(a.date)));
  (prisma.recurringExpense.findMany as jest.Mock).mockResolvedValueOnce(registered.map((description) => ({ description })));
  return getMonthlyPicks('user-1', now);
};

describe('매달 손으로 적어 온 지출 찾기', () => {
  it('달마다 한 번씩 비슷한 날에 적은 것을 가장 이른 날과 최근 금액으로 낸다', async () => {
    const picks = await picksOf([
      tx('통신비', '2026-10-25', 45000),
      tx(' 통신비', '2026-11-27', 52000),
      tx('통신비', '2026-12-25', 47000),
    ]);
    expect(picks).toEqual([
      { description: '통신비', amount: 47000, categoryId: 'c-sub', categoryColor: '#EF4444', dayOfMonth: 25, isPaidThisMonth: true },
    ]);
  });

  it('이번 달 것을 아직 안 적었으면 그렇다고 한다', async () => {
    const [pick] = await picksOf([tx('월세', '2026-10-28', 600000), tx('월세', '2026-11-28', 600000)]);
    expect(pick).toMatchObject({ dayOfMonth: 28, isPaidThisMonth: false });
  });

  it('두 달뿐이면 금액까지 같아야 한다', async () => {
    expect(await picksOf([tx('외식', '2026-11-20', 30000), tx('외식', '2026-12-20', 42000)])).toEqual([]);
  });

  it('말일은 달마다 날짜가 달라도 같은 날로 보고 31일로 낸다', async () => {
    const [pick] = await picksOf([tx('관리비', '2026-09-30', 90000), tx('관리비', '2026-10-31', 95000), tx('관리비', '2026-11-30', 99000)]);
    expect(pick.dayOfMonth).toBe(31);
  });

  it.each([
    ['한 달에 여러 번', [tx('커피', '2026-11-05', 4500), tx('커피', '2026-12-05', 4500), tx('커피', '2026-12-06', 4500)]],
    ['날짜가 제각각', [tx('미용실', '2026-10-03', 20000), tx('미용실', '2026-11-20', 20000), tx('미용실', '2026-12-11', 20000)]],
    ['건너뛴 달이 있음', [tx('선물', '2026-10-05', 30000), tx('선물', '2026-12-05', 30000)]],
    ['끊긴 지 두 달', [tx('헬스장', '2026-09-05', 50000), tx('헬스장', '2026-10-05', 50000)]],
    ['한 번뿐', [tx('보험료', '2026-12-05', 80000)]],
  ])('%s은 내지 않는다', async (_name, rows) => {
    expect(await picksOf(rows)).toEqual([]);
  });

  it('이미 고정비로 등록한 이름은 띄어쓰기가 달라도 뺀다', async () => {
    expect(await picksOf([tx('인터넷 요금', '2026-11-05', 33000), tx('인터넷 요금', '2026-12-05', 33000)], ['인터넷요금'])).toEqual([]);
  });
});

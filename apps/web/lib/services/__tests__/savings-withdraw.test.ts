import { addToGoal, assertEnoughSaved, depositToSavingsGoal } from '../savings.service';
import { thisMonthTarget } from '@/lib/utils/savings-goal';

jest.mock('@/lib/prisma', () => ({ prisma: {} }));

type Tx = Parameters<typeof addToGoal>[0];

function goalWith(currentAmount: number, { taken = false } = {}) {
  const create = jest.fn(async ({ data }) => data);
  const tx = {
    savingsGoal: {
      findUniqueOrThrow: jest.fn(async () => ({ currentAmount })),
      update: jest.fn(async ({ data }) => ({ currentAmount: currentAmount + data.currentAmount.increment })),
    },
    transaction: { create, findFirst: jest.fn(async () => (taken ? { id: 'out' } : null)) },
  };
  return { tx: tx as unknown as Tx, create };
}

describe('저축 꺼내기', () => {
  it('음수 저축 한 건으로 적고 목표에서 뺀다', async () => {
    const { tx } = goalWith(300_000);
    const { updatedGoal, transaction } = await depositToSavingsGoal(tx, 'g1', 'u1', -100_000, '비상금', new Date());
    expect(updatedGoal.currentAmount).toBe(200_000);
    expect(transaction).toMatchObject({ amount: -100_000, savingsGoalId: 'g1', categoryId: null, description: '비상금에서 꺼냄' });
  });

  it('모은 돈보다 많이 꺼내면 까닭을 말하고 적지 않는다', async () => {
    const { tx, create } = goalWith(300_000, { taken: true });
    await expect(depositToSavingsGoal(tx, 'g1', 'u1', -300_001, '비상금', new Date())).rejects.toThrow('모은 돈(₩300,000)보다');
    expect(create).not.toHaveBeenCalled();
  });

  it('꺼낸 내역을 고칠 때는 그 내역이 꺼내 간 돈까지 다시 꺼낼 수 있다', async () => {
    const { tx } = goalWith(300_000, { taken: true });
    await expect(assertEnoughSaved(tx, 'g1', 400_000, 100_000)).resolves.toBeUndefined();
    await expect(assertEnoughSaved(tx, 'g1', 400_001, 100_000)).rejects.toThrow('모은 돈(₩400,000)보다');
  });

  it('이미 꺼낸 돈의 저축 내역은 지우지 못한다. 꺼낸 적이 없으면 옛 데이터라 막지 않는다', async () => {
    await expect(addToGoal(goalWith(50_000, { taken: true }).tx, 'g1', -100_000)).rejects.toThrow('이미 꺼낸 돈이 있어');
    await expect(addToGoal(goalWith(50_000).tx, 'g1', -100_000)).resolves.toEqual({ currentAmount: -50_000 });
  });

  it('이번 달에 꺼낸 돈을 이번 달 안에 도로 넣으라고 하지 않는다', () => {
    const goal = { targetAmount: 1_000_000, currentAmount: 500_000, targetYear: 2027, targetMonth: 4 };
    // 남은 50만 원을 다섯 달로
    expect(thisMonthTarget(goal, -300_000, { year: 2026, month: 12 })).toBe(100_000);
  });
});

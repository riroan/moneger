import { prisma } from '@/lib/prisma';
import { updateSavingsGoalWithPrimary } from '../savings.service';

jest.mock('@/lib/prisma', () => {
  const tx = {
    savingsGoal: { updateMany: jest.fn(), update: jest.fn(), findUniqueOrThrow: jest.fn() },
    transaction: { aggregate: jest.fn() },
  };
  return { prisma: { ...tx, $transaction: (run: (t: typeof tx) => unknown) => run(tx) } };
});

const update = prisma.savingsGoal.update as jest.Mock;

it('처음 있던 돈을 고치면 저축한 몫은 두고 차이만 옮긴다', async () => {
  (prisma.savingsGoal.findUniqueOrThrow as jest.Mock).mockResolvedValue({ currentAmount: 1350000 });
  (prisma.transaction.aggregate as jest.Mock).mockResolvedValue({ _sum: { amount: 150000 } });

  await updateSavingsGoalWithPrimary('g1', 'u1', { name: '여행', startAmount: 1000000 });
  expect(update).toHaveBeenLastCalledWith({ where: { id: 'g1' }, data: { name: '여행', currentAmount: { increment: -200000 } } });

  await updateSavingsGoalWithPrimary('g1', 'u1', { name: '여행' });
  expect(update.mock.lastCall[0].data.currentAmount).toBeUndefined();
});

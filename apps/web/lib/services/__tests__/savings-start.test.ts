import { prisma } from '@/lib/prisma';
import { updateSavingsGoalWithPrimary } from '../savings.service';

const order: string[] = [];
jest.mock('@/lib/user-lock', () => ({ lockUser: jest.fn(async () => void order.push('lock')) }));
jest.mock('@/lib/prisma', () => {
  const tx = {
    savingsGoal: { updateMany: jest.fn(), update: jest.fn(), findUniqueOrThrow: jest.fn() },
    transaction: { aggregate: jest.fn() },
    brokerageAccount: { count: jest.fn(), updateMany: jest.fn() },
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

it('잠근 뒤에 읽는다 — 동시에 온 둘이 같은 옛 값을 보면 두 번 더해진다', async () => {
  order.length = 0;
  (prisma.savingsGoal.findUniqueOrThrow as jest.Mock).mockImplementation(async () => (order.push('read'), { currentAmount: 0 }));
  (prisma.transaction.aggregate as jest.Mock).mockResolvedValue({ _sum: { amount: null } });
  await updateSavingsGoalWithPrimary('g1', 'u1', { startAmount: 100000 });
  expect(order).toEqual(['lock', 'read']);
});

it('증권 계좌 연결은 목표 수정과 한 묶음이다. 남의 계좌면 아무것도 바꾸지 않는다', async () => {
  const link = prisma.brokerageAccount.updateMany as jest.Mock;
  (prisma.brokerageAccount.count as jest.Mock).mockResolvedValue(1);
  (prisma.savingsGoal.findUniqueOrThrow as jest.Mock).mockResolvedValue({ accountId: null, brokerageAccounts: [{ id: 'b1' }] });
  await updateSavingsGoalWithPrimary('g1', 'u1', { brokerageAccountIds: ['b1'] });
  expect(link.mock.calls.map(([call]) => call.data.savingsGoalId)).toEqual([null, 'g1']);

  link.mockClear();
  update.mockClear();
  await expect(updateSavingsGoalWithPrimary('g1', 'u1', { brokerageAccountIds: ['b1', 'other'] })).rejects.toThrow('증권 계좌를 다시 골라주세요');
  expect(link).not.toHaveBeenCalled();
  expect(update).not.toHaveBeenCalled();
});

it('보관 계좌와 증권 계좌를 함께 연결하지 않는다 — 저축하기 한 번이 두 번 잡힌다', async () => {
  const goal = (accountId: string | null, brokerage: string[]) =>
    (prisma.savingsGoal.findUniqueOrThrow as jest.Mock).mockResolvedValue({ accountId, brokerageAccounts: brokerage.map((id) => ({ id })) });
  (prisma.brokerageAccount.count as jest.Mock).mockResolvedValue(1);
  const refused = '보관 계좌와 증권 계좌 가운데 하나만 연결할 수 있습니다';
  goal('a1', ['b1']);
  await expect(updateSavingsGoalWithPrimary('g1', 'u1', { brokerageAccountIds: ['b1'] })).rejects.toThrow(refused);
  goal(null, ['b1']);
  await expect(updateSavingsGoalWithPrimary('g1', 'u1', { accountId: 'a1' })).rejects.toThrow(refused);
  // 바꿔 타는 것은 된다
  goal('a1', ['b1']);
  await expect(updateSavingsGoalWithPrimary('g1', 'u1', { accountId: null, brokerageAccountIds: ['b1'] })).resolves.toBeUndefined();
});

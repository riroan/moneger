import { act, fireEvent, render, screen } from '@testing-library/react';
import { ToastProvider } from '@/contexts/ToastContext';
import { clearApiCache } from '@/lib/client/api';
import EditSavingsGoalModal from '../savings/EditSavingsGoalModal';

const goal = {
  id: 'g1', name: '여행', icon: 'home', targetDate: '2027년 12월 목표',
  currentAmount: 1350000, depositTotal: 150000, targetAmount: 3000000, progressPercent: 45, monthlyRequired: 0, thisMonthSavings: 0,
};
const overview = { data: { connections: [{ broker: 'TOSS', accounts: [{ id: 'b1', displayName: '123-45', nickname: null, savingsGoalId: 'g1' }] }] } };

beforeEach(() => clearApiCache());

async function open(response: Promise<unknown>, extra: { accountId?: string } = {}) {
  global.fetch = jest.fn(() => response) as jest.Mock;
  const onSave = jest.fn().mockResolvedValue(undefined);
  await act(async () => {
    render(<EditSavingsGoalModal goal={{ ...goal, ...extra }} onClose={jest.fn()} onSave={onSave} />, { wrapper: ToastProvider });
  });
  const save = () => act(async () => { fireEvent.click(screen.getByRole('button', { name: '저장' })); });
  return { onSave, save };
}

it('처음 있던 돈을 고쳤을 때만 보낸다', async () => {
  const { onSave, save } = await open(Promise.resolve({ ok: true, json: async () => overview }));
  expect(screen.getByLabelText('목표를 만들 때 있던 돈')).toHaveValue('1,200,000');
  await save();
  expect(onSave.mock.calls[0][1]).not.toHaveProperty('startAmount');

  fireEvent.change(screen.getByLabelText('목표를 만들 때 있던 돈'), { target: { value: '1000000' } });
  await save();
  expect(onSave.mock.calls[1][1].startAmount).toBe(1000000);
});

it('바꾼 것만 보낸다 — 다 보내면 휴대폰에서 방금 고친 목표 금액을 옛 금액으로 되돌린다', async () => {
  const { onSave, save } = await open(Promise.resolve({ ok: true, json: async () => overview }));
  fireEvent.change(screen.getByLabelText('목표 이름'), { target: { value: '일본 여행' } });
  await save();
  expect(onSave).toHaveBeenCalledWith('g1', { name: '일본 여행' });
});

it('증권 계좌 연결은 바꿨을 때만 보낸다', async () => {
  const { onSave, save } = await open(Promise.resolve({ ok: true, json: async () => overview }));
  await save();
  expect(onSave.mock.calls[0][1]).not.toHaveProperty('brokerageAccountIds');

  const account = screen.getByRole('button', { name: /123-45/ });
  expect(account).toHaveAttribute('aria-pressed', 'true');
  fireEvent.click(account);
  await save();
  expect(onSave.mock.calls[1][1].brokerageAccountIds).toEqual([]);
});

it('증권 계좌를 받지 못한 채 저장해도 연결을 풀지 않는다', async () => {
  const { onSave, save } = await open(new Promise(() => {}));
  await save();
  expect(onSave.mock.calls[0][1]).not.toHaveProperty('brokerageAccountIds');
});

it('보관 계좌에 연결한 목표를 증권 계좌로 바꾸면 보관 계좌 연결은 푼다 — 같은 돈이 두 번 잡혔다', async () => {
  const free = { data: { connections: [{ broker: 'TOSS', accounts: [{ id: 'b1', displayName: '123-45', nickname: null, savingsGoalId: null }] }] } };
  const { onSave, save } = await open(Promise.resolve({ ok: true, json: async () => free }), { accountId: 'a1' });
  fireEvent.click(screen.getByRole('button', { name: /123-45/ }));
  expect(screen.getByText('위에서 고른 계좌 대신 증권 계좌에 연결합니다')).toBeInTheDocument();
  await save();
  expect(onSave).toHaveBeenCalledWith('g1', { accountId: null, brokerageAccountIds: ['b1'] });
});

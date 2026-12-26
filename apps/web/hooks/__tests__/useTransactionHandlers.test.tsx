import { act, renderHook, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { ToastProvider } from '@/contexts/ToastContext';
import { ToastContainer } from '@/components/Toast';
import { useAuthStore, useModalStore } from '@/stores';
import type { TransactionWithCategory } from '@/types';
import { changedOnly, useTransactionHandlers } from '../useTransactionHandlers';

const wrapper = ({ children }: { children: ReactNode }) => (
  <ToastProvider>
    {children}
    <ToastContainer />
  </ToastProvider>
);

async function save(budgetLeft: number | null, date = new Date().toISOString(), beforeReconciled = false) {
  (global.fetch as jest.Mock).mockResolvedValue({
    ok: true,
    json: () => Promise.resolve({ success: true, data: { id: 't1', date, budgetLeft, beforeReconciled, category: { name: '식비' } } }),
  });
  const { result } = renderHook(() => useTransactionHandlers(), { wrapper });
  await act(async () => {
    await result.current.handleSubmitTransaction({ type: 'EXPENSE', amount: 8000, description: '', categoryId: 'c', groupId: '' });
  });
}

describe('내역을 추가한 뒤 알림', () => {
  beforeEach(() => useAuthStore.setState({ userId: 'user-1' }));

  it('그 카테고리 예산이 얼마 남았는지 같이 알린다', async () => {
    await save(112000);
    expect(screen.getByRole('status')).toHaveTextContent('내역을 추가했습니다식비 예산 ₩112,000 남음');
  });

  it('넘겼으면 넘긴 만큼', async () => {
    await save(-12000);
    expect(screen.getByRole('status')).toHaveTextContent('식비 예산 ₩12,000 초과');
  });

  it('예산이 없으면 추가했다고만 한다', async () => {
    await save(null);
    expect(screen.getByRole('status')).toHaveTextContent(/^내역을 추가했습니다$/);
  });

  it('다른 달 날짜로 적었으면 그 달을 밝힌다', async () => {
    await save(null, '2020-03-04T15:00:00.000Z');
    expect(screen.getByRole('status')).toHaveTextContent('2020년 3월 5일 내역입니다');
  });

  it('다른 달이면 예산도 그 달 것이라고 말한다', async () => {
    await save(5000, '2020-03-04T15:00:00.000Z');
    expect(screen.getByRole('status')).toHaveTextContent('2020년 3월 식비 예산 ₩5,000 남음');
  });

  it('잔액을 맞추기 전 날짜면 잔액이 그대로인 까닭을 남은 예산 대신 알린다', async () => {
    await save(5000, undefined, true);
    expect(screen.getByRole('status')).toHaveTextContent('잔액을 맞추기 전 날짜라 잔액에는 반영하지 않습니다');
    expect(screen.getByRole('status')).not.toHaveTextContent('남음');
  });
});

describe('밀린 날을 몰아 적을 때', () => {
  const add = async (date?: string) => {
    useAuthStore.setState({ userId: 'user-1' });
    useModalStore.setState({ isTransactionModalOpen: false, preset: { groupId: 'g1' } });
    (global.fetch as jest.Mock).mockResolvedValue({ ok: true, json: () => Promise.resolve({ success: true, data: { id: 't1', date } }) });
    const { result } = renderHook(() => useTransactionHandlers(), { wrapper });
    await act(async () => {
      await result.current.handleSubmitTransaction({ type: 'EXPENSE', amount: 1, description: '', categoryId: 'c', groupId: 'g1', date });
    });
  };

  it('오늘이 아닌 날에 적었으면 그 날짜(와 보고 있던 그룹)로 이어 적을 수 있다', async () => {
    await add('2026-12-01');
    act(() => screen.getByRole('button', { name: '이날 하나 더' }).click());
    expect(useModalStore.getState()).toMatchObject({ isTransactionModalOpen: true, preset: { date: '2026-12-01', groupId: 'g1' } });
  });

  it('오늘 적은 것에는 버튼이 없다', async () => {
    await add();
    expect(screen.queryByRole('button', { name: '이날 하나 더' })).not.toBeInTheDocument();
  });
});

describe('내역의 날짜를 고친 뒤 알림', () => {
  const edit = async (date: string) => {
    useAuthStore.setState({ userId: 'user-1' });
    useModalStore.setState({ editingTransaction: { id: 't1', date: '2020-03-04T15:00:00.000Z' } as unknown as TransactionWithCategory });
    (global.fetch as jest.Mock).mockResolvedValue({ ok: true, json: () => Promise.resolve({ success: true }) });
    const { result } = renderHook(() => useTransactionHandlers(), { wrapper });
    await act(async () => {
      await result.current.handleEditTransaction({ type: 'EXPENSE', amount: 1, description: '', categoryId: 'c', groupId: '', date });
    });
  };

  it('다른 달로 옮겼으면 어디로 갔는지 말한다', async () => {
    await edit('2020-02-29');
    expect(screen.getByRole('status')).toHaveTextContent('내역을 수정했습니다2020년 2월 29일로 옮겼습니다');
  });

  it('같은 달이면 고쳤다고만 한다', async () => {
    await edit('2020-03-31');
    expect(screen.getByRole('status')).toHaveTextContent(/^내역을 수정했습니다$/);
  });
});

describe("위시리스트의 '지출로 기록'", () => {
  const add = async (resolved: boolean, type: 'INCOME' | 'EXPENSE' = 'EXPENSE') => {
    useAuthStore.setState({ userId: 'user-1' });
    useModalStore.setState({ preset: { description: '러닝화', amount: 159000, wishlistItemId: 'w1' } });
    const calls: string[] = [];
    (global.fetch as jest.Mock).mockReset().mockImplementation((url: string, init?: RequestInit) => {
      calls.push(`${init?.method} ${url}`);
      const ok = !url.includes('/resolve') || resolved;
      return Promise.resolve({ ok, status: ok ? 200 : 500, json: () => Promise.resolve({ success: ok, data: { id: 't1' } }) });
    });
    const { result } = renderHook(() => useTransactionHandlers(), { wrapper });
    await act(async () => {
      await result.current.handleSubmitTransaction({ type, amount: 159000, description: '러닝화', categoryId: 'c', groupId: '' });
    });
    return calls;
  };
  afterEach(() => act(() => useModalStore.setState({ preset: null })));

  it('적은 뒤에 정리하고, 되돌리면 내역과 위시리스트를 함께 되돌린다', async () => {
    const calls = await add(true);
    expect(calls).toEqual(['POST /api/transactions', 'POST /api/wishlist/w1/resolve']);
    expect(screen.getByRole('status')).toHaveTextContent('위시리스트에서도 정리했습니다');
    await act(async () => screen.getByRole('button', { name: '되돌리기' }).click());
    expect(calls.slice(2)).toEqual(['DELETE /api/wishlist/w1/resolve', 'DELETE /api/transactions/t1']);
  });

  it('되돌리다 끊기면 다시 시도할 수 있고, 서버가 거절한 것은 다시 시도를 붙이지 않는다', async () => {
    await add(true);
    const answer = (status: number, error?: string) => ({ ok: status < 400, status, json: () => Promise.resolve({ error }) });
    const press = (name: string) => act(async () => screen.getByRole('button', { name }).click());
    const fetchMock = (global.fetch as jest.Mock).mockReset();
    fetchMock.mockRejectedValueOnce(new TypeError('Failed to fetch'));
    await press('되돌리기');
    expect(screen.getByRole('alert')).toHaveTextContent('인터넷 연결을 확인해주세요');
    // 위시리스트는 됐고 내역의 답만 끊겼다 → 다시 누르면 이미 지운 내역(404)도 된 것이다
    fetchMock.mockResolvedValueOnce(answer(200)).mockRejectedValueOnce(new TypeError('Failed to fetch'));
    await press('다시 시도');
    fetchMock.mockResolvedValueOnce(answer(200)).mockResolvedValueOnce(answer(404, 'Transaction not found'));
    await act(async () => screen.getAllByRole('button', { name: '다시 시도' }).at(-1)!.click());
    expect(screen.getAllByRole('status').at(-1)).toHaveTextContent('내역을 지우고 위시리스트에 다시 담았습니다');
  });

  it('10분이 지나 거절됐으면 다시 시도를 붙이지 않는다', async () => {
    await add(true);
    (global.fetch as jest.Mock).mockReset().mockResolvedValue({ ok: false, status: 409, json: () => Promise.resolve({ error: '되돌릴 수 있는 시간이 지났습니다' }) });
    await act(async () => screen.getByRole('button', { name: '되돌리기' }).click());
    expect(screen.getByRole('alert')).toHaveTextContent('되돌릴 수 있는 시간이 지났습니다');
    expect(screen.queryByRole('button', { name: '다시 시도' })).not.toBeInTheDocument();
  });

  it('수입으로 바꿔 적었으면 산 것이 아니라 위시리스트에 그대로 둔다', async () => {
    expect(await add(true, 'INCOME')).toEqual(['POST /api/transactions']);
  });

  it('정리하지 못해도 내역은 적혔다고 알린다 — 실패로 보이면 두 번 적는다', async () => {
    await add(false);
    expect(screen.getByRole('status')).toHaveTextContent('내역을 추가했습니다위시리스트에는 그대로 남아 있습니다');
    expect(screen.queryByRole('button', { name: '되돌리기' })).not.toBeInTheDocument();
  });
});

describe('수정할 때 보내는 것', () => {
  const before = { id: 't9', type: 'EXPENSE', amount: 7000, description: '점심', categoryId: 'c1', groupId: null, date: '2026-12-20T04:30:00.000Z' } as unknown as TransactionWithCategory;
  const form = { type: 'EXPENSE' as const, amount: 7000, description: '점심', categoryId: 'c1', groupId: '', date: '2026-12-20' };
  const sent = (data: object, from = before) => JSON.parse(JSON.stringify(changedOnly(from, { ...form, ...data })));

  it('바꾼 것만 보낸다 — 다 보내면 다른 기기에서 방금 고친 금액을 옛 금액으로 되돌린다', () => {
    expect(sent({ description: '저녁' })).toEqual({ description: '저녁' });
    expect(sent({ date: '2026-12-02' })).toEqual({ date: '2026-12-02' });
    // 바꾸지 않은 날짜를 보내면 적은 시각이 사라진다
    expect(sent({})).toEqual({});
  });

  it('지운 값도 바꾼 것이다', () => {
    expect(sent({ description: '' })).toEqual({ description: '' });
    expect(sent({}, { ...before, groupId: 'g1' })).toEqual({ groupId: '' });
  });

  it('종류를 바꿨으면 카테고리도 함께 보낸다', () => {
    expect(sent({ type: 'INCOME' })).toEqual({ type: 'INCOME', categoryId: 'c1' });
  });

  it('저축에서 꺼낸 내역은 크기로 견준다. 폼에 없는 값은 보내지 않는다', () => {
    expect(JSON.parse(JSON.stringify(changedOnly({ ...before, amount: -5000 }, { amount: 5000, date: '2026-12-01' })))).toEqual({ date: '2026-12-01' });
  });
});

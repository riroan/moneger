import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import TransactionsMonth from '@/components/layout/TransactionsMonth';
import { clearApiCache } from '@/lib/client/api';
import { useTransactionStore } from '@/stores';

const bounds = (data: unknown) =>
  (global.fetch as jest.Mock).mockResolvedValue({ ok: true, json: () => Promise.resolve({ success: true, data }) });

describe('TransactionsMonth (전체 내역의 달 고르기)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    clearApiCache();
    useTransactionStore.setState({ dateRange: null });
    jest.useFakeTimers({ doNotFake: ['setTimeout', 'setInterval', 'queueMicrotask', 'nextTick', 'setImmediate'] });
    jest.setSystemTime(new Date(2026, 11, 24));
    bounds({ year: 2025, month: 12, latest: { year: 2027, month: 1 } });
  });
  afterEach(() => jest.useRealTimers());

  it('전체 기간에서 달을 고르고, 앞뒤로 옮기고, 다시 전체 기간으로 돌아간다', async () => {
    render(<TransactionsMonth />);
    fireEvent.click(screen.getByRole('button', { name: '전체 기간, 달 고르기' }));
    fireEvent.click(screen.getByRole('button', { name: '12월' }));
    const at = () => useTransactionStore.getState().dateRange;
    expect(at()).toEqual({ startYear: 2026, startMonth: 11, endYear: 2026, endMonth: 11 });

    // 앞날로 적어 둔 1월까지 갈 수 있고 거기서 멈춘다
    await waitFor(() => expect(screen.getByRole('button', { name: '다음 달' })).toBeEnabled());
    fireEvent.click(screen.getByRole('button', { name: '다음 달' }));
    expect(at()).toEqual({ startYear: 2027, startMonth: 0, endYear: 2027, endMonth: 0 });
    expect(screen.getByRole('button', { name: '다음 달' })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: '이전 달' }));
    expect(at()).toEqual({ startYear: 2026, startMonth: 11, endYear: 2026, endMonth: 11 });

    fireEvent.click(screen.getByRole('button', { name: '2026년 12월, 달 고르기' }));
    fireEvent.click(screen.getByRole('button', { name: '전체 기간 보기' }));
    expect(at()).toBeNull();
    expect(screen.queryByRole('button', { name: '이전 달' })).not.toBeInTheDocument();
  });

  it('여러 달을 골랐으면 기간 지정이라고 하고, 기록이 없으면 그리지 않는다', async () => {
    useTransactionStore.setState({ dateRange: { startYear: 2026, startMonth: 0, endYear: 2026, endMonth: 11 } });
    const { unmount } = render(<TransactionsMonth />);
    expect(screen.getByRole('button', { name: '기간 지정, 달 고르기' })).toBeInTheDocument();
    unmount();

    clearApiCache();
    useTransactionStore.setState({ dateRange: null });
    bounds({ year: null, month: null, latest: null });
    const { container } = render(<TransactionsMonth />);
    await waitFor(() => expect(container).toBeEmptyDOMElement());
  });
});

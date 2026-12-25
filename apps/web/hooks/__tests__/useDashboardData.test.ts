import { act, renderHook, waitFor } from '@testing-library/react';
import { useDashboardData } from '../useDashboardData';
import { clearApiCache } from '@/lib/client/api';
import { useAppStore, useAuthStore, useCategoryStore, useTransactionStore } from '@/stores';
import type { TransactionSummary } from '@/types';

function makeSummary(balance: number): TransactionSummary {
  return {
    summary: {
      totalIncome: balance,
      totalExpense: 0,
      totalSavings: 0,
      netAmount: balance,
      balance,
      carryOverBalance: 0,
    },
    categories: [],
    transactionCount: {
      income: 0,
      expense: 0,
    },
    savings: {
      totalAmount: 0,
      targetAmount: 0,
      count: 0,
      primaryGoal: null,
    },
  };
}

function jsonResponse(data: unknown) {
  return {
    ok: true,
    json: async () => data,
  } as Response;
}

describe('useDashboardData', () => {
  const juneBootstrapSummary = makeSummary(600);
  const juneRefetchedSummary = makeSummary(601);
  const maySummary = makeSummary(500);
  const aprilSummary = makeSummary(400);

  beforeEach(() => {
    useAuthStore.setState({
      userId: 'user-1',
      userName: 'User',
      userEmail: 'user@example.com',
      isLoading: false,
    });
    useAppStore.setState({
      currentDate: new Date(2026, 5, 1),
      activeTab: 'dashboard',
      isMobile: false,
    });
    useTransactionStore.setState({
      recentTransactions: [],
      summary: null,
      todaySummary: null,
      oldestTransactionDate: null,
      isLoadingTransactions: false,
      isLoadingSummary: false,
      isLoadingTodaySummary: false,
    });
    useCategoryStore.setState({ categories: [], isLoading: false });

    (global.fetch as jest.Mock).mockImplementation((input: RequestInfo | URL) => {
      const url = input.toString();

      if (url.startsWith('/api/dashboard/bootstrap')) {
        return Promise.resolve(
          jsonResponse({
            success: true,
            data: {
              categories: [],
              oldestTransactionDate: null,
              recentTransactions: [],
              todaySummary: null,
              summary: juneBootstrapSummary,
            },
          })
        );
      }

      if (url === '/api/transactions/summary?year=2026&month=6') {
        return Promise.resolve(jsonResponse({ success: true, data: juneRefetchedSummary }));
      }

      if (url === '/api/transactions/summary?year=2026&month=5') {
        return Promise.resolve(jsonResponse({ success: true, data: maySummary }));
      }

      if (url === '/api/transactions/summary?year=2026&month=4') {
        return Promise.resolve(jsonResponse({ success: true, data: aprilSummary }));
      }

      throw new Error(`Unexpected fetch: ${url}`);
    });
  });

  it('refetches the bootstrapped month after navigating away and back', async () => {
    renderHook(() => useDashboardData());

    await waitFor(() => {
      expect(useTransactionStore.getState().summary).toBe(juneBootstrapSummary);
    });

    act(() => {
      useAppStore.getState().goToPreviousMonth();
    });

    await waitFor(() => {
      expect(useTransactionStore.getState().summary).toBe(maySummary);
    });

    act(() => {
      useAppStore.getState().goToNextMonth();
    });

    await waitFor(() => {
      expect(useTransactionStore.getState().summary).toBe(juneRefetchedSummary);
    });

    expect((global.fetch as jest.Mock).mock.calls.map(([url]) => url)).toContain('/api/transactions/summary?year=2026&month=6');
  });

  describe('내역을 더하고 고친 뒤', () => {
    type Reply = Promise<Response> | Response;
    let replies: Record<string, () => Reply>;
    const later = () => {
      let answer: (data: unknown) => void = () => {};
      const promise = new Promise<Response>((resolve) => (answer = (data) => resolve(jsonResponse({ success: true, data }))));
      return { promise, answer };
    };
    const summaryOf = (month: number, balance: number) => {
      replies[`/api/transactions/summary?year=2026&month=${month}`] = () => jsonResponse({ success: true, data: makeSummary(balance) });
    };
    const balance = () => useTransactionStore.getState().summary?.summary.balance;
    const recent = () => useTransactionStore.getState().recentTransactions.map((tx) => tx.id);
    const settle = () => act(async () => { await new Promise((resolve) => setTimeout(resolve, 5)); });

    beforeEach(() => {
      clearApiCache();
      useTransactionStore.getState().resetData();
      useAppStore.setState({ currentDate: new Date(2026, 5, 1) });
      replies = {
        '/api/dashboard/bootstrap': () => jsonResponse({ success: true, data: { categories: [], oldestTransactionDate: null, recentTransactions: [{ id: 'old' }], todaySummary: { count: 1 }, summary: makeSummary(90) } }),
        '/api/transactions/recent': () => jsonResponse({ success: true, data: [{ id: 'new' }, { id: 'old' }] }),
        '/api/transactions/today': () => jsonResponse({ success: true, data: { count: 2 } }),
        '/api/transactions/oldest-date': () => jsonResponse({ success: true, data: { year: 2026, month: 1 } }),
      };
      summaryOf(6, 100);
      summaryOf(5, 50);
      (global.fetch as jest.Mock).mockImplementation(async (input: string) => {
        const key = Object.keys(replies).find((url) => input === url || input.startsWith(`${url}?`));
        if (!key) throw new Error(`Unexpected fetch: ${input}`);
        return replies[key]();
      });
    });

    it('느린 첫 로딩이 방금 저장한 내역을 지우지 않는다', async () => {
      const boot = later();
      replies['/api/dashboard/bootstrap'] = () => boot.promise;
      const { result } = renderHook(() => useDashboardData());
      await act(() => result.current.refreshData());
      expect(recent()).toEqual(['new', 'old']);
      boot.answer({ categories: [{ id: 'c' }], oldestTransactionDate: null, recentTransactions: [{ id: 'old' }], todaySummary: { count: 1 }, summary: makeSummary(90) });
      await settle();
      expect(recent()).toEqual(['new', 'old']);
      expect(balance()).toBe(100);
      // 카테고리는 첫 로딩만 가져온다
      expect(useCategoryStore.getState().categories).toHaveLength(1);
    });

    it('새로 받지 못하면 첫 로딩이라도 보여 주고, 옛 값이라고 알린다', async () => {
      const { result } = renderHook(() => useDashboardData());
      await settle();
      for (const url of Object.keys(replies)) if (!url.includes('bootstrap')) replies[url] = () => ({ ok: false, status: 500, json: async () => ({}) }) as Response;
      await act(() => result.current.refreshData());
      expect(recent()).toEqual(['old']);
      expect(balance()).toBe(90);
      expect(useTransactionStore.getState().isOutdated).toBe(true);
      replies['/api/transactions/recent'] = () => jsonResponse({ success: true, data: [{ id: 'new' }] });
      replies['/api/transactions/today'] = () => jsonResponse({ success: true, data: { count: 1 } });
      summaryOf(6, 100);
      await act(() => result.current.refreshData());
      expect(useTransactionStore.getState().isOutdated).toBe(false);
    });

    it('다시 온 달을 새로 받지 못하면 받아 둔 숫자를 보이며 옛 값이라고 알리고, 받으면 거둔다', async () => {
      const goTo = async (move: 'goToPreviousMonth' | 'goToNextMonth') => {
        act(() => useAppStore.getState()[move]());
        await settle();
      };
      renderHook(() => useDashboardData());
      await settle();
      await goTo('goToPreviousMonth');
      await goTo('goToNextMonth');
      const works = replies['/api/transactions/summary?year=2026&month=5'];
      replies['/api/transactions/summary?year=2026&month=5'] = () => ({ ok: false, status: 500, json: async () => ({}) }) as Response;
      await goTo('goToPreviousMonth');
      expect(balance()).toBe(50);
      expect(useTransactionStore.getState().isOutdated).toBe(true);
      replies['/api/transactions/summary?year=2026&month=5'] = works;
      await goTo('goToNextMonth');
      expect(useTransactionStore.getState().isOutdated).toBe(false);
    });

    it('지운 뒤 달을 옮기고 되돌려도 지금 보는 달을 고친다', async () => {
      const { result } = renderHook(() => useDashboardData());
      await settle();
      const { refreshData } = result.current;
      act(() => useAppStore.getState().goToPreviousMonth());
      await settle();
      expect(balance()).toBe(50);
      summaryOf(5, 55);
      await act(() => refreshData());
      expect(balance()).toBe(55);
    });

    it('저장한 뒤 달을 옮겼다 와도 저장 전 잔액이 먼저 보이지 않는다', async () => {
      const { result } = renderHook(() => useDashboardData());
      await settle();
      act(() => useAppStore.getState().goToPreviousMonth());
      await settle();
      act(() => useAppStore.getState().goToNextMonth());
      await settle();
      summaryOf(6, 60);
      await act(() => result.current.refreshData());
      act(() => useAppStore.getState().goToPreviousMonth());
      await settle();
      act(() => useAppStore.getState().goToNextMonth());
      expect(balance()).toBe(60);
      await settle();
    });
  });
});

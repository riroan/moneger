import { fireEvent, render, screen, within } from '@testing-library/react';
import LoansTab from '@/components/loans/LoansTab';
import type { Loan } from '@/components/loans/types';
import { ToastProvider } from '@/contexts/ToastContext';
import { clearApiCache } from '@/lib/client/api';

const loan = (data: Partial<Loan>): Loan => ({
  id: 'l1', name: '전세대출', balance: 1000, interestRate: 3.5, startDate: '2020-01-01', maturityDate: '2030-01-01',
  extensionCount: 0, note: null, extensions: [], ...data,
});

const open = async (data: Loan) => {
  clearApiCache();
  (global.fetch as jest.Mock).mockResolvedValue({ ok: true, json: () => Promise.resolve({ success: true, data: { loans: [data], totalBalance: data.balance } }) });
  render(<ToastProvider><LoansTab /></ToastProvider>);
  fireEvent.click(await screen.findByRole('button', { name: new RegExp(data.name) }));
};

describe('펼친 대출', () => {
  it("'연장 5회'면 이력도 다섯 줄이다", async () => {
    const extensions = [2025, 2024, 2023, 2022, 2021].map((year) => ({
      id: String(year), previousMaturityDate: `${year}-06-01`, newMaturityDate: `${year + 1}-06-01`, previousRate: 3, newRate: 3, createdAt: `${year}-05-01T00:00:00Z`,
    }));
    await open(loan({ extensionCount: 5, extensions }));
    const history = screen.getByText('연장 이력').parentElement!;
    expect(within(history).getAllByRole('listitem')).toHaveLength(5);
    expect(screen.getByRole('button', { name: /만기 연장/ })).toBeInTheDocument();
  });

  it('다 갚은 대출에는 만기 연장이 없다', async () => {
    await open(loan({ balance: 0 }));
    expect(screen.getByRole('button', { name: /잔액 갱신/ })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /만기 연장/ })).not.toBeInTheDocument();
  });
});

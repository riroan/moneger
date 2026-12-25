import { act, fireEvent, render, screen } from '@testing-library/react';
import RecurringAlertBanner from '../dashboard/RecurringAlertBanner';
import { clearApiCache } from '@/lib/client/api';
import { useAuthStore } from '@/stores';

const netflix = { id: 'a', description: '넷플릭스', amount: 17000, nextDueDate: '2026-12-27T00:00:00.000Z' };
const rent = { id: 'b', description: '월세', amount: 650000, nextDueDate: '2026-12-28T00:00:00.000Z' };

async function visit(alerts: unknown[]) {
  clearApiCache();
  global.fetch = jest.fn(() =>
    Promise.resolve({ ok: true, status: 200, json: async () => ({ success: true, data: { alerts } }) })
  ) as jest.Mock;
  let view!: ReturnType<typeof render>;
  await act(async () => {
    view = render(<RecurringAlertBanner />);
  });
  return view;
}

describe('RecurringAlertBanner', () => {
  beforeEach(() => {
    localStorage.clear();
    useAuthStore.setState({ userId: 'u1' });
  });

  it('닫은 알림은 함께 닫은 것이 빠져나간 뒤에도 되살아나지 않는다', async () => {
    const first = await visit([netflix, rent]);
    fireEvent.click(screen.getByRole('button', { name: '알림 닫기' }));
    expect(screen.queryByText('월세')).toBeNull();
    first.unmount();

    await visit([rent]);
    expect(screen.queryByText('월세')).toBeNull();
  });

  it('새로 다가온 것과 다음 결제일은 알린다', async () => {
    const first = await visit([netflix]);
    fireEvent.click(screen.getByRole('button', { name: '알림 닫기' }));
    first.unmount();

    const second = await visit([netflix, rent]);
    expect(screen.getByText('월세')).toBeInTheDocument();
    expect(screen.queryByText('넷플릭스')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: '알림 닫기' }));
    second.unmount();

    await visit([{ ...netflix, nextDueDate: '2027-01-27T00:00:00.000Z' }]);
    expect(screen.getByText('넷플릭스')).toBeInTheDocument();
  });
});
